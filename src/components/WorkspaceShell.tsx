"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Briefcase,
  Check,
  ChevronDown,
  Clock,
  DollarSign,
  FileText,
  Fingerprint,
  Globe2,
  Inbox,
  LayoutTemplate,
  Lock,
  LogOut,
  MapPin,
  Menu,
  RefreshCw,
  Search,
  Settings,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  X,
} from "lucide-react";
import { BrandLogo } from "@/components/BrandLogo";
import { ThemeToggle } from "@/components/ThemeToggle";
import { Operations } from "./Operations";
import { WhatsAppAlerts } from "@/components/WhatsAppAlerts";
import { InstallAppButton } from "@/components/PwaRegister";
import { DeviceLockOverlay } from "@/components/DeviceLockOverlay";
import { DeviceSecurityModal } from "@/components/DeviceSecurityModal";
import {
  applyBrandToDocument,
  BRAND_KEYS,
  BRAND_META,
  getBrandMeta,
} from "@/lib/brand";
import type { BrandKey } from "@/lib/brand";
import {
  clearSavedDeviceHint,
  dismissBiometricPrompt,
  INACTIVITY_LOCK_MS,
  isBiometricPromptDismissed,
  isPlatformBiometricSupported,
  readAppLockedState,
  readLastActivity,
  readSavedDeviceHint,
  touchLastActivity,
  updateSavedDeviceBrand,
  writeAppLockedState,
} from "@/lib/device-auth-client";
import type { SavedDeviceHint } from "@/lib/device-auth-client";
import {
  BR_STATES_META,
  DEFAULT_TIMEZONE,
  getGreetingByTimezone,
  normalizeText,
  SKETCH_STUDIO_ENABLED,
  SUPPORTED_TIMEZONES,
} from "@/lib/constants";
import { LeadsWorkspaceView } from "@/components/LeadsWorkspaceView";
import { LeadDetailDrawer } from "@/components/LeadDetailDrawer";
import { QuickCadenceModal } from "@/components/QuickCadenceModal";
import { CloseSaleModal } from "@/components/CloseSaleModal";
import { ScriptsView } from "@/components/ScriptsView";
import { BillingView } from "@/components/BillingView";
import { PreviewGeneratorView } from "@/components/PreviewGeneratorView";
import { AiCenterView } from "@/components/AiCenterView";
import { AdminPanelView } from "@/components/AdminPanelView";
import { MobileFloatingDock } from "@/components/MobileFloatingDock";
import { CommandPaletteModal } from "@/components/CommandPaletteModal";
import { DesktopStatusBar } from "@/components/DesktopStatusBar";
import type {
  AdminLoginAttemptItem,
  AdminRateLimitItem,
  AdminUserItem,
  AiConfigStatus,
  CurrentUser,
  DeviceCredentialItem,
  LeadItem,
  NavSection,
  PreviewReferenceItem,
  RateLimitInfo,
  SaleItem,
  SalesSummary,
  ScriptItem,
  SitePreviewItem,
  WorkspaceKpis,
} from "@/types/crm";

type WorkspaceShellProps = {
  initialUser: CurrentUser;
  initialLocked?: boolean;
  initialRateLimit: RateLimitInfo;
};

function clearAllWorkspaceSnapshots(): void {
  if (typeof window === "undefined") return;
  try {
    const keysToRemove: string[] = [];
    for (let i = 0; i < window.sessionStorage.length; i++) {
      const key = window.sessionStorage.key(i);
      if (key && key.startsWith("wow_workspace_session_")) {
        keysToRemove.push(key);
      }
    }
    for (const k of keysToRemove) {
      window.sessionStorage.removeItem(k);
    }
  } catch {
    // ignora em contextos restritos
  }
}

const EMPTY_KPIS: WorkspaceKpis = {
  freeLeadsCount: 0,
  myActiveCount: 0,
  contactedTodayCount: 0,
  dailyGoal: 25,
  monthRevenueApproved: 0,
  monthRevenuePending: 0,
};

type WorkspaceSessionSnapshot = {
  version: 1;
  activeNav: NavSection;
  selectedState: string;
  selectedCities: string[];
  selectedNiche: string;
  difficultyTab: "all" | "no_site" | "old_site" | "no_whatsapp" | "whatsapp_only";
  mineFilter:
    | "all"
    | "follow_ups"
    | "pending_contact"
    | "contacted"
    | "negotiation"
    | "closed_lost";
  searchQuery: string;
  debouncedQuery: string;
  selectedLeadId: string | null;
  leads: LeadItem[];
  kpis: WorkspaceKpis;
  locations: Array<{ state: string; city: string }>;
  niches: string[];
  scripts: ScriptItem[];
  aiStatus: AiConfigStatus | null;
  sales: SaleItem[];
  salesSummary: SalesSummary | null;
  leadsQueryKey: string;
  scrollY: number;
};

export function WorkspaceShell({
  initialUser,
  initialLocked = false,
  initialRateLimit,
}: WorkspaceShellProps) {
  const router = useRouter();
  const [user, setUser] = useState<CurrentUser>(initialUser);
  const [switchingBrand, setSwitchingBrand] = useState(false);
  const [rateLimit] = useState<RateLimitInfo>(initialRateLimit);
  const [activeNav, setActiveNav] = useState<NavSection>("regional");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const [adminInitialTab, setAdminInitialTab] = useState<
    "team" | "leads" | "ai" | "security" | undefined
  >(undefined);
  const [sketchTargetLead, setSketchTargetLead] = useState<LeadItem | null>(null);
  const [timeZone, setTimeZone] = useState<string>(DEFAULT_TIMEZONE);
  const [clockTick, setClockTick] = useState<number>(0);

  // Filtros regionais e globais (Brasil inteiro: 27 UFs + 5.570 municípios IBGE)
  const [selectedState, setSelectedState] = useState<string>("TODOS");
  const [selectedCities, setSelectedCities] = useState<string[]>([]);
  const [cityDropdownOpen, setCityDropdownOpen] = useState(false);
  const [citySearch, setCitySearch] = useState("");
  const [catalogCities, setCatalogCities] = useState<Array<{ city: string; state: string }>>([]);
  const [catalogTotal, setCatalogTotal] = useState<number>(5570);
  const [catalogLoading, setCatalogLoading] = useState(false);
  const stateCitiesCacheRef = useRef<Map<string, Array<{ city: string; state: string }>>>(new Map());
  const [searchQuery, setSearchQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");

  // Filtros de leads
  const [difficultyTab, setDifficultyTab] = useState<
    "all" | "no_site" | "old_site" | "no_whatsapp" | "whatsapp_only"
  >("all");
  const [mineFilter, setMineFilter] = useState<
    "all" | "follow_ups" | "pending_contact" | "contacted" | "negotiation" | "closed_lost"
  >("all");
  const [quickCadenceOpen, setQuickCadenceOpen] = useState(false);
  const [selectedNiche, setSelectedNiche] = useState("TODOS");

  // Dados da API
  const [leads, setLeads] = useState<LeadItem[]>([]);
  const [kpis, setKpis] = useState<WorkspaceKpis>({
    ...EMPTY_KPIS,
    dailyGoal: initialUser.dailyGoal,
  });
  const [locations, setLocations] = useState<Array<{ state: string; city: string }>>([]);
  const [niches, setNiches] = useState<string[]>([]);
  const [leadsLoading, setLeadsLoading] = useState(true);
  const [leadsError, setLeadsError] = useState<string | null>(null);

  const [scripts, setScripts] = useState<ScriptItem[]>([]);
  const [sales, setSales] = useState<SaleItem[]>([]);
  const [salesSummary, setSalesSummary] = useState<SalesSummary | null>(null);
  const [salesLoading, setSalesLoading] = useState(false);
  const [previews, setPreviews] = useState<SitePreviewItem[]>([]);
  const [references, setReferences] = useState<PreviewReferenceItem[]>([]);
  const [aiStatus, setAiStatus] = useState<AiConfigStatus | null>(null);

  // Dados Admin
  const [adminUsers, setAdminUsers] = useState<AdminUserItem[]>([]);
  const [adminRateLimits, setAdminRateLimits] = useState<AdminRateLimitItem[]>([]);
  const [adminAttempts, setAdminAttempts] = useState<AdminLoginAttemptItem[]>([]);

  // Gaveta + Modal + Toast
  const [selectedLeadId, setSelectedLeadId] = useState<string | null>(null);
  const [closingSaleLead, setClosingSaleLead] = useState<LeadItem | null>(null);
  const [claimingId, setClaimingId] = useState<string | null>(null);
  const [manualRefreshing, setManualRefreshing] = useState(false);
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<Date | null>(null);
  const [isOffline, setIsOffline] = useState(false);
  const [toast, setToast] = useState<{ msg: string; tone: "success" | "error" } | null>(null);

  // Dispositivo salvo, desbloqueio nativo (Biometria / Face ID / Senha) e trava de inatividade (15 min)
  const [platformBioSupported, setPlatformBioSupported] = useState(false);
  const [userDevices, setUserDevices] = useState<DeviceCredentialItem[]>([]);
  const [loadingDevices, setLoadingDevices] = useState(true);
  const [savedDevice, setSavedDevice] = useState<SavedDeviceHint | null>(null);
  const [deviceModalOpen, setDeviceModalOpen] = useState(false);
  const [bioPromptDismissed, setBioPromptDismissed] = useState(true);
  const [lockReason, setLockReason] = useState<"manual" | "inactivity" | null>(
    initialLocked ? "manual" : null
  );
  const lastActivityTouchRef = useRef<number>(0);
  const leadsAbortRef = useRef<AbortController | null>(null);

  const cityPopoverRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const sessionStorageKey = `wow_workspace_session_v2:${user.id}:${user.activeBrand}`;
  const [sessionReady, setSessionReady] = useState(false);
  const hasLoadedLeadsOnceRef = useRef(false);
  const lastFetchedLeadsKeyRef = useRef<string | null>(null);
  const restoredScriptsRef = useRef(false);
  const restoredAiStatusRef = useRef(false);
  const latestSnapshotRef = useRef<WorkspaceSessionSnapshot | null>(null);
  const lastSyncedBrandRef = useRef<BrandKey>(initialUser.activeBrand);

  const notify = useCallback((msg: string, tone: "success" | "error" = "success") => {
    setToast({ msg, tone });
    window.setTimeout(() => {
      setToast((curr) => (curr?.msg === msg ? null : curr));
    }, 3600);
  }, []);

  // Sincroniza tema visual e título da página com a marca ativa do usuário
  useEffect(() => {
    applyBrandToDocument(user.activeBrand);
  }, [user.activeBrand]);

  const sessionRedirectingRef = useRef(false);

  const handleInvalidSession = useCallback(() => {
    if (sessionRedirectingRef.current) return;
    sessionRedirectingRef.current = true;
    writeAppLockedState(null);
    clearSavedDeviceHint();
    clearAllWorkspaceSnapshots();
    window.location.replace("/login?expired=1");
  }, []);

  const fetchUserDevices = useCallback(async () => {
    setLoadingDevices(true);
    try {
      const res = await fetch("/api/auth/webauthn/devices", { cache: "no-store" });
      if (res.status === 401) {
        handleInvalidSession();
        return;
      }
      if (!res.ok) return;
      const data = (await res.json()) as { devices?: DeviceCredentialItem[] };
      const list = Array.isArray(data.devices) ? data.devices : [];
      setUserDevices(list);

      const localHint = readSavedDeviceHint();
      if (localHint && localHint.userId === user.id) {
        const stillValid = list.some((d) => d.credentialId === localHint.credentialId);
        if (!stillValid) {
          clearSavedDeviceHint();
          setSavedDevice(null);
          setLockReason(null);
        } else {
          setSavedDevice(localHint);
        }
      }
    } catch {
      // ignora erro temporário de rede
    } finally {
      setLoadingDevices(false);
    }
  }, [handleInvalidSession, user.id]);

  // Verifica se a conta ainda existe/está ativa ao voltar para a aba
  useEffect(() => {
    const checkSessionAlive = () => {
      if (document.visibilityState !== "visible") return;
      void fetch("/api/auth/me", { cache: "no-store" })
        .then((res) => {
          if (res.status === 401) {
            handleInvalidSession();
          }
        })
        .catch(() => {});
    };
    document.addEventListener("visibilitychange", checkSessionAlive);
    return () => document.removeEventListener("visibilitychange", checkSessionAlive);
  }, [handleInvalidSession]);

  // Inicializa suporte a biometria, dispositivos salvos e estado de bloqueio
  useEffect(() => {
    let active = true;
    const localHint = readSavedDeviceHint();
    if (localHint && localHint.userId === user.id) {
      setSavedDevice(localHint);
    }
    setBioPromptDismissed(isBiometricPromptDismissed(user.id));

    void isPlatformBiometricSupported().then((supported) => {
      if (active) setPlatformBioSupported(supported);
    });

    void fetchUserDevices();

    return () => {
      active = false;
    };
  }, [fetchUserDevices, user.id]);

  const isCurrentDeviceProtected = Boolean(
    savedDevice &&
      savedDevice.userId === user.id &&
      userDevices.some((d) => d.credentialId === savedDevice.credentialId)
  );

  const triggerServerLock = useCallback((reason: "manual" | "inactivity") => {
    writeAppLockedState(reason);
    clearAllWorkspaceSnapshots();
    setLockReason(reason);
    setMobileMenuOpen(false);
    // Marca o cookie HttpOnly como bloqueado no servidor (423 Locked em todas as APIs do CRM)
    void fetch("/api/auth/lock", { method: "POST", keepalive: true }).catch(() => {});
  }, []);

  // Restaura bloqueio persistido e monitora inatividade de 15 min (sem travar ao ir rápido ao WhatsApp)
  useEffect(() => {
    if (lockReason) {
      clearAllWorkspaceSnapshots();
      return;
    }

    if (!isCurrentDeviceProtected) {
      return;
    }

    const storedLock = readAppLockedState();
    if (storedLock) {
      triggerServerLock(storedLock);
      return;
    }

    const lastAct = readLastActivity();
    if (lastAct && Date.now() - lastAct >= INACTIVITY_LOCK_MS) {
      triggerServerLock("inactivity");
      return;
    }

    const now = Date.now();
    lastActivityTouchRef.current = now;
    touchLastActivity(now);

    const recordActivity = () => {
      const ts = Date.now();
      if (ts - lastActivityTouchRef.current < 10_000) return;
      lastActivityTouchRef.current = ts;
      touchLastActivity(ts);
    };

    const checkInactivity = () => {
      const savedTs = readLastActivity() ?? lastActivityTouchRef.current;
      if (Date.now() - savedTs >= INACTIVITY_LOCK_MS) {
        triggerServerLock("inactivity");
      }
    };

    const onVisibility = () => {
      if (document.visibilityState === "visible") {
        checkInactivity();
      }
    };

    window.addEventListener("pointerdown", recordActivity, { passive: true });
    window.addEventListener("keydown", recordActivity, { passive: true });
    window.addEventListener("touchstart", recordActivity, { passive: true });
    window.addEventListener("scroll", recordActivity, { passive: true });
    document.addEventListener("visibilitychange", onVisibility);
    const interval = window.setInterval(checkInactivity, 30_000);

    return () => {
      window.removeEventListener("pointerdown", recordActivity);
      window.removeEventListener("keydown", recordActivity);
      window.removeEventListener("touchstart", recordActivity);
      window.removeEventListener("scroll", recordActivity);
      document.removeEventListener("visibilitychange", onVisibility);
      window.clearInterval(interval);
    };
  }, [isCurrentDeviceProtected, lockReason, triggerServerLock]);

  const handleLockNow = () => {
    if (!isCurrentDeviceProtected) return;
    triggerServerLock("manual");
  };

  useEffect(() => {
    try {
      const savedTz = window.localStorage.getItem("wow_timezone");
      if (savedTz && SUPPORTED_TIMEZONES.some((t) => t.value === savedTz)) {
        setTimeZone(savedTz);
      }
    } catch {
      // ignora em contextos restritos
    }
    const timer = window.setInterval(() => setClockTick((t) => t + 1), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  const currentTimeInfo = useMemo(() => {
    void clockTick;
    return getGreetingByTimezone(timeZone);
  }, [clockTick, timeZone]);

  const handleChangeTimeZone = (nextTz: string) => {
    setTimeZone(nextTz);
    try {
      window.localStorage.setItem("wow_timezone", nextTz);
    } catch {
      // ignora
    }
  };

  useEffect(() => {
    const t = window.setTimeout(() => setDebouncedQuery(searchQuery.trim()), 240);
    return () => window.clearTimeout(t);
  }, [searchQuery]);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (cityPopoverRef.current && !cityPopoverRef.current.contains(e.target as Node)) {
        setCityDropdownOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (lockReason) return;
      if (e.key === "Escape") {
        setCityDropdownOpen(false);
        setClosingSaleLead(null);
        setSelectedLeadId(null);
        setMobileMenuOpen(false);
      } else if (
        e.key === "/" &&
        document.activeElement?.tagName !== "INPUT" &&
        document.activeElement?.tagName !== "TEXTAREA" &&
        document.activeElement?.tagName !== "SELECT"
      ) {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    document.addEventListener("mousedown", onDocClick);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onDocClick);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [lockReason]);

  const currentLeadsQueryKey = useMemo(() => {
    const scope =
      activeNav === "mine"
        ? "mine"
        : activeNav === "free"
          ? "free"
          : activeNav === "regional"
            ? "regional"
            : "all";
    return JSON.stringify({
      brand: user.activeBrand,
      scope,
      state: selectedState,
      cities: selectedCities,
      niche: selectedNiche,
      difficulty:
        activeNav === "regional" || activeNav === "free" ? difficultyTab : "all",
      q: debouncedQuery,
    });
  }, [
    activeNav,
    debouncedQuery,
    difficultyTab,
    selectedCities,
    selectedNiche,
    selectedState,
    user.activeBrand,
  ]);

  // Restaura o estado da sessão atual (sobrevive à troca para o WhatsApp no iOS/Android;
  // limpa automaticamente quando o usuário fecha a guia/app e abre novamente).
  useEffect(() => {
    try {
      const raw = window.sessionStorage.getItem(sessionStorageKey);
      if (raw) {
        const snap = JSON.parse(raw) as Partial<WorkspaceSessionSnapshot>;
        if (snap && snap.version === 1 && Array.isArray(snap.leads)) {
          if (snap.activeNav) setActiveNav(snap.activeNav);
          if (typeof snap.selectedState === "string") setSelectedState(snap.selectedState);
          if (Array.isArray(snap.selectedCities)) setSelectedCities(snap.selectedCities);
          if (typeof snap.selectedNiche === "string") setSelectedNiche(snap.selectedNiche);
          if (snap.difficultyTab) setDifficultyTab(snap.difficultyTab);
          if (snap.mineFilter) setMineFilter(snap.mineFilter);
          if (typeof snap.searchQuery === "string") setSearchQuery(snap.searchQuery);
          if (typeof snap.debouncedQuery === "string") setDebouncedQuery(snap.debouncedQuery);
          if (typeof snap.selectedLeadId === "string" || snap.selectedLeadId === null) {
            setSelectedLeadId(snap.selectedLeadId);
          }

          setLeads(snap.leads);
          if (snap.kpis) setKpis(snap.kpis);
          if (Array.isArray(snap.locations)) setLocations(snap.locations);
          if (Array.isArray(snap.niches)) setNiches(snap.niches);

          if (Array.isArray(snap.scripts) && snap.scripts.length > 0) {
            setScripts(snap.scripts);
            restoredScriptsRef.current = true;
          }
          if (snap.aiStatus) {
            setAiStatus(snap.aiStatus);
            restoredAiStatusRef.current = true;
          }
          if (Array.isArray(snap.sales) && snap.sales.length > 0) {
            setSales(snap.sales);
          }
          if (snap.salesSummary) {
            setSalesSummary(snap.salesSummary);
          }

          hasLoadedLeadsOnceRef.current = true;
          lastFetchedLeadsKeyRef.current =
            typeof snap.leadsQueryKey === "string" ? snap.leadsQueryKey : null;
          setLeadsLoading(false);

          if (typeof snap.scrollY === "number" && snap.scrollY > 0) {
            const targetY = snap.scrollY;
            window.requestAnimationFrame(() => {
              window.scrollTo(0, targetY);
            });
          }
        }
      }
    } catch {
      // ignora erro de parse ou restrição de storage
    } finally {
      setSessionReady(true);
    }
  }, [sessionStorageKey]);

  const fetchLeads = useCallback(async () => {
    if (leadsAbortRef.current) {
      leadsAbortRef.current.abort();
    }
    const controller = new AbortController();
    leadsAbortRef.current = controller;

    if (!hasLoadedLeadsOnceRef.current) {
      setLeadsLoading(true);
    }
    setLeadsError(null);
    try {
      const scope =
        activeNav === "mine"
          ? "mine"
          : activeNav === "free"
            ? "free"
            : activeNav === "regional"
              ? "regional"
              : "all";

      const params = new URLSearchParams();
      params.set("scope", scope);
      if (selectedState !== "TODOS") params.set("state", selectedState);
      if (selectedCities.length > 0) params.set("cities", selectedCities.join(","));
      if (selectedNiche !== "TODOS") params.set("niche", selectedNiche);
      if (difficultyTab !== "all" && (activeNav === "regional" || activeNav === "free")) {
        params.set("difficulty", difficultyTab);
      }
      if (debouncedQuery) params.set("q", debouncedQuery);

      const res = await fetch(`/api/leads?${params.toString()}`, {
        cache: "no-store",
        signal: controller.signal,
      });
      if (res.status === 401) {
        handleInvalidSession();
        return;
      }
      if (res.status === 423) {
        setLockReason("manual");
        return;
      }
      if (!res.ok) {
        const errData = (await res.json().catch(() => null)) as { error?: string } | null;
        setLeadsError(errData?.error || "Não foi possível carregar os leads agora.");
        return;
      }

      const data = (await res.json()) as {
        leads: LeadItem[];
        kpis: WorkspaceKpis;
        facets: {
          locations: Array<{ state: string; city: string }>;
          niches: string[];
        };
      };

      if (controller.signal.aborted) return;

      hasLoadedLeadsOnceRef.current = true;
      lastFetchedLeadsKeyRef.current = currentLeadsQueryKey;
      setLeads(data.leads);
      setKpis(data.kpis);
      setLocations(data.facets.locations);
      setNiches(data.facets.niches);
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        return;
      }
      setLeadsError("Falha de conexão ao carregar leads. Verifique sua internet e tente novamente.");
    } finally {
      if (!controller.signal.aborted) {
        setLeadsLoading(false);
      }
    }
  }, [
    activeNav,
    currentLeadsQueryKey,
    debouncedQuery,
    difficultyTab,
    handleInvalidSession,
    selectedCities,
    selectedNiche,
    selectedState,
  ]);

  const fetchScripts = useCallback(async () => {
    const res = await fetch("/api/scripts", { cache: "no-store" });
    if (res.status === 401) {
      handleInvalidSession();
      return;
    }
    if (!res.ok) return;
    const data = (await res.json()) as { scripts: ScriptItem[] };
    setScripts(data.scripts);
  }, [handleInvalidSession]);

  const fetchSales = useCallback(async () => {
    setSalesLoading(true);
    try {
      const res = await fetch("/api/sales", { cache: "no-store" });
      if (res.status === 401) {
        handleInvalidSession();
        return;
      }
      if (!res.ok) return;
      const data = (await res.json()) as { sales: SaleItem[]; summary: SalesSummary };
      setSales(data.sales);
      setSalesSummary(data.summary);
    } finally {
      setSalesLoading(false);
    }
  }, []);

  const fetchPreviewsAndRefs = useCallback(async () => {
    if (!SKETCH_STUDIO_ENABLED) return;
    const [pRes, rRes] = await Promise.all([
      fetch("/api/previews", { cache: "no-store" }),
      fetch("/api/preview-references", { cache: "no-store" }),
    ]);
    if (pRes.ok) {
      const data = (await pRes.json()) as { previews: SitePreviewItem[] };
      setPreviews(data.previews);
    }
    if (rRes.ok) {
      const data = (await rRes.json()) as { references: PreviewReferenceItem[] };
      setReferences(data.references);
    }
  }, []);

  const fetchAiStatus = useCallback(async () => {
    const res = await fetch("/api/ai/status", { cache: "no-store" });
    if (!res.ok) return;
    const data = (await res.json()) as AiConfigStatus;
    setAiStatus(data);
  }, []);

  const fetchAdminData = useCallback(async () => {
    if (user.role !== "ADMIN") return;
    const [usersRes, rlRes] = await Promise.all([
      fetch("/api/admin/users", { cache: "no-store" }),
      fetch("/api/admin/rate-limits", { cache: "no-store" }),
    ]);
    if (usersRes.ok) {
      const uData = (await usersRes.json()) as { users: AdminUserItem[] };
      setAdminUsers(uData.users);
    }
    if (rlRes.ok) {
      const rData = (await rlRes.json()) as {
        rateLimits: AdminRateLimitItem[];
        recentAttempts: AdminLoginAttemptItem[];
      };
      setAdminRateLimits(rData.rateLimits);
      setAdminAttempts(rData.recentAttempts);
    }
  }, [user.role]);

  const refreshAll = useCallback(async () => {
    await Promise.all([
      fetchLeads(),
      fetchScripts(),
      fetchSales(),
      fetchPreviewsAndRefs(),
      fetchAiStatus(),
      fetchAdminData(),
    ]);
  }, [
    fetchAdminData,
    fetchAiStatus,
    fetchLeads,
    fetchPreviewsAndRefs,
    fetchSales,
    fetchScripts,
  ]);

  // Carga inicial leve em paralelo (pula se já restaurado do sessionStorage na mesma sessão)
  useEffect(() => {
    if (!sessionReady) return;
    const tasks: Array<Promise<void>> = [];
    if (!restoredScriptsRef.current) tasks.push(fetchScripts());
    if (!restoredAiStatusRef.current) tasks.push(fetchAiStatus());
    if (tasks.length > 0) {
      void Promise.all(tasks);
    }
  }, [fetchAiStatus, fetchScripts, sessionReady]);

  // Ao trocar de marca ativa, recarrega scripts e faturamento (leads recarrega pelo currentLeadsQueryKey)
  useEffect(() => {
    if (lastSyncedBrandRef.current === user.activeBrand) return;
    lastSyncedBrandRef.current = user.activeBrand;
    void fetchScripts();
    if (activeNav === "billing") {
      void fetchSales();
    }
  }, [activeNav, fetchSales, fetchScripts, user.activeBrand]);

  useEffect(() => {
    if (!sessionReady) return;
    const isLeadTab =
      activeNav === "regional" ||
      activeNav === "free" ||
      activeNav === "mine" ||
      !hasLoadedLeadsOnceRef.current;

    if (!isLeadTab) return;

    // Se os dados desta combinação exata de filtros já estão carregados na sessão, não refaz fetch
    if (
      hasLoadedLeadsOnceRef.current &&
      lastFetchedLeadsKeyRef.current === currentLeadsQueryKey
    ) {
      return;
    }

    void fetchLeads();
  }, [activeNav, currentLeadsQueryKey, fetchLeads, sessionReady]);

  // Mantém snapshot da sessão atualizado no sessionStorage (persiste ao ir para o WhatsApp e voltar)
  useEffect(() => {
    if (!sessionReady || !hasLoadedLeadsOnceRef.current) return;
    const snapshot: WorkspaceSessionSnapshot = {
      version: 1,
      activeNav,
      selectedState,
      selectedCities,
      selectedNiche,
      difficultyTab,
      mineFilter,
      searchQuery,
      debouncedQuery,
      selectedLeadId,
      leads,
      kpis,
      locations,
      niches,
      scripts,
      aiStatus,
      sales,
      salesSummary,
      leadsQueryKey: lastFetchedLeadsKeyRef.current ?? currentLeadsQueryKey,
      scrollY: typeof window !== "undefined" ? window.scrollY : 0,
    };
    latestSnapshotRef.current = snapshot;
    try {
      window.sessionStorage.setItem(sessionStorageKey, JSON.stringify(snapshot));
    } catch {
      // ignora se cota do storage exceder
    }
  }, [
    activeNav,
    aiStatus,
    currentLeadsQueryKey,
    debouncedQuery,
    difficultyTab,
    kpis,
    leads,
    locations,
    mineFilter,
    niches,
    sales,
    salesSummary,
    scripts,
    searchQuery,
    selectedCities,
    selectedLeadId,
    selectedNiche,
    selectedState,
    sessionReady,
    sessionStorageKey,
  ]);

  // Salva a posição exata de rolagem no momento em que o usuário sai para o WhatsApp
  useEffect(() => {
    const persistScroll = () => {
      if (!latestSnapshotRef.current) return;
      try {
        const updated: WorkspaceSessionSnapshot = {
          ...latestSnapshotRef.current,
          scrollY: window.scrollY,
        };
        latestSnapshotRef.current = updated;
        window.sessionStorage.setItem(sessionStorageKey, JSON.stringify(updated));
      } catch {
        // ignora
      }
    };

    const onVisibilityChange = () => {
      if (document.visibilityState === "hidden") {
        persistScroll();
      }
    };

    window.addEventListener("pagehide", persistScroll);
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      window.removeEventListener("pagehide", persistScroll);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [sessionStorageKey]);

  useEffect(() => {
    if (
      (activeNav === "admin" || selectedLeadId) &&
      user.role === "ADMIN" &&
      adminUsers.length === 0
    ) {
      void fetchAdminData();
    }
  }, [activeNav, adminUsers.length, fetchAdminData, selectedLeadId, user.role]);

  useEffect(() => {
    if (activeNav === "billing" && sales.length === 0 && !salesSummary) {
      void fetchSales();
    } else if (activeNav === "previews") {
      void fetchPreviewsAndRefs();
    }
  }, [activeNav, fetchPreviewsAndRefs, fetchSales, sales.length, salesSummary]);

  const selectedLead = useMemo(
    () => leads.find((l) => l.id === selectedLeadId) ?? null,
    [leads, selectedLeadId]
  );

  const dbCitySet = useMemo(() => {
    const set = new Set<string>();
    for (const loc of locations) {
      set.add(`${normalizeText(loc.city)}|${loc.state.toUpperCase()}`);
    }
    return set;
  }, [locations]);

  const dbStatesSet = useMemo(
    () => new Set(locations.map((l) => l.state.toUpperCase())),
    [locations]
  );

  // Carrega todos os municípios do IBGE para o estado selecionado (ou busca nacional nos 5.570 municípios)
  useEffect(() => {
    let cancelled = false;
    const trimmedQ = citySearch.trim();

    if (selectedState !== "TODOS") {
      const cached = stateCitiesCacheRef.current.get(selectedState);
      if (cached) {
        setCatalogCities(cached);
        setCatalogTotal(cached.length);
        setCatalogLoading(false);
        return;
      }

      setCatalogLoading(true);
      fetch(`/api/locations/cities?state=${encodeURIComponent(selectedState)}`)
        .then((res) => (res.ok ? res.json() : null))
        .then((data: { items?: Array<{ city: string; state: string }>; total?: number } | null) => {
          if (cancelled || !data?.items) return;
          stateCitiesCacheRef.current.set(selectedState, data.items);
          setCatalogCities(data.items);
          setCatalogTotal(data.total ?? data.items.length);
        })
        .catch(() => {})
        .finally(() => {
          if (!cancelled) setCatalogLoading(false);
        });

      return () => {
        cancelled = true;
      };
    }

    // Brasil inteiro (TODOS): busca nos 5.570 municípios quando digitar >= 2 letras, ou capitais + cidades do CRM
    const timer = setTimeout(() => {
      setCatalogLoading(true);
      const qs = new URLSearchParams({ state: "TODOS" });
      if (trimmedQ.length >= 2) {
        qs.set("q", trimmedQ);
      }
      fetch(`/api/locations/cities?${qs.toString()}`)
        .then((res) => (res.ok ? res.json() : null))
        .then((data: { items?: Array<{ city: string; state: string }>; total?: number } | null) => {
          if (cancelled || !data?.items) return;
          setCatalogCities(data.items);
          setCatalogTotal(data.total ?? 5570);
        })
        .catch(() => {})
        .finally(() => {
          if (!cancelled) setCatalogLoading(false);
        });
    }, trimmedQ.length >= 2 ? 220 : 0);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [selectedState, citySearch]);

  const filteredCityOptions = useMemo(() => {
    const qNorm = normalizeText(citySearch);
    const mergedMap = new Map<string, { city: string; state: string; hasLeads: boolean }>();

    // Inclui cidades já cadastradas nos leads para o filtro atual
    for (const loc of locations) {
      const uf = loc.state.toUpperCase();
      if (selectedState !== "TODOS" && uf !== selectedState) continue;
      const key = `${normalizeText(loc.city)}|${uf}`;
      if (!mergedMap.has(key)) {
        mergedMap.set(key, { city: loc.city, state: uf, hasLeads: true });
      }
    }

    // Inclui cidades oficiais do IBGE retornadas pela API
    for (const item of catalogCities) {
      const uf = item.state.toUpperCase();
      if (selectedState !== "TODOS" && uf !== selectedState) continue;
      const key = `${normalizeText(item.city)}|${uf}`;
      if (!mergedMap.has(key)) {
        mergedMap.set(key, {
          city: item.city,
          state: uf,
          hasLeads: dbCitySet.has(key),
        });
      }
    }

    let list = Array.from(mergedMap.values());
    if (qNorm) {
      list = list.filter(
        (item) =>
          normalizeText(item.city).includes(qNorm) ||
          item.state.toLowerCase() === qNorm
      );
    }

    list.sort((a, b) => {
      const aSelected = selectedCities.includes(a.city) ? 1 : 0;
      const bSelected = selectedCities.includes(b.city) ? 1 : 0;
      if (aSelected !== bSelected) return bSelected - aSelected;
      if (!qNorm && a.hasLeads !== b.hasLeads) return a.hasLeads ? -1 : 1;
      return a.city.localeCompare(b.city, "pt-BR");
    });

    return list;
  }, [catalogCities, citySearch, dbCitySet, locations, selectedCities, selectedState]);

  const toggleCity = (city: string) => {
    setSelectedCities((prev) =>
      prev.includes(city) ? prev.filter((c) => c !== city) : [...prev, city]
    );
  };

  const handleClaimLead = async (lead: LeadItem) => {
    setClaimingId(lead.id);
    try {
      const res = await fetch(`/api/leads/${lead.id}/claim`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ markContacted: false }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        notify(data.error || "Não foi possível assumir o lead.", "error");
        await fetchLeads();
        return;
      }
      notify(`${lead.companyName} assumido! Disponível em Meus Atendimentos.`);
      await fetchLeads();
      setActiveNav("mine");
      setSelectedLeadId(lead.id);
    } catch {
      notify("Erro de conexão ao assumir lead.", "error");
    } finally {
      setClaimingId(null);
    }
  };

  const handleManualRefresh = async () => {
    setManualRefreshing(true);
    try {
      await refreshAll();
      setLastSyncedAt(new Date());
      notify("Dados atualizados.");
    } finally {
      setManualRefreshing(false);
    }
  };

  useEffect(() => {
    if (!leadsLoading) {
      setLastSyncedAt(new Date());
    }
  }, [leads, leadsLoading]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    setIsOffline(!navigator.onLine);
    const onOnline = () => setIsOffline(false);
    const onOffline = () => setIsOffline(true);

    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCommandPaletteOpen((open) => !open);
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "l") {
        if (userDevices.length > 0 || savedDevice) {
          e.preventDefault();
          setLockReason("manual");
          writeAppLockedState("manual");
        }
        return;
      }
      if (e.key === "Escape") {
        if (commandPaletteOpen) {
          setCommandPaletteOpen(false);
        } else if (selectedLeadId) {
          setSelectedLeadId(null);
        } else if (mobileMenuOpen) {
          setMobileMenuOpen(false);
        }
      }
    };

    const onNativeBack = (e: Event) => {
      if (commandPaletteOpen) {
        e.preventDefault();
        setCommandPaletteOpen(false);
      } else if (closingSaleLead) {
        e.preventDefault();
        setClosingSaleLead(null);
      } else if (quickCadenceOpen) {
        e.preventDefault();
        setQuickCadenceOpen(false);
      } else if (selectedLeadId) {
        e.preventDefault();
        setSelectedLeadId(null);
      } else if (mobileMenuOpen) {
        e.preventDefault();
        setMobileMenuOpen(false);
      }
    };

    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("wow:back", onNativeBack);
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("wow:back", onNativeBack);
    };
  }, [
    closingSaleLead,
    commandPaletteOpen,
    mobileMenuOpen,
    quickCadenceOpen,
    savedDevice,
    selectedLeadId,
    userDevices.length,
  ]);

  const handleGoHome = () => {
    setActiveNav("regional");
    setSelectedLeadId(null);
    setMobileMenuOpen(false);
    setMobileFiltersOpen(false);
    setCityDropdownOpen(false);
    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  const handleOptimisticContact = useCallback(
    (leadId: string, wasAvailable: boolean) => {
      const nowIso = new Date().toISOString();
      const currentTarget = leads.find((item) => item.id === leadId);
      const isFirstContact = Boolean(currentTarget && !currentTarget.contactedAt);

      setLeads((prev) =>
        prev.map((item) => {
          if (item.id !== leadId) return item;
          return {
            ...item,
            status:
              item.status === "DISPONIVEL" || item.status === "EM_ATENDIMENTO"
                ? "CONTATADO"
                : item.status,
            contactedAt: item.contactedAt ?? nowIso,
            assignedToId: wasAvailable ? user.id : item.assignedToId,
            assignedAt: wasAvailable ? nowIso : item.assignedAt,
            assignedTo: wasAvailable
              ? { id: user.id, name: user.name, role: user.role }
              : item.assignedTo,
          };
        })
      );

      setKpis((prev) => ({
        ...prev,
        freeLeadsCount: wasAvailable ? Math.max(0, prev.freeLeadsCount - 1) : prev.freeLeadsCount,
        myActiveCount: wasAvailable ? prev.myActiveCount + 1 : prev.myActiveCount,
        contactedTodayCount: isFirstContact
          ? prev.contactedTodayCount + 1
          : prev.contactedTodayCount,
      }));
    },
    [leads, user.id, user.name, user.role]
  );

  const handleSwitchBrand = async (nextBrand: BrandKey) => {
    if (
      user.brandAccess !== "BOTH" ||
      nextBrand === user.activeBrand ||
      switchingBrand
    ) {
      return;
    }

    setSwitchingBrand(true);
    try {
      const res = await fetch("/api/auth/brand", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ brand: nextBrand }),
      });
      const data = (await res.json()) as { activeBrand?: BrandKey; error?: string };
      if (!res.ok || !data.activeBrand) {
        notify(data.error || "Não foi possível alternar a marca.", "error");
        return;
      }

      const resolved = data.activeBrand;
      try {
        window.sessionStorage.removeItem(`wow_workspace_session_v2:${user.id}:${resolved}`);
      } catch {
        // ignora
      }

      hasLoadedLeadsOnceRef.current = false;
      lastFetchedLeadsKeyRef.current = null;
      restoredScriptsRef.current = false;
      latestSnapshotRef.current = null;

      setSelectedLeadId(null);
      setClosingSaleLead(null);
      setQuickCadenceOpen(false);
      setSelectedState("TODOS");
      setSelectedCities([]);
      setSelectedNiche("TODOS");
      setDifficultyTab("all");
      setMineFilter("all");
      setSearchQuery("");
      setDebouncedQuery("");
      setLeads([]);
      setLocations([]);
      setNiches([]);
      setScripts([]);
      setSales([]);
      setSalesSummary(null);
      setPreviews([]);
      setReferences([]);
      setSketchTargetLead(null);
      setKpis({ ...EMPTY_KPIS, dailyGoal: user.dailyGoal });
      setLeadsLoading(true);

      applyBrandToDocument(resolved);
      updateSavedDeviceBrand(user.id, resolved);
      setSavedDevice((prev) =>
        prev && prev.userId === user.id ? { ...prev, activeBrand: resolved } : prev
      );
      setUser((prev) => ({ ...prev, activeBrand: resolved }));
      setMobileMenuOpen(false);
      notify(`Ambiente alternado para ${getBrandMeta(resolved).name}.`);
    } catch {
      notify("Erro de conexão ao alternar de marca.", "error");
    } finally {
      setSwitchingBrand(false);
    }
  };

  const handleLogout = async () => {
    writeAppLockedState(null);
    setLockReason(null);
    clearAllWorkspaceSnapshots();
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } catch {
      // mesmo offline, redireciona para login
    } finally {
      router.replace("/login");
      router.refresh();
    }
  };

  const navItems: Array<{
    id: NavSection;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: number;
    adminOnly?: boolean;
  }> = [
    { id: "operations", label: "Operações", icon: LayoutTemplate },
    { id: "regional", label: "Prospecção Regional", icon: Globe2 },
    { id: "mine", label: "Meus Atendimentos", icon: Briefcase, badge: kpis.myActiveCount },
    { id: "free", label: "Fila de Leads Livres", icon: Inbox, badge: kpis.freeLeadsCount },
    { id: "ai", label: "Central IA (Gemini)", icon: Sparkles },
    { id: "scripts", label: "Scripts de Vendas", icon: FileText },
    {
      id: "billing",
      label: user.role === "ADMIN" ? "Faturamento & Comprovantes" : "Minhas Vendas",
      icon: DollarSign,
    },
    ...(SKETCH_STUDIO_ENABLED
      ? [{ id: "previews" as const, label: "Ofertas & Modelos", icon: LayoutTemplate }]
      : []),
    { id: "admin", label: "Configurações / Equipe", icon: Settings, adminOnly: true },
  ];

  const visibleNavItems = navItems.filter(
    (item) => !item.adminOnly || user.role === "ADMIN"
  );

  const isLeadScreen =
    activeNav === "regional" || activeNav === "free" || activeNav === "mine";

  return (
    <div className="flex min-h-dvh bg-canvas text-ink">
      {/* Backdrop menu mobile */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/65 backdrop-blur-xs lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      {/* 1. SIDEBAR ESQUERDA (Fixa no Desktop / Menu Lateral no Mobile) */}
      <aside
        className={`pt-safe-header fixed inset-y-0 left-0 z-50 flex w-72 max-w-[84vw] flex-col border-r border-subtle bg-surface shadow-2xl transition-transform lg:sticky lg:top-0 lg:z-30 lg:h-dvh lg:w-[248px] lg:translate-x-0 lg:pt-0 lg:shadow-none ${
          mobileMenuOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="flex h-16 items-center justify-between border-b border-subtle px-4">
          <BrandLogo brand={user.activeBrand} onClick={handleGoHome} />
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            aria-label="Fechar menu"
            className="flex h-9 w-9 items-center justify-center rounded-lg text-ink-secondary lg:hidden"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Seletor de Marca aprimorado (exibido para usuários com acesso a WOW + Vendra) */}
        {user.brandAccess === "BOTH" && (
          <div className="border-b border-subtle px-3 py-3">
            <div className="mb-2 flex items-center justify-between px-1">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-ink-muted">
                Ambiente ativo
              </span>
              <span className="font-mono text-[10px] text-ink-muted">
                {switchingBrand
                  ? "Trocando…"
                  : user.activeBrand === "VENDRA"
                    ? "P&B"
                    : "Carmesim"}
              </span>
            </div>
            <div
              role="group"
              aria-label="Alternar entre WOW Systems e Vendra"
              className="grid grid-cols-2 gap-1.5 rounded-xl border border-subtle bg-canvas p-1"
            >
              {BRAND_KEYS.map((key) => {
                const active = user.activeBrand === key;
                const meta = BRAND_META[key];
                const isVendraItem = key === "VENDRA";
                return (
                  <button
                    key={key}
                    type="button"
                    disabled={switchingBrand}
                    onClick={() => void handleSwitchBrand(key)}
                    className={`flex h-9 items-center justify-center gap-1.5 rounded-lg px-2 text-xs font-semibold transition-all disabled:opacity-60 ${
                      active
                        ? "bg-crimson text-on-accent shadow-xs"
                        : "text-ink-secondary hover:bg-hover hover:text-ink"
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className={`flex h-4 w-4 shrink-0 items-center justify-center rounded p-0.5 ${
                        active ? "bg-white/95" : "bg-elevated"
                      }`}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={isVendraItem ? "/brand/vendra-logo.svg" : "/brand/wow-logo.png"}
                        alt=""
                        className="h-full w-full object-contain"
                      />
                    </span>
                    <span className={isVendraItem ? "tracking-wider" : ""}>
                      {meta.shortName}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <nav aria-label="Navegação principal" className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
          {visibleNavItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeNav === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActiveNav(item.id);
                  setMobileMenuOpen(false);
                }}
                className={`relative flex h-10 w-full items-center justify-between rounded-xl px-3 text-left text-[13px] transition-colors ${
                  isActive
                    ? "border border-crimson/25 bg-crimson/12 font-semibold text-ink"
                    : "border border-transparent font-medium text-ink-secondary hover:bg-hover hover:text-ink"
                }`}
              >
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute left-0 top-2 bottom-2 w-[3px] rounded-r-full bg-crimson"
                  />
                )}
                <span className="flex items-center gap-2.5 pl-0.5">
                  <Icon
                    className={`h-4 w-4 shrink-0 ${
                      isActive ? "text-crimson" : "text-ink-muted"
                    }`}
                  />
                  <span className="truncate">{item.label}</span>
                </span>
                {typeof item.badge === "number" && (
                  <span
                    className={`rounded-md px-1.5 py-0.5 font-mono text-[11px] font-semibold tabular-nums ${
                      item.id === "mine"
                        ? "bg-crimson text-ink"
                        : "bg-elevated text-ink-secondary"
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Rodapé limpo: Instalar App (mobile) + Fuso Horário compacto + Sessão & Sair */}
        <div className="space-y-3 border-t border-subtle p-3.5">
          <WhatsAppAlerts key={sessionStorageKey} scope={sessionStorageKey} />
          <InstallAppButton />

          <div className="space-y-2 rounded-xl border border-subtle bg-elevated/55 p-2.5">
            <div className="flex items-center justify-between gap-2 text-[11px]">
              <span className="inline-flex items-center gap-1.5 font-medium text-ink-secondary">
                <Clock className="h-3.5 w-3.5 text-crimson" />
                Fuso horário
              </span>
              <span className="font-mono text-xs font-semibold text-ink tabular-nums">
                {currentTimeInfo.formattedTime}
              </span>
            </div>
            <select
              aria-label="Selecionar fuso horário"
              value={timeZone}
              onChange={(e) => handleChangeTimeZone(e.target.value)}
              className="h-8 w-full rounded-lg border border-subtle bg-surface pl-2.5 pr-7 text-xs font-medium text-ink focus:border-crimson"
            >
              {SUPPORTED_TIMEZONES.map((tz) => (
                <option key={tz.value} value={tz.value}>
                  {tz.label}
                </option>
              ))}
            </select>
            <div className="truncate text-[11px] text-ink-muted">
              1ª msg: <span className="font-medium text-ink-secondary">{currentTimeInfo.firstMessage}</span>
            </div>
          </div>

          <div className="flex items-center justify-between gap-2 px-1">
            <div className="flex min-w-0 items-center gap-2.5">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-crimson/15 font-display text-xs font-bold text-crimson">
                {user.name.slice(0, 1).toUpperCase()}
              </span>
              <div className="min-w-0 leading-tight">
                <div className="truncate text-xs font-semibold text-ink">{user.name}</div>
                <div className="flex items-center gap-1.5 text-[11px] text-ink-muted">
                  <ShieldCheck className="h-3 w-3 text-emerald-brand" />
                  <span className="font-mono tabular-nums">{rateLimit.remainingAttempts}/10</span>
                </div>
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-1">
              <button
                type="button"
                onClick={() => {
                  setDeviceModalOpen(true);
                  setMobileMenuOpen(false);
                }}
                title={
                  isCurrentDeviceProtected
                    ? "Desbloqueio do dispositivo ativo — gerenciar aparelhos"
                    : "Ativar desbloqueio com biometria, Face ID ou senha do aparelho"
                }
                aria-label="Gerenciar desbloqueio do dispositivo"
                className={`relative flex h-8 w-8 items-center justify-center rounded-lg border transition-colors ${
                  isCurrentDeviceProtected
                    ? "border-emerald-brand/40 bg-emerald-brand/12 text-emerald-brand hover:bg-emerald-brand/20"
                    : "border-subtle bg-canvas text-ink-secondary hover:border-strong hover:text-ink"
                }`}
              >
                <Fingerprint className="h-3.5 w-3.5" />
              </button>
              {isCurrentDeviceProtected && (
                <button
                  type="button"
                  onClick={handleLockNow}
                  title="Bloquear tela agora"
                  aria-label="Bloquear tela agora"
                  className="flex h-8 w-8 items-center justify-center rounded-lg border border-subtle bg-canvas text-ink-secondary transition-colors hover:border-crimson/50 hover:text-crimson"
                >
                  <Lock className="h-3.5 w-3.5" />
                </button>
              )}
              <button
                type="button"
                onClick={() => void handleLogout()}
                title="Sair da sessão"
                aria-label="Sair da sessão"
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-subtle bg-canvas text-ink-secondary transition-colors hover:border-danger-brand/40 hover:bg-danger-brand/10 hover:text-danger-brand"
              >
                <LogOut className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
      </aside>

      {/* COLUNA CENTRAL + TOPBAR */}
      <div className="wow-stage-bg flex min-w-0 flex-1 flex-col">
        {/* 2. TOPBAR EXECUTIVA TRANSLÚCIDA (2 linhas limpas no Mobile sem cortes + 1 linha no Desktop) */}
        <header className="pt-safe-header sticky top-0 z-20 border-b border-subtle bg-surface/90 backdrop-blur-xl">
          <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-2 px-3 sm:h-16 sm:px-5 lg:px-6">
            {/* Esquerda: Menu Mobile + Logo compacto / Filtros Desktop */}
            <div className="flex min-w-0 items-center gap-2">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                aria-label="Abrir menu"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-subtle bg-canvas text-ink-secondary lg:hidden"
              >
                <Menu className="h-4 w-4" />
              </button>

              <div className="flex min-w-0 items-center gap-2 lg:hidden">
                <BrandLogo brand={user.activeBrand} compact onClick={handleGoHome} />
                {user.brandAccess === "BOTH" && (
                  <div
                    role="group"
                    aria-label="Alternar marca"
                    className="inline-flex h-9 shrink-0 items-center rounded-xl border border-subtle bg-canvas p-0.5"
                  >
                    {(["WOW", "VENDRA"] as const).map((b) => {
                      const active = user.activeBrand === b;
                      const isVendraItem = b === "VENDRA";
                      return (
                        <button
                          key={b}
                          type="button"
                          disabled={switchingBrand}
                          onClick={() => void handleSwitchBrand(b)}
                          className={`inline-flex h-7 items-center gap-1 rounded-lg px-2 text-[11px] font-bold transition-all ${
                            active
                              ? "bg-crimson text-on-accent shadow-xs"
                              : "text-ink-muted hover:text-ink"
                          }`}
                        >
                          <span
                            aria-hidden="true"
                            className={`h-1.5 w-1.5 rounded-full ${
                              isVendraItem
                                ? active
                                  ? "bg-current"
                                  : "bg-ink-muted"
                                : active
                                  ? "bg-white"
                                  : "bg-[#E6192E]"
                            }`}
                          />
                          {isVendraItem ? "Vendra" : "WOW"}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Filtros regionais visíveis direto no Desktop (Brasil inteiro: 27 estados + 5.570 cidades) */}
              <div className="hidden items-center gap-2 lg:flex">
                <div className="flex h-9 items-center gap-1.5 rounded-xl border border-subtle bg-canvas pl-3 pr-1 transition-colors hover:border-strong">
                  <MapPin className="h-3.5 w-3.5 shrink-0 text-crimson" />
                  <select
                    aria-label="Filtrar por estado"
                    value={selectedState}
                    onChange={(e) => {
                      setSelectedState(e.target.value);
                      setSelectedCities([]);
                      setCitySearch("");
                    }}
                    className="h-full max-w-[185px] bg-transparent pl-1 pr-6 text-xs font-medium text-ink focus:outline-none"
                  >
                    <option value="TODOS" className="bg-surface">
                      Brasil inteiro (27 UFs)
                    </option>
                    {BR_STATES_META.map((st) => (
                      <option key={st.uf} value={st.uf} className="bg-surface">
                        {st.uf} ({st.name})
                        {dbStatesSet.has(st.uf) ? " *" : ""}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="relative" ref={cityPopoverRef}>
                  <button
                    type="button"
                    onClick={() => setCityDropdownOpen((o) => !o)}
                    className="inline-flex h-9 items-center gap-2 rounded-xl border border-subtle bg-canvas px-3 text-xs font-medium text-ink transition-colors hover:border-strong"
                  >
                    <span className="max-w-[160px] truncate">
                      {selectedCities.length === 0
                        ? selectedState === "TODOS"
                          ? "Escolher cidades"
                          : `Cidades de ${selectedState}`
                        : selectedCities.length === 1
                          ? selectedCities[0]
                          : `${selectedCities.length} cidades`}
                    </span>
                    <ChevronDown className="h-3.5 w-3.5 shrink-0 text-ink-muted" />
                  </button>

                  {cityDropdownOpen && (
                    <div className="wow-card absolute left-0 top-11 z-30 w-80 rounded-xl border border-subtle bg-surface p-2.5">
                      <div className="mb-2 flex items-center justify-between px-1 text-[11px] text-ink-muted">
                        <span>
                          {selectedState === "TODOS"
                            ? "Qualquer cidade do Brasil (IBGE)"
                            : `${catalogTotal} cidades em ${selectedState}`}
                        </span>
                        {selectedCities.length > 0 && (
                          <button
                            type="button"
                            onClick={() => setSelectedCities([])}
                            className="font-medium text-crimson hover:underline"
                          >
                            Limpar ({selectedCities.length})
                          </button>
                        )}
                      </div>

                      {/* Busca rápida entre os 5.570 municípios */}
                      <div className="relative mb-2">
                        <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-muted" />
                        <input
                          type="text"
                          value={citySearch}
                          onChange={(e) => setCitySearch(e.target.value)}
                          placeholder={
                            selectedState === "TODOS"
                              ? "Digite qualquer cidade do Brasil…"
                              : `Filtrar cidades de ${selectedState}…`
                          }
                          aria-label="Buscar cidade"
                          className="h-8 w-full rounded-lg border border-subtle bg-canvas pl-8 pr-7 text-xs text-ink placeholder:text-ink-muted focus:border-crimson"
                        />
                        {citySearch && (
                          <button
                            type="button"
                            onClick={() => setCitySearch("")}
                            aria-label="Limpar busca de cidade"
                            className="absolute right-2 top-1/2 -translate-y-1/2 text-ink-muted hover:text-ink"
                          >
                            <X className="h-3 w-3" />
                          </button>
                        )}
                      </div>

                      {/* Chips das cidades selecionadas */}
                      {selectedCities.length > 0 && (
                        <div className="mb-2 flex flex-wrap gap-1 border-b border-subtle pb-2">
                          {selectedCities.map((c) => (
                            <button
                              key={c}
                              type="button"
                              onClick={() => toggleCity(c)}
                              className="inline-flex items-center gap-1 rounded-md border border-crimson/40 bg-crimson/15 px-2 py-0.5 text-[11px] font-medium text-ink"
                            >
                              <span>{c}</span>
                              <X className="h-2.5 w-2.5 text-crimson" />
                            </button>
                          ))}
                        </div>
                      )}

                      <div className="max-h-60 space-y-0.5 overflow-y-auto pr-0.5">
                        {catalogLoading && filteredCityOptions.length === 0 ? (
                          <div className="px-2 py-4 text-center text-xs text-ink-muted">
                            Carregando cidades do IBGE…
                          </div>
                        ) : filteredCityOptions.length === 0 ? (
                          <div className="px-2 py-4 text-center text-xs text-ink-muted">
                            Nenhuma cidade encontrada para &ldquo;{citySearch}&rdquo;.
                          </div>
                        ) : (
                          filteredCityOptions.slice(0, 100).map((item) => {
                            const checked = selectedCities.includes(item.city);
                            return (
                              <button
                                key={`${item.city}-${item.state}`}
                                type="button"
                                onClick={() => toggleCity(item.city)}
                                className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs transition-colors ${
                                  checked
                                    ? "bg-crimson/15 text-ink"
                                    : "text-ink-secondary hover:bg-hover hover:text-ink"
                                }`}
                              >
                                <span className="truncate">
                                  {item.city}
                                  {selectedState === "TODOS" && (
                                    <span className="ml-1 text-[10px] text-ink-muted">
                                      /{item.state}
                                    </span>
                                  )}
                                </span>
                                <span className="flex shrink-0 items-center gap-1.5">
                                  {item.hasLeads && (
                                    <span className="rounded bg-emerald-brand/15 px-1.5 py-0.5 text-[10px] font-medium text-emerald-brand">
                                      Na base
                                    </span>
                                  )}
                                  {checked && <Check className="h-3.5 w-3.5 text-crimson" />}
                                </span>
                              </button>
                            );
                          })
                        )}
                      </div>

                      {filteredCityOptions.length > 100 && (
                        <p className="mt-1.5 border-t border-subtle pt-1.5 text-center text-[10px] text-ink-muted">
                          Mostrando 100 de {filteredCityOptions.length}. Digite para refinar.
                        </p>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Direita: Busca Global (Desktop) + Ações rápidas + Perfil */}
            <div className="flex shrink-0 items-center justify-end gap-1.5 sm:gap-2 lg:flex-1">
              <div className="relative hidden w-full max-w-xs lg:block xl:max-w-sm">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-muted" />
                <input
                  ref={searchInputRef}
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Buscar empresa, nicho ou telefone…"
                  aria-label="Busca global de leads"
                  className="h-9 w-full rounded-lg border border-subtle bg-canvas pl-9 pr-16 text-xs text-ink placeholder:text-ink-muted focus:border-crimson"
                />
                <button
                  type="button"
                  onClick={() => setCommandPaletteOpen(true)}
                  title="Abrir busca rápida e comandos (Ctrl+K)"
                  aria-label="Abrir busca rápida e comandos"
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded-md border border-subtle bg-surface px-1.5 py-0.5 font-mono text-[10px] font-medium text-ink-muted transition-colors hover:border-strong hover:text-ink"
                >
                  Ctrl+K
                </button>
              </div>

              <button
                type="button"
                disabled={manualRefreshing}
                onClick={() => void handleManualRefresh()}
                title="Atualizar dados manualmente"
                aria-label="Atualizar dados manualmente"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-subtle bg-canvas text-ink-secondary transition-colors hover:border-strong hover:text-ink disabled:opacity-50"
              >
                <RefreshCw
                  className={`h-4 w-4 ${manualRefreshing ? "animate-spin text-crimson" : ""}`}
                />
              </button>

              <ThemeToggle variant="icon" />

              <div className="hidden items-center gap-2 rounded-lg border border-subtle bg-canvas px-3 py-1.5 sm:flex">
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-crimson/20 text-[11px] font-bold text-crimson">
                  {user.name.slice(0, 1).toUpperCase()}
                </span>
                <div className="leading-tight">
                  <div className="text-xs font-semibold text-ink">{user.name}</div>
                  <div className="text-[10px] text-ink-muted">{user.role}</div>
                </div>
              </div>
            </div>
          </div>

          {/* Linha 2 dedicada no Mobile (< lg): Busca full-width + Botão de Filtros Regionais sem esmagar a topbar */}
          {isLeadScreen && (
            <div className="flex items-center gap-2 border-t border-subtle/60 px-3 py-2 lg:hidden">
              <div className="relative min-w-0 flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-muted" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Buscar empresa, nicho ou telefone…"
                  aria-label="Busca de leads no mobile"
                  className="h-10 w-full rounded-xl border border-subtle bg-canvas pl-9 pr-3 text-sm text-ink placeholder:text-ink-muted focus:border-crimson"
                />
              </div>
              <button
                type="button"
                onClick={() => setMobileFiltersOpen((v) => !v)}
                aria-label="Filtros regionais"
                className={`inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl border px-3 text-xs font-medium ${
                  selectedState !== "TODOS" || selectedCities.length > 0
                    ? "border-crimson bg-crimson/15 text-crimson"
                    : "border-subtle bg-canvas text-ink-secondary"
                }`}
              >
                <SlidersHorizontal className="h-4 w-4" />
                <span>Filtros</span>
              </button>
            </div>
          )}

          {/* Barra expansível de filtros regionais no Mobile (Brasil inteiro) */}
          {mobileFiltersOpen && isLeadScreen && (
            <div className="space-y-3 border-t border-subtle bg-canvas px-3 py-3 lg:hidden">
              <div className="flex items-center gap-2">
                <select
                  aria-label="Estado"
                  value={selectedState}
                  onChange={(e) => {
                    setSelectedState(e.target.value);
                    setSelectedCities([]);
                    setCitySearch("");
                  }}
                  className="h-10 flex-1 rounded-lg border border-subtle bg-surface pl-3 pr-8 text-sm font-medium text-ink focus:border-crimson"
                >
                  <option value="TODOS">Brasil inteiro (27 estados)</option>
                  {BR_STATES_META.map((st) => (
                    <option key={st.uf} value={st.uf}>
                      {st.uf} ({st.name})
                      {dbStatesSet.has(st.uf) ? " *" : ""}
                    </option>
                  ))}
                </select>
                {(selectedState !== "TODOS" || selectedCities.length > 0) && (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedState("TODOS");
                      setSelectedCities([]);
                      setCitySearch("");
                    }}
                    className="h-10 rounded-lg border border-subtle bg-surface px-3 text-xs text-crimson"
                  >
                    Limpar
                  </button>
                )}
              </div>

              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-muted" />
                <input
                  type="text"
                  value={citySearch}
                  onChange={(e) => setCitySearch(e.target.value)}
                  placeholder={
                    selectedState === "TODOS"
                      ? "Digite qualquer cidade do Brasil…"
                      : `Buscar entre as cidades de ${selectedState}…`
                  }
                  aria-label="Buscar cidade no mobile"
                  className="h-10 w-full rounded-lg border border-subtle bg-surface pl-9 pr-3 text-base text-ink placeholder:text-ink-muted focus:border-crimson"
                />
              </div>

              <div className="flex max-h-36 flex-wrap gap-1.5 overflow-y-auto">
                {catalogLoading && filteredCityOptions.length === 0 ? (
                  <span className="text-xs text-ink-muted">Carregando cidades do IBGE…</span>
                ) : (
                  filteredCityOptions.slice(0, 40).map((item) => {
                    const active = selectedCities.includes(item.city);
                    return (
                      <button
                        key={`${item.city}-${item.state}`}
                        type="button"
                        onClick={() => toggleCity(item.city)}
                        className={`h-8 rounded-lg border px-2.5 text-xs ${
                          active
                            ? "border-crimson bg-crimson/15 text-ink"
                            : "border-subtle bg-surface text-ink-secondary"
                        }`}
                      >
                        {item.city}
                        {selectedState === "TODOS" ? `/${item.state}` : ""}
                      </button>
                    );
                  })
                )}
              </div>
            </div>
          )}
        </header>

        {/* 3. ÁREA CENTRAL + SPLIT-PANE DESKTOP */}
        <div className="flex min-w-0 flex-1 items-start">
          <main className="mx-auto w-full max-w-7xl min-w-0 flex-1 px-3 py-4 pb-24 sm:px-5 sm:py-6 lg:px-6 lg:pb-8">
            {isOffline && (
              <div
                role="status"
                className="mb-4 flex items-center justify-between gap-3 rounded-xl border border-amber-brand/40 bg-amber-brand/10 px-4 py-2.5 text-xs text-amber-brand"
              >
                <span>Sem conexão com a internet. Algumas ações aguardam reconexão.</span>
                <button
                  type="button"
                  onClick={() => void handleManualRefresh()}
                  className="shrink-0 rounded-lg border border-amber-brand/40 px-2.5 py-1 text-[11px] font-semibold hover:bg-amber-brand/15"
                >
                  Tentar agora
                </button>
              </div>
            )}
          {/* Convite discreto para ativar desbloqueio por biometria / Face ID / senha do aparelho */}
          {platformBioSupported &&
            !loadingDevices &&
            !isCurrentDeviceProtected &&
            !bioPromptDismissed && (
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-subtle bg-surface px-4 py-3 text-xs">
                <div className="flex min-w-0 items-center gap-2.5">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-crimson/15 text-crimson">
                    <Fingerprint className="h-4 w-4" />
                  </span>
                  <div className="min-w-0">
                    <div className="font-semibold text-ink">
                      Salvar acesso neste dispositivo
                    </div>
                    <p className="text-[11px] text-ink-secondary">
                      Desbloqueie com biometria, Face ID ou a senha do celular sem redigitar o PIN toda vez.
                    </p>
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setDeviceModalOpen(true)}
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-crimson px-3 text-xs font-semibold text-ink hover:bg-crimson-hover"
                  >
                    <Fingerprint className="h-3.5 w-3.5" />
                    Ativar agora
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      dismissBiometricPrompt(user.id);
                      setBioPromptDismissed(true);
                    }}
                    aria-label="Dispensar aviso"
                    className="flex h-8 w-8 items-center justify-center rounded-lg text-ink-muted hover:bg-hover hover:text-ink"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>
            )}

          {activeNav === "operations" && <Operations key={sessionStorageKey} admin={user.role==="ADMIN"} closeSale={setClosingSaleLead} />}
          {isLeadScreen && (
            <LeadsWorkspaceView
              mode={activeNav as "regional" | "free" | "mine"}
              user={user}
              leads={leads}
              kpis={kpis}
              loading={leadsLoading}
              error={leadsError}
              onRetry={() => void fetchLeads()}
              searchQuery={searchQuery}
              difficultyTab={difficultyTab}
              onChangeDifficultyTab={setDifficultyTab}
              mineFilter={mineFilter}
              onChangeMineFilter={setMineFilter}
              niches={niches}
              selectedNiche={selectedNiche}
              onChangeNiche={setSelectedNiche}
              selectedState={selectedState}
              selectedCities={selectedCities}
              onClearAllFilters={() => {
                setSelectedState("TODOS");
                setSelectedCities([]);
                setSelectedNiche("TODOS");
                setDifficultyTab("all");
                setMineFilter("all");
                setSearchQuery("");
                setDebouncedQuery("");
              }}
              selectedLeadId={selectedLeadId}
              claimingId={claimingId}
              onSelectLead={(lead) => setSelectedLeadId(lead.id)}
              onClaimLead={handleClaimLead}
              onOpenCloseSale={(lead) => setClosingSaleLead(lead)}
              onOpenAiProspecting={() => setActiveNav("ai")}
              onOpenQuickCadence={() => setQuickCadenceOpen(true)}
            />
          )}

          {activeNav === "ai" && (
            <AiCenterView
              user={user}
              aiStatus={aiStatus}
              leads={leads}
              initialState={
                selectedState !== "TODOS"
                  ? selectedState
                  : (catalogCities.find((c) => c.city === selectedCities[0])?.state ??
                    locations.find((l) => l.city === selectedCities[0])?.state)
              }
              initialCities={selectedCities}
              onRefreshLeads={fetchLeads}
              onGoToAdminAi={() => {
                setAdminInitialTab("ai");
                setActiveNav("admin");
              }}
              onNotify={notify}
            />
          )}

          {activeNav === "scripts" && (
            <ScriptsView
              user={user}
              scripts={scripts}
              onRefresh={fetchScripts}
              onNotify={notify}
            />
          )}

          {activeNav === "billing" && (
            <BillingView
              user={user}
              sales={sales}
              summary={salesSummary}
              loading={salesLoading}
              onRefresh={refreshAll}
              onNotify={notify}
            />
          )}

          {SKETCH_STUDIO_ENABLED && activeNav === "previews" && (
            <PreviewGeneratorView
              user={user}
              aiStatus={aiStatus}
              leads={leads}
              previews={previews}
              references={references}
              initialLead={sketchTargetLead}
              onRefresh={fetchPreviewsAndRefs}
              onNotify={notify}
            />
          )}

          {activeNav === "admin" && user.role === "ADMIN" && (
            <AdminPanelView
              currentUserId={user.id}
              currentBrandAccess={user.brandAccess}
              activeBrand={user.activeBrand}
              users={adminUsers}
              rateLimits={adminRateLimits}
              recentAttempts={adminAttempts}
              aiStatus={aiStatus}
              initialSubTab={adminInitialTab}
              onRefreshAll={refreshAll}
              onNotify={notify}
            />
          )}
        </main>

          {/* INSPETOR ACOPLADO À DIREITA NO DESKTOP (Split-Pane sem escurecer a lista) */}
          {selectedLead && (
            <div className="hidden xl:block">
              <LeadDetailDrawer
                lead={selectedLead}
                user={user}
                timeZone={timeZone}
                scripts={scripts}
                sellers={adminUsers}
                variant="docked"
                onClose={() => setSelectedLeadId(null)}
                onRefresh={refreshAll}
                onOptimisticContact={handleOptimisticContact}
                onOpenCloseSale={(lead) => setClosingSaleLead(lead)}
                onOpenSketchStudio={(lead) => {
                  setSketchTargetLead(lead);
                  setSelectedLeadId(null);
                  setActiveNav("previews");
                }}
                onNotify={notify}
              />
            </div>
          )}
        </div>

        {/* BARRA DE STATUS NATIVA INFERIOR (Desktop) */}
        <DesktopStatusBar
          brandName={getBrandMeta(user.activeBrand).name}
          lastSyncedAt={lastSyncedAt}
          leadsCount={leads.length}
          canLock={isCurrentDeviceProtected}
          onOpenCommandPalette={() => setCommandPaletteOpen(true)}
        />
      </div>

      {/* DOCK FLUTUANTE MOBILE WEB */}
      {!selectedLead &&
        !closingSaleLead &&
        !quickCadenceOpen &&
        !mobileMenuOpen &&
        !deviceModalOpen &&
        !lockReason &&
        !commandPaletteOpen && (
          <MobileFloatingDock
            activeNav={activeNav}
            myActiveCount={kpis.myActiveCount}
            onSelect={(target) => {
              setActiveNav(target);
              setMobileFiltersOpen(false);
            }}
          />
        )}

      {/* BOTTOM SHEET MOBILE / GAVETA TABLET (< xl) */}
      {selectedLead && (
        <div className="xl:hidden">
          <div
            className="fixed inset-0 z-40 bg-black/60"
            onClick={() => setSelectedLeadId(null)}
          />
          <LeadDetailDrawer
            lead={selectedLead}
            user={user}
            timeZone={timeZone}
            scripts={scripts}
            sellers={adminUsers}
            variant="sheet"
            onClose={() => setSelectedLeadId(null)}
            onRefresh={refreshAll}
            onOptimisticContact={handleOptimisticContact}
            onOpenCloseSale={(lead) => setClosingSaleLead(lead)}
            onOpenSketchStudio={(lead) => {
              setSketchTargetLead(lead);
              setSelectedLeadId(null);
              setActiveNav("previews");
            }}
            onNotify={notify}
          />
        </div>
      )}

      {/* COMMAND PALETTE (Ctrl+K) */}
      <CommandPaletteModal
        open={commandPaletteOpen}
        onClose={() => setCommandPaletteOpen(false)}
        navItems={visibleNavItems}
        leads={leads}
        canSwitchBrand={user.brandAccess === "BOTH"}
        activeBrandLabel={getBrandMeta(user.activeBrand).name}
        canLock={isCurrentDeviceProtected}
        onSelectNav={(target) => {
          setActiveNav(target);
          setMobileMenuOpen(false);
        }}
        onSelectLead={(lead) => {
          setSelectedLeadId(lead.id);
        }}
        onOpenQuickCadence={() => setQuickCadenceOpen(true)}
        onRefresh={() => void handleManualRefresh()}
        onSwitchBrand={() => {
          const nextBrand = user.activeBrand === "WOW" ? "VENDRA" : "WOW";
          void handleSwitchBrand(nextBrand);
        }}
        onLockNow={handleLockNow}
      />

      {/* MODAL MODO DISPARO 1-A-1 */}
      <QuickCadenceModal
        open={quickCadenceOpen}
        leads={leads}
        user={user}
        timeZone={timeZone}
        scripts={scripts}
        onClose={() => setQuickCadenceOpen(false)}
        onOptimisticContact={handleOptimisticContact}
        onRefresh={refreshAll}
        onNotify={notify}
      />

      {/* MODAL OBRIGATÓRIO DE FECHAMENTO */}
      {closingSaleLead && (
        <CloseSaleModal
          key={closingSaleLead.id}
          lead={closingSaleLead}
          onClose={() => setClosingSaleLead(null)}
          onSuccess={() => {
            notify("Venda registrada com comprovante! Aguardando aprovação.");
            void refreshAll();
          }}
        />
      )}

      {/* MODAL DE SEGURANÇA & DISPOSITIVOS SALVOS */}
      <DeviceSecurityModal
        open={deviceModalOpen}
        user={user}
        platformSupported={platformBioSupported}
        devices={userDevices}
        savedDevice={savedDevice}
        loadingDevices={loadingDevices}
        onClose={() => setDeviceModalOpen(false)}
        onRefreshDevices={fetchUserDevices}
        onSavedDeviceChange={(hint) => {
          setSavedDevice(hint);
          if (hint) {
            setBioPromptDismissed(true);
            touchLastActivity();
          }
        }}
        onLockNow={handleLockNow}
        onNotify={notify}
      />

      {/* TELA DE BLOQUEIO DO DISPOSITIVO (SERVER-SIDE + MANUAL OU 15 MIN INATIVIDADE) */}
      {lockReason && (
        <DeviceLockOverlay
          reason={lockReason}
          user={user}
          savedDevice={savedDevice}
          onUnlock={() => {
            setLockReason(null);
            lastActivityTouchRef.current = Date.now();
            touchLastActivity();
            void refreshAll();
          }}
          onRevokedOrLogout={handleLogout}
        />
      )}

      {/* TOAST */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className={`wow-panel fixed bottom-5 left-4 right-4 z-50 flex items-center gap-2.5 rounded-xl border px-4 py-3 text-xs font-medium sm:left-auto sm:right-5 ${
            toast.tone === "error"
              ? "border-danger-brand/45 bg-surface text-danger-brand"
              : "border-emerald-brand/45 bg-surface text-emerald-brand"
          }`}
        >
          <span>{toast.msg}</span>
        </div>
      )}
    </div>
  );
}
