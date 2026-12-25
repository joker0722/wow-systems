"use client";

import React, { useEffect, useState } from "react";
import {
  Building2,
  Check,
  Clock,
  Copy,
  Download,
  FileSpreadsheet,
  Fingerprint,
  KeyRound,
  Plus,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
  Trash2,
  Unlock,
  Upload,
  UserCheck,
  UserPlus,
  UserX,
  X,
} from "lucide-react";
import { BRAND_ACCESS_META, getBrandMeta } from "@/lib/brand";
import { copyToClipboardSafe } from "@/lib/client-utils";
import {
  BR_STATES_META,
  formatBRL,
  formatCountdown,
  STANDARD_DIFFICULTIES,
} from "@/lib/constants";
import type {
  AdminLoginAttemptItem,
  AdminRateLimitItem,
  AdminUserItem,
  AiConfigStatus,
  BrandAccess,
  BrandKey,
  UserRole,
} from "@/types/crm";

type AdminPanelViewProps = {
  currentUserId: string;
  currentBrandAccess: BrandAccess;
  activeBrand: BrandKey;
  users: AdminUserItem[];
  rateLimits: AdminRateLimitItem[];
  recentAttempts: AdminLoginAttemptItem[];
  aiStatus: AiConfigStatus | null;
  initialSubTab?: "team" | "leads" | "ai" | "security";
  onRefreshAll: () => Promise<void>;
  onNotify: (msg: string, tone?: "success" | "error") => void;
};

const SAMPLE_CSV = `empresa,nicho,telefone,cidade,estado,endereco,dificuldades,websiteUrl,notes
Padaria Pão Quente,Padaria,19991112233,Americana,SP,"Av. Campos Salles, 210","Não possui site|Sem WhatsApp","",Movimento forte pela manhã
Clínica Bem Estar,Clínica Médica,19992223344,Piracicaba,SP,"Rua Moraes Barros, 540","Site Antigo / Lento",https://bemestar-exemplo.com.br,Site não responsivo`;

export function AdminPanelView({
  currentUserId,
  currentBrandAccess,
  activeBrand,
  users,
  rateLimits,
  recentAttempts,
  aiStatus,
  initialSubTab,
  onRefreshAll,
  onNotify,
}: AdminPanelViewProps) {
  const activeBrandMeta = getBrandMeta(activeBrand);
  const canManageBothBrands = currentBrandAccess === "BOTH";

  const [subTab, setSubTab] = useState<"team" | "leads" | "ai" | "security">(
    initialSubTab || "team"
  );
  const [teamBrandFilter, setTeamBrandFilter] = useState<"ALL" | BrandAccess>("ALL");

  useEffect(() => {
    if (initialSubTab) {
      setSubTab(initialSubTab);
    }
  }, [initialSubTab]);

  // Criar usuário
  const [newName, setNewName] = useState("");
  const [newRole, setNewRole] = useState<"VENDEDOR" | "ADMIN">("VENDEDOR");
  const [newBrandAccess, setNewBrandAccess] = useState<BrandAccess>(activeBrand);
  const [newGoal, setNewGoal] = useState(25);
  const [newPin, setNewPin] = useState("");
  const [creatingUser, setCreatingUser] = useState(false);
  const [revealedPin, setRevealedPin] = useState<{ name: string; pin: string } | null>(null);
  const [copiedPin, setCopiedPin] = useState(false);

  useEffect(() => {
    if (!canManageBothBrands || newBrandAccess !== "BOTH") {
      setNewBrandAccess(activeBrand);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeBrand, canManageBothBrands]);

  // Modais de redefinição de senha (PIN) e exclusão de usuário (somente Admin)
  const [resetTarget, setResetTarget] = useState<AdminUserItem | null>(null);
  const [customResetPin, setCustomResetPin] = useState("");
  const [resettingPin, setResettingPin] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<AdminUserItem | null>(null);
  const [deleteUserConfirmText, setDeleteUserConfirmText] = useState("");
  const [deletingUser, setDeletingUser] = useState(false);
  const [confirmClearAiKeyOpen, setConfirmClearAiKeyOpen] = useState(false);
  const [devicesTargetId, setDevicesTargetId] = useState<string | null>(null);
  const [revokingDeviceId, setRevokingDeviceId] = useState<string | null>(null);
  const [revokingAllDevices, setRevokingAllDevices] = useState(false);

  const devicesTarget = devicesTargetId
    ? users.find((u) => u.id === devicesTargetId) ?? null
    : null;

  // Criar lead manual
  const [leadForm, setLeadForm] = useState({
    companyName: "",
    niche: "Serviços Locais",
    phone: "",
    city: "Americana",
    state: "SP",
    address: "",
    googleMapsUrl: "",
    websiteUrl: "",
    notes: "",
    difficulties: ["Não possui site"] as string[],
  });
  const [creatingLead, setCreatingLead] = useState(false);
  const [adminStateCities, setAdminStateCities] = useState<string[]>([]);

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/locations/cities?state=${encodeURIComponent(leadForm.state)}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { items?: Array<{ city: string }> } | null) => {
        if (!cancelled && data?.items) {
          setAdminStateCities(data.items.map((i) => i.city));
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [leadForm.state]);

  // CSV Import
  const [csvText, setCsvText] = useState("");
  const [importingCsv, setImportingCsv] = useState(false);
  const [csvSummary, setCsvSummary] = useState<string | null>(null);

  // Gemini AI & Google Places Config
  const [geminiKeyInput, setGeminiKeyInput] = useState("");
  const [geminiModel, setGeminiModel] = useState<string>(
    aiStatus?.model || "auto"
  );
  useEffect(() => {
    if (aiStatus?.model) {
      setGeminiModel(aiStatus.model);
    }
  }, [aiStatus?.model]);
  const [placesKeyInput, setPlacesKeyInput] = useState("");
  const [savingAi, setSavingAi] = useState(false);

  const [busyIp, setBusyIp] = useState<string | null>(null);
  const [expiring, setExpiring] = useState(false);
  const [confirmClearLeadsOpen, setConfirmClearLeadsOpen] = useState(false);
  const [clearLeadsConfirmText, setClearLeadsConfirmText] = useState("");
  const [clearingLeads, setClearingLeads] = useState(false);
  const [editGoalsTarget, setEditGoalsTarget] = useState<AdminUserItem | null>(null);
  const [editName, setEditName] = useState("");
  const [editBrandAccess, setEditBrandAccess] = useState<BrandAccess>("WOW");
  const [editRole, setEditRole] = useState<UserRole>("VENDEDOR");
  const [editDailyGoal, setEditDailyGoal] = useState("25");
  const [editCommissionPct, setEditCommissionPct] = useState("15");
  const [editMonthlyGoal, setEditMonthlyGoal] = useState("5000");
  const [savingGoals, setSavingGoals] = useState(false);

  useEffect(() => {
    const hasOpenModal = Boolean(
      confirmClearLeadsOpen || deleteTarget || resetTarget || devicesTargetId || editGoalsTarget
    );
    if (!hasOpenModal) return;
    const closeTopModal = () => {
      if (confirmClearLeadsOpen && !clearingLeads) {
        setConfirmClearLeadsOpen(false);
        setClearLeadsConfirmText("");
      } else if (deleteTarget && !deletingUser) {
        setDeleteTarget(null);
        setDeleteUserConfirmText("");
      } else if (resetTarget && !resettingPin) {
        setResetTarget(null);
      } else if (devicesTargetId) {
        setDevicesTargetId(null);
      } else if (editGoalsTarget && !savingGoals) {
        setEditGoalsTarget(null);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeTopModal();
    };
    const onBack = (e: Event) => {
      e.preventDefault();
      closeTopModal();
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("wow:back", onBack);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("wow:back", onBack);
    };
  }, [
    clearingLeads,
    confirmClearLeadsOpen,
    deleteTarget,
    deletingUser,
    devicesTargetId,
    editGoalsTarget,
    resetTarget,
    resettingPin,
    savingGoals,
  ]);

  const openEditUserModal = (u: AdminUserItem) => {
    setEditGoalsTarget(u);
    setEditName(u.name);
    setEditBrandAccess(u.brandAccess || "WOW");
    setEditRole(u.role);
    setEditDailyGoal(String(u.dailyGoal));
    setEditCommissionPct(String(u.commissionPct ?? 15));
    setEditMonthlyGoal(String(u.monthlyRevenueGoal ?? 5000));
  };

  const renderBrandBadge = (access: BrandAccess) => {
    if (access === "VENDRA") {
      return (
        <span className="inline-flex items-center gap-1.5 rounded-md border border-strong bg-canvas px-2 py-0.5 text-[11px] font-semibold text-ink">
          <span
            aria-hidden="true"
            className="h-2 w-2 rounded-xs bg-ink"
          />
          Vendra
        </span>
      );
    }
    if (access === "BOTH") {
      return (
        <span className="inline-flex items-center gap-1.5 rounded-md border border-strong bg-elevated px-2 py-0.5 text-[11px] font-semibold text-ink">
          <span className="inline-flex items-center -space-x-0.5" aria-hidden="true">
            <span className="h-2 w-2 rounded-full bg-[#E6192E]" />
            <span className="h-2 w-2 rounded-full border border-canvas bg-ink" />
          </span>
          WOW + Vendra
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1.5 rounded-md border border-[#E6192E]/35 bg-[#E6192E]/12 px-2 py-0.5 text-[11px] font-semibold text-[#E6192E]">
        <span aria-hidden="true" className="h-2 w-2 rounded-full bg-[#E6192E]" />
        WOW
      </span>
    );
  };

  const visibleUsers =
    teamBrandFilter === "ALL"
      ? users
      : users.filter((u) => (u.brandAccess || "WOW") === teamBrandFilter);

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreatingUser(true);
    try {
      const payload: Record<string, unknown> = {
        name: newName,
        role: newRole,
        brandAccess: canManageBothBrands ? newBrandAccess : activeBrand,
        dailyGoal: Number(newGoal) || 25,
      };
      if (newPin.trim()) {
        payload.pin = newPin.trim();
      }
      const res = await fetch("/api/admin/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as {
        error?: string;
        user?: AdminUserItem;
        generatedPin?: string;
      };
      if (!res.ok) {
        onNotify(data.error || "Não foi possível criar usuário.", "error");
        return;
      }
      if (data.generatedPin && data.user) {
        setRevealedPin({ name: data.user.name, pin: data.generatedPin });
      }
      setNewName("");
      setNewPin("");
      onNotify("Colaborador cadastrado com sucesso.");
      await onRefreshAll();
    } catch {
      onNotify("Erro de conexão ao cadastrar usuário.", "error");
    } finally {
      setCreatingUser(false);
    }
  };

  const handleToggleActive = async (u: AdminUserItem) => {
    try {
      const res = await fetch(`/api/admin/users/${u.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ active: !u.active }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        onNotify(data.error || "Não foi possível atualizar status.", "error");
        return;
      }
      onNotify(u.active ? `${u.name} desativado.` : `${u.name} reativado.`);
      await onRefreshAll();
    } catch {
      onNotify("Erro ao atualizar usuário.", "error");
    }
  };

  const handleConfirmResetPin = async (autoGenerate: boolean) => {
    if (!resetTarget) return;
    if (!autoGenerate && !/^\d{6}$/.test(customResetPin)) {
      onNotify("Informe exatamente 6 dígitos numéricos para o novo PIN.", "error");
      return;
    }
    setResettingPin(true);
    try {
      const payload = autoGenerate
        ? { generateNewPin: true }
        : { pin: customResetPin };
      const res = await fetch(`/api/admin/users/${resetTarget.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as { error?: string; generatedPin?: string };
      if (!res.ok) {
        onNotify(data.error || "Não foi possível redefinir a senha (PIN).", "error");
        return;
      }
      if (data.generatedPin) {
        setRevealedPin({ name: resetTarget.name, pin: data.generatedPin });
      }
      onNotify(`Senha (PIN) de ${resetTarget.name} redefinida com sucesso.`);
      setResetTarget(null);
      setCustomResetPin("");
      await onRefreshAll();
    } catch {
      onNotify("Erro de conexão ao redefinir senha.", "error");
    } finally {
      setResettingPin(false);
    }
  };

  const handleRevokeUserDevice = async (userId: string, deviceId: string, deviceName: string) => {
    setRevokingDeviceId(deviceId);
    try {
      const res = await fetch(`/api/admin/users/${userId}/devices/${deviceId}`, {
        method: "DELETE",
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        onNotify(data.error || "Não foi possível revogar o dispositivo.", "error");
        return;
      }
      onNotify(`Dispositivo "${deviceName}" revogado.`);
      await onRefreshAll();
    } catch {
      onNotify("Erro de conexão ao revogar dispositivo.", "error");
    } finally {
      setRevokingDeviceId(null);
    }
  };

  const handleRevokeAllUserDevices = async (targetUser: AdminUserItem) => {
    setRevokingAllDevices(true);
    try {
      const res = await fetch(`/api/admin/users/${targetUser.id}/devices`, {
        method: "DELETE",
      });
      const data = (await res.json()) as { revokedCount?: number; error?: string };
      if (!res.ok) {
        onNotify(data.error || "Não foi possível revogar os dispositivos.", "error");
        return;
      }
      onNotify(
        `${data.revokedCount ?? 0} dispositivo(s) de ${targetUser.name} revogado(s).`
      );
      await onRefreshAll();
    } catch {
      onNotify("Erro de conexão ao revogar dispositivos.", "error");
    } finally {
      setRevokingAllDevices(false);
    }
  };

  const handleConfirmDeleteUser = async () => {
    if (!deleteTarget) return;
    setDeletingUser(true);
    try {
      const res = await fetch(`/api/admin/users/${deleteTarget.id}`, {
        method: "DELETE",
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        onNotify(data.error || "Não foi possível excluir o usuário.", "error");
        return;
      }
      onNotify(`Usuário ${deleteTarget.name} excluído permanentemente.`);
      setDeleteTarget(null);
      await onRefreshAll();
    } catch {
      onNotify("Erro de conexão ao excluir usuário.", "error");
    } finally {
      setDeletingUser(false);
    }
  };

  const handleCreateLead = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreatingLead(true);
    try {
      const res = await fetch("/api/leads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...leadForm,
          hasWebsite: Boolean(leadForm.websiteUrl.trim()),
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        onNotify(data.error || "Erro ao cadastrar lead.", "error");
        return;
      }
      onNotify("Lead cadastrado na fila livre.");
      setLeadForm({
        companyName: "",
        niche: "Serviços Locais",
        phone: "",
        city: "Americana",
        state: "SP",
        address: "",
        googleMapsUrl: "",
        websiteUrl: "",
        notes: "",
        difficulties: ["Não possui site"],
      });
      await onRefreshAll();
    } catch {
      onNotify("Erro de conexão ao cadastrar lead.", "error");
    } finally {
      setCreatingLead(false);
    }
  };

  const handleCsvFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setCsvText(text);
  };

  const handleImportCsv = async () => {
    if (!csvText.trim()) return;
    setImportingCsv(true);
    setCsvSummary(null);
    try {
      const res = await fetch("/api/leads/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ csv: csvText }),
      });
      const data = (await res.json()) as {
        imported?: number;
        skipped?: number;
        errors?: string[];
        error?: string;
      };
      if (!res.ok) {
        onNotify(data.error || data.errors?.[0] || "Falha na importação CSV.", "error");
        return;
      }
      const summary = `${data.imported ?? 0} leads importados, ${data.skipped ?? 0} ignorados.`;
      setCsvSummary(summary);
      onNotify(summary);
      setCsvText("");
      await onRefreshAll();
    } catch {
      onNotify("Erro ao importar CSV.", "error");
    } finally {
      setImportingCsv(false);
    }
  };

  const handleSaveAiConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingAi(true);
    try {
      const res = await fetch("/api/admin/ai-config", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(geminiKeyInput.trim() ? { apiKey: geminiKeyInput.trim() } : {}),
          ...(placesKeyInput.trim() ? { googlePlacesApiKey: placesKeyInput.trim() } : {}),
          model: geminiModel,
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        onNotify(data.error || "Erro ao salvar configuração do Gemini.", "error");
        return;
      }
      setGeminiKeyInput("");
      setPlacesKeyInput("");
      onNotify("Configurações de IA & Integrações salvas com criptografia AES-256.");
      await onRefreshAll();
    } catch {
      onNotify("Erro de conexão ao salvar chave Gemini.", "error");
    } finally {
      setSavingAi(false);
    }
  };

  const handleClearAiKey = async () => {
    setSavingAi(true);
    try {
      const res = await fetch("/api/admin/ai-config", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ clearKey: true }),
      });
      if (res.ok) {
        setConfirmClearAiKeyOpen(false);
        onNotify("Chave Gemini removida do banco.");
        await onRefreshAll();
      }
    } finally {
      setSavingAi(false);
    }
  };

  const handleUnlockIp = async (ip: string) => {
    setBusyIp(ip);
    try {
      const res = await fetch("/api/admin/rate-limits/unlock", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ip }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        onNotify(data.error || "Não foi possível desbloquear o IP.", "error");
        return;
      }
      onNotify(`IP ${ip} desbloqueado.`);
      await onRefreshAll();
    } catch {
      onNotify("Erro de conexão ao desbloquear IP.", "error");
    } finally {
      setBusyIp(null);
    }
  };

  const handleExpireNow = async () => {
    setExpiring(true);
    try {
      const res = await fetch("/api/leads/expire", { method: "POST" });
      const data = (await res.json()) as { releasedCount?: number; error?: string };
      if (!res.ok) {
        onNotify(data.error || "Erro ao verificar leads expirados.", "error");
        return;
      }
      onNotify(`${data.releasedCount ?? 0} leads expirados devolvidos à fila livre.`);
      await onRefreshAll();
    } catch {
      onNotify("Erro ao executar devolução automática.", "error");
    } finally {
      setExpiring(false);
    }
  };

  const handleSaveUserGoals = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editGoalsTarget) return;
    const trimmedName = editName.trim();
    if (trimmedName.length < 2 || trimmedName.length > 80) {
      onNotify("O nome do colaborador deve ter entre 2 e 80 caracteres.", "error");
      return;
    }

    setSavingGoals(true);
    try {
      const selfProfileChanged =
        editGoalsTarget.id === currentUserId &&
        (editBrandAccess !== editGoalsTarget.brandAccess ||
          trimmedName !== editGoalsTarget.name);

      const res = await fetch(`/api/admin/users/${editGoalsTarget.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: trimmedName,
          ...(canManageBothBrands ? { brandAccess: editBrandAccess } : {}),
          ...(editGoalsTarget.id !== currentUserId ? { role: editRole } : {}),
          dailyGoal: Math.max(1, Math.min(500, Math.round(Number(editDailyGoal) || 25))),
          commissionPct: Math.max(0, Math.min(100, Number(editCommissionPct.replace(",", ".")) || 0)),
          monthlyRevenueGoal: Math.max(
            0,
            Math.min(1_000_000, Number(editMonthlyGoal.replace(",", ".")) || 0)
          ),
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        onNotify(data.error || "Não foi possível salvar configurações do usuário.", "error");
        return;
      }
      setEditGoalsTarget(null);
      onNotify(`Dados de ${trimmedName} atualizados.`);
      if (selfProfileChanged) {
        window.location.reload();
        return;
      }
      await onRefreshAll();
    } catch {
      onNotify("Erro de conexão ao salvar configurações.", "error");
    } finally {
      setSavingGoals(false);
    }
  };

  const handleClearAllLeads = async () => {
    setClearingLeads(true);
    try {
      const res = await fetch("/api/leads", { method: "DELETE" });
      const data = (await res.json()) as { deletedCount?: number; error?: string };
      if (!res.ok) {
        onNotify(data.error || "Não foi possível limpar os leads.", "error");
        return;
      }
      setConfirmClearLeadsOpen(false);
      onNotify(
        `${data.deletedCount ?? 0} lead${(data.deletedCount ?? 0) === 1 ? "" : "s"} removido${
          (data.deletedCount ?? 0) === 1 ? "" : "s"
        }. Base zerada.`
      );
      await onRefreshAll();
    } catch {
      onNotify("Erro de conexão ao limpar leads.", "error");
    } finally {
      setClearingLeads(false);
    }
  };

  const toggleDifficulty = (diff: string) => {
    setLeadForm((prev) => ({
      ...prev,
      difficulties: prev.difficulties.includes(diff)
        ? prev.difficulties.filter((d) => d !== diff)
        : [...prev.difficulties, diff],
    }));
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-ink sm:text-3xl">
            Configurações &amp; Equipe
          </h1>
          <p className="mt-1 text-sm text-ink-secondary">
            Gerencie vendedores, PINs únicos, importação CSV, chave do Gemini AI e IPs bloqueados.
          </p>
        </div>

        <div className="flex gap-1.5 overflow-x-auto pb-1 lg:pb-0">
          {(
            [
              { id: "team", label: "Equipe & PINs" },
              { id: "leads", label: "Leads & CSV" },
              { id: "ai", label: "Gemini AI" },
              { id: "security", label: "Segurança & IPs" },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setSubTab(t.id)}
              className={`h-9 shrink-0 rounded-lg border px-3.5 text-xs font-medium transition-colors ${
                subTab === t.id
                  ? "border-crimson bg-crimson text-ink"
                  : "border-subtle bg-surface text-ink-secondary hover:text-ink"
              }`}
            >
              {t.label}
            </button>
          ))}
          <a
            href="/api/admin/backup"
            className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg border border-subtle bg-surface px-3 text-xs font-medium text-ink-secondary transition-colors hover:border-emerald-brand/50 hover:text-emerald-brand"
            title="Baixar backup completo em JSON (leads, vendas, scripts e propostas)"
          >
            <Download className="h-3.5 w-3.5" />
            Backup JSON
          </a>
        </div>
      </div>

      {/* PIN recém-gerado */}
      {revealedPin && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-brand/40 bg-emerald-brand/10 px-4 py-3.5">
          <div className="flex items-center gap-3">
            <KeyRound className="h-5 w-5 shrink-0 text-emerald-brand" />
            <div>
              <p className="text-xs font-semibold text-ink">
                PIN gerado para {revealedPin.name}:{" "}
                <span className="ml-1 rounded bg-canvas px-2 py-0.5 font-mono text-base font-bold tracking-widest text-emerald-brand">
                  {revealedPin.pin}
                </span>
              </p>
              <p className="mt-0.5 text-[11px] text-ink-secondary">
                Anote ou copie agora: por segurança o PIN é armazenado com hash criptográfico no banco.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={async () => {
              const ok = await copyToClipboardSafe(revealedPin.pin);
              if (ok) {
                setCopiedPin(true);
                setTimeout(() => setCopiedPin(false), 1600);
              } else {
                onNotify("Não foi possível copiar o PIN.", "error");
              }
            }}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-emerald-brand px-3.5 text-xs font-semibold text-ink"
          >
            {copiedPin ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
            {copiedPin ? "Copiado" : "Copiar PIN"}
          </button>
        </div>
      )}

      {/* SUB-ABA 1: EQUIPE & PINS */}
      {subTab === "team" && (
        <div className="space-y-5">
          <form
            onSubmit={handleCreateUser}
            className="grid grid-cols-1 gap-4 rounded-2xl border border-subtle bg-surface p-4 sm:p-5 md:grid-cols-6"
          >
            <div className="md:col-span-2">
              <label className="mb-1.5 block text-xs font-medium text-ink-secondary">
                Nome completo *
              </label>
              <input
                required
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Ex: Rafael Oliveira"
                className="h-11 w-full rounded-lg border border-subtle bg-canvas px-3 text-base text-ink focus:border-crimson sm:h-10 sm:text-xs"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-ink-secondary">
                Marca / Visual *
              </label>
              <select
                value={canManageBothBrands ? newBrandAccess : activeBrand}
                disabled={!canManageBothBrands}
                onChange={(e) => setNewBrandAccess(e.target.value as BrandAccess)}
                className="h-11 w-full rounded-lg border border-subtle bg-canvas px-3 text-base text-ink focus:border-crimson disabled:opacity-65 sm:h-10 sm:text-xs"
              >
                {canManageBothBrands ? (
                  <>
                    <option value="WOW">WOW Systems</option>
                    <option value="VENDRA">Vendra</option>
                    <option value="BOTH">Ambas (WOW + Vendra)</option>
                  </>
                ) : (
                  <option value={activeBrand}>{activeBrandMeta.name}</option>
                )}
              </select>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-ink-secondary">
                Cargo *
              </label>
              <select
                value={newRole}
                onChange={(e) => setNewRole(e.target.value as "ADMIN" | "VENDEDOR")}
                className="h-11 w-full rounded-lg border border-subtle bg-canvas px-3 text-base text-ink focus:border-crimson sm:h-10 sm:text-xs"
              >
                <option value="VENDEDOR">Vendedor</option>
                <option value="ADMIN">Admin (Dono)</option>
              </select>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-ink-secondary">
                PIN 6 dígitos (vazio = auto)
              </label>
              <input
                maxLength={6}
                inputMode="numeric"
                value={newPin}
                onChange={(e) => setNewPin(e.target.value.replace(/\D/g, ""))}
                placeholder="Automático"
                className="h-11 w-full rounded-lg border border-subtle bg-canvas px-3 font-mono text-base text-ink focus:border-crimson sm:h-10 sm:text-xs"
              />
            </div>

            <div className="flex items-end gap-2">
              <div className="w-20">
                <label className="mb-1.5 block text-xs font-medium text-ink-secondary">
                  Meta/dia
                </label>
                <input
                  type="number"
                  min={1}
                  max={500}
                  value={newGoal}
                  onChange={(e) => setNewGoal(Number(e.target.value))}
                  className="h-11 w-full rounded-lg border border-subtle bg-canvas px-2 font-mono text-base text-ink sm:h-10 sm:text-xs"
                />
              </div>
              <button
                type="submit"
                disabled={creatingUser}
                className="inline-flex h-11 flex-1 items-center justify-center gap-1.5 rounded-lg bg-crimson px-3 text-xs font-semibold text-ink hover:bg-crimson-hover disabled:opacity-50 sm:h-10"
              >
                <UserPlus className="h-4 w-4" />
                Criar
              </button>
            </div>
          </form>

          {canManageBothBrands && (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    { id: "ALL", label: `Todos (${users.length})` },
                    {
                      id: "WOW",
                      label: `WOW (${users.filter((u) => (u.brandAccess || "WOW") === "WOW").length})`,
                    },
                    {
                      id: "VENDRA",
                      label: `Vendra (${users.filter((u) => u.brandAccess === "VENDRA").length})`,
                    },
                    {
                      id: "BOTH",
                      label: `Ambas (${users.filter((u) => u.brandAccess === "BOTH").length})`,
                    },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setTeamBrandFilter(item.id)}
                    className={`h-8 rounded-lg border px-3 text-xs font-medium transition-colors ${
                      teamBrandFilter === item.id
                        ? "border-crimson bg-crimson/15 text-ink"
                        : "border-subtle bg-surface text-ink-secondary hover:text-ink"
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
              <p className="text-[11px] text-ink-muted">
                Usuários configurados como <strong className="text-ink">Ambas</strong> podem alternar entre WOW e Vendra na barra lateral.
              </p>
            </div>
          )}

          <section className="overflow-hidden rounded-2xl border border-subtle bg-surface">
            {/* Mobile Cards */}
            <div className="divide-y divide-subtle md:hidden">
              {visibleUsers.map((u) => (
                <div key={u.id} className="space-y-3 p-4">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold text-ink">{u.name}</span>
                        {renderBrandBadge(u.brandAccess || "WOW")}
                      </div>
                      <div className="mt-1 text-xs text-ink-muted">
                        {u.role} • Meta {u.dailyGoal}/dia • Comissão {u.commissionPct ?? 15}% • Meta mês {formatBRL(u.monthlyRevenueGoal ?? 5000)}
                      </div>
                    </div>
                    <span
                      className={`rounded-md px-2 py-0.5 text-[11px] font-medium ${
                        u.active
                          ? "bg-emerald-brand/15 text-emerald-brand"
                          : "bg-danger-brand/15 text-danger-brand"
                      }`}
                    >
                      {u.active ? "Ativo" : "Inativo"}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => openEditUserModal(u)}
                      className="inline-flex h-9 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-subtle bg-canvas px-3 text-xs font-medium text-ink"
                    >
                      <SlidersHorizontal className="h-3.5 w-3.5 text-crimson" />
                      Editar / Marca
                    </button>
                    <button
                      type="button"
                      onClick={() => setDevicesTargetId(u.id)}
                      className="inline-flex h-9 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-subtle bg-canvas px-3 text-xs font-medium text-ink"
                    >
                      <Fingerprint className="h-3.5 w-3.5 text-emerald-brand" />
                      Aparelhos ({u.deviceCredentials?.length ?? u._count?.deviceCredentials ?? 0})
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setResetTarget(u);
                        setCustomResetPin("");
                      }}
                      className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-subtle bg-canvas px-3 text-xs font-medium text-ink"
                    >
                      <KeyRound className="h-3.5 w-3.5 text-crimson" />
                      Redefinir senha
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleToggleActive(u)}
                      className="inline-flex h-9 items-center justify-center whitespace-nowrap rounded-lg border border-subtle bg-canvas px-3 text-xs font-medium text-ink-secondary"
                    >
                      {u.active ? "Desativar" : "Reativar"}
                    </button>
                    {u.id !== currentUserId && (
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(u)}
                        aria-label={`Excluir ${u.name}`}
                        className="inline-flex h-9 items-center justify-center gap-1 whitespace-nowrap rounded-lg border border-danger-brand/40 bg-danger-brand/10 px-3 text-xs font-medium text-danger-brand"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Excluir
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>

            {/* Desktop Table */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-subtle text-ink-secondary">
                    <th className="px-5 py-3 font-medium">Colaborador</th>
                    <th className="px-4 py-3 font-medium">Marca / Visual</th>
                    <th className="px-4 py-3 font-medium">Cargo</th>
                    <th className="px-4 py-3 font-medium">PIN</th>
                    <th className="px-4 py-3 font-medium">Meta diária</th>
                    <th className="px-4 py-3 font-medium">Comissão / Meta mês</th>
                    <th className="px-4 py-3 font-medium">Leads / Vendas</th>
                    <th className="px-4 py-3 font-medium">Aparelhos</th>
                    <th className="px-4 py-3 font-medium">Status</th>
                    <th className="px-5 py-3 text-right font-medium">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-subtle">
                  {visibleUsers.map((u) => (
                    <tr key={u.id} className="hover:bg-hover">
                      <td className="px-5 py-3.5 font-semibold text-ink">{u.name}</td>
                      <td className="px-4 py-3.5">{renderBrandBadge(u.brandAccess || "WOW")}</td>
                      <td className="px-4 py-3.5">
                        <span
                          className={`rounded-md px-2 py-0.5 text-[11px] font-medium ${
                            u.role === "ADMIN"
                              ? "bg-crimson/15 text-crimson"
                              : "bg-elevated text-ink-secondary"
                          }`}
                        >
                          {u.role}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 font-mono text-ink-muted">••••••</td>
                      <td className="px-4 py-3.5 font-mono text-ink-secondary tabular-nums">
                        {u.dailyGoal}/dia
                      </td>
                      <td className="px-4 py-3.5 font-mono text-ink-secondary tabular-nums">
                        <span className="font-semibold text-emerald-brand">
                          {u.commissionPct ?? 15}%
                        </span>{" "}
                        · {formatBRL(u.monthlyRevenueGoal ?? 5000)}
                      </td>
                      <td className="px-4 py-3.5 text-ink-secondary">
                        <span className="font-mono tabular-nums">{u._count?.leads ?? 0}</span> leads /{" "}
                        <span className="font-mono tabular-nums">{u._count?.sales ?? 0}</span> vendas
                      </td>
                      <td className="px-4 py-3.5">
                        {(() => {
                          const devCount =
                            u.deviceCredentials?.length ?? u._count?.deviceCredentials ?? 0;
                          return (
                            <button
                              type="button"
                              onClick={() => setDevicesTargetId(u.id)}
                              className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[11px] font-medium transition-colors ${
                                devCount > 0
                                  ? "border-emerald-brand/35 bg-emerald-brand/12 text-emerald-brand hover:bg-emerald-brand/20"
                                  : "border-subtle bg-canvas text-ink-muted hover:text-ink"
                              }`}
                            >
                              <Fingerprint className="h-3 w-3" />
                              {devCount > 0
                                ? `${devCount} salvo${devCount === 1 ? "" : "s"}`
                                : "Nenhum"}
                            </button>
                          );
                        })()}
                      </td>
                      <td className="px-4 py-3.5">
                        <span
                          className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium ${
                            u.active
                              ? "bg-emerald-brand/15 text-emerald-brand"
                              : "bg-danger-brand/15 text-danger-brand"
                          }`}
                        >
                          {u.active ? (
                            <UserCheck className="h-3 w-3" />
                          ) : (
                            <UserX className="h-3 w-3" />
                          )}
                          {u.active ? "Ativo" : "Desativado"}
                        </span>
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openEditUserModal(u)}
                            className="inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-lg border border-subtle bg-canvas px-2.5 text-xs font-medium text-ink transition-colors hover:border-crimson/50"
                          >
                            <SlidersHorizontal className="h-3.5 w-3.5 shrink-0 text-crimson" />
                            Editar / Marca
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setResetTarget(u);
                              setCustomResetPin("");
                            }}
                            className="inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-lg border border-subtle bg-canvas px-2.5 text-xs font-medium text-ink transition-colors hover:border-crimson/50"
                          >
                            <KeyRound className="h-3.5 w-3.5 shrink-0 text-crimson" />
                            Redefinir senha
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleToggleActive(u)}
                            className="inline-flex h-8 items-center whitespace-nowrap rounded-lg border border-subtle bg-canvas px-2.5 text-xs font-medium text-ink-secondary transition-colors hover:border-strong hover:text-ink"
                          >
                            {u.active ? "Desativar" : "Reativar"}
                          </button>
                          {u.id !== currentUserId && (
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(u)}
                              aria-label={`Excluir ${u.name}`}
                              className="inline-flex h-8 items-center gap-1 whitespace-nowrap rounded-lg border border-danger-brand/35 bg-danger-brand/10 px-2.5 text-xs font-medium text-danger-brand transition-colors hover:bg-danger-brand/20"
                            >
                              <Trash2 className="h-3.5 w-3.5 shrink-0" />
                              Excluir
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {/* SUB-ABA 2: LEADS MANUAL + CSV */}
      {subTab === "leads" && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-subtle bg-surface px-4 py-2.5 text-xs">
            <span className="inline-flex items-center gap-2 text-ink-secondary">
              <Building2 className="h-4 w-4 text-crimson" />
              Base de leads ativa:{" "}
              <strong className="text-ink">{activeBrandMeta.name}</strong>
            </span>
            <span className="text-[11px] text-ink-muted">
              Cadastros, importações CSV, exportações e limpeza afetam apenas os leads da{" "}
              <strong className="text-ink">{activeBrandMeta.shortName}</strong>.
            </span>
          </div>

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          <form
            onSubmit={handleCreateLead}
            className="space-y-4 rounded-2xl border border-subtle bg-surface p-4 sm:p-5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-ink">Cadastrar lead manualmente</h2>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  disabled={expiring}
                  onClick={() => void handleExpireNow()}
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-subtle bg-canvas px-3 text-xs font-medium text-ink-secondary hover:text-ink"
                >
                  <Clock className="h-3.5 w-3.5 text-amber-brand" />
                  {expiring ? "Verificando…" : "Devolver expirados (24h)"}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClearLeadsOpen(true)}
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-danger-brand/40 bg-danger-brand/10 px-3 text-xs font-semibold text-danger-brand transition-colors hover:bg-danger-brand hover:text-white"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Limpar leads ({activeBrandMeta.shortName})
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs text-ink-secondary">Empresa *</label>
                <input
                  required
                  value={leadForm.companyName}
                  onChange={(e) => setLeadForm({ ...leadForm, companyName: e.target.value })}
                  className="h-10 w-full rounded-lg border border-subtle bg-canvas px-3 text-base text-ink sm:text-xs"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-ink-secondary">Nicho *</label>
                <input
                  required
                  value={leadForm.niche}
                  onChange={(e) => setLeadForm({ ...leadForm, niche: e.target.value })}
                  className="h-10 w-full rounded-lg border border-subtle bg-canvas px-3 text-base text-ink sm:text-xs"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-ink-secondary">WhatsApp *</label>
                <input
                  required
                  value={leadForm.phone}
                  onChange={(e) => setLeadForm({ ...leadForm, phone: e.target.value })}
                  placeholder="19999998888"
                  className="h-10 w-full rounded-lg border border-subtle bg-canvas px-3 font-mono text-base text-ink sm:text-xs"
                />
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div className="col-span-2">
                  <label className="mb-1 block text-xs text-ink-secondary">Cidade *</label>
                  <input
                    required
                    list="admin-brazil-cities"
                    value={leadForm.city}
                    onChange={(e) => setLeadForm({ ...leadForm, city: e.target.value })}
                    placeholder={`Escolha ou digite (${leadForm.state})`}
                    className="h-10 w-full rounded-lg border border-subtle bg-canvas px-3 text-base text-ink sm:text-xs"
                  />
                  <datalist id="admin-brazil-cities">
                    {adminStateCities.map((c) => (
                      <option key={c} value={c} />
                    ))}
                  </datalist>
                </div>
                <div>
                  <label className="mb-1 block text-xs text-ink-secondary">UF *</label>
                  <select
                    value={leadForm.state}
                    onChange={(e) => setLeadForm({ ...leadForm, state: e.target.value, city: "" })}
                    className="h-10 w-full rounded-lg border border-subtle bg-canvas px-2 text-base text-ink sm:text-xs"
                  >
                    {BR_STATES_META.map((st) => (
                      <option key={st.uf} value={st.uf}>
                        {st.uf} ({st.name})
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs text-ink-secondary">Endereço</label>
              <input
                value={leadForm.address}
                onChange={(e) => setLeadForm({ ...leadForm, address: e.target.value })}
                className="h-10 w-full rounded-lg border border-subtle bg-canvas px-3 text-base text-ink sm:text-xs"
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs text-ink-secondary">Site atual</label>
                <input
                  type="url"
                  placeholder="https://…"
                  value={leadForm.websiteUrl}
                  onChange={(e) => setLeadForm({ ...leadForm, websiteUrl: e.target.value })}
                  className="h-10 w-full rounded-lg border border-subtle bg-canvas px-3 text-base text-ink sm:text-xs"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-ink-secondary">Google Maps URL</label>
                <input
                  type="url"
                  placeholder="https://maps.google.com/…"
                  value={leadForm.googleMapsUrl}
                  onChange={(e) => setLeadForm({ ...leadForm, googleMapsUrl: e.target.value })}
                  className="h-10 w-full rounded-lg border border-subtle bg-canvas px-3 text-base text-ink sm:text-xs"
                />
              </div>
            </div>

            <div>
              <span className="mb-1.5 block text-xs text-ink-secondary">Dificuldades</span>
              <div className="flex flex-wrap gap-2">
                {STANDARD_DIFFICULTIES.map((diff) => {
                  const selected = leadForm.difficulties.includes(diff);
                  return (
                    <button
                      key={diff}
                      type="button"
                      onClick={() => toggleDifficulty(diff)}
                      className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                        selected
                          ? "border-amber-brand bg-amber-brand/15 text-amber-brand"
                          : "border-subtle bg-canvas text-ink-secondary hover:text-ink"
                      }`}
                    >
                      {diff}
                    </button>
                  );
                })}
              </div>
            </div>

            <button
              type="submit"
              disabled={creatingLead}
              className="inline-flex h-11 w-full items-center justify-center gap-1.5 rounded-lg bg-crimson px-4 text-xs font-semibold text-ink hover:bg-crimson-hover disabled:opacity-50 sm:h-10"
            >
              <Plus className="h-4 w-4" />
              {creatingLead ? "Cadastrando…" : "Adicionar lead na fila livre"}
            </button>
          </form>

          <div className="space-y-4 rounded-2xl border border-subtle bg-surface p-4 sm:p-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 text-sm font-semibold text-ink">
                <FileSpreadsheet className="h-4 w-4 text-emerald-brand" />
                Importação em lote via CSV
              </h2>
              <div className="flex items-center gap-2">
                <a
                  href="/api/leads/export"
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-subtle bg-canvas px-3 text-xs font-medium text-ink transition-colors hover:border-emerald-brand/50 hover:text-emerald-brand"
                >
                  <Download className="h-3.5 w-3.5" />
                  Exportar CSV
                </a>
                <button
                  type="button"
                  onClick={() => setCsvText(SAMPLE_CSV)}
                  className="text-xs font-medium text-crimson hover:underline"
                >
                  Exemplo
                </button>
              </div>
            </div>

            <p className="text-xs text-ink-secondary">
              Envie um arquivo <code className="font-mono text-ink">.csv</code> ou cole os dados com cabeçalho:{" "}
              <code className="font-mono text-ink">
                empresa,nicho,telefone,cidade,estado,endereco,dificuldades,websiteUrl,notes
              </code>
            </p>

            <label className="flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed border-strong bg-canvas px-4 py-3 text-xs font-medium text-ink-secondary hover:border-crimson/60 hover:text-ink">
              <Upload className="h-4 w-4" />
              Selecionar arquivo CSV
              <input
                type="file"
                accept=".csv,text/csv"
                onChange={handleCsvFileUpload}
                className="sr-only"
              />
            </label>

            <textarea
              rows={6}
              value={csvText}
              onChange={(e) => setCsvText(e.target.value)}
              placeholder="Cole o conteúdo CSV aqui…"
              className="w-full rounded-lg border border-subtle bg-canvas p-3 font-mono text-xs text-ink placeholder:text-ink-muted focus:border-crimson"
            />

            {csvSummary && (
              <div className="rounded-lg border border-emerald-brand/35 bg-emerald-brand/10 px-3 py-2 text-xs text-emerald-brand">
                {csvSummary}
              </div>
            )}

            <button
              type="button"
              disabled={importingCsv || !csvText.trim()}
              onClick={() => void handleImportCsv()}
              className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-emerald-brand px-4 text-xs font-semibold text-ink transition-opacity hover:opacity-90 disabled:opacity-45 sm:h-10"
            >
              <Upload className="h-4 w-4" />
              {importingCsv ? "Importando…" : "Importar leads CSV"}
            </button>
          </div>
          </div>
        </div>
      )}

      {/* SUB-ABA 3: CONFIGURAÇÃO DO GEMINI AI */}
      {subTab === "ai" && (
        <form
          onSubmit={handleSaveAiConfig}
          className="max-w-2xl space-y-4 rounded-2xl border border-subtle bg-surface p-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="flex items-center gap-2 text-sm font-semibold text-ink">
                <Sparkles className="h-4 w-4 text-crimson" />
                Integração Google Gemini AI
              </h2>
              <p className="mt-0.5 text-xs text-ink-secondary">
                Habilita busca regional de novos leads, copiloto comercial e geração de esboços usando seus modelos-base.
              </p>
            </div>
            <span
              className={`rounded-md px-2.5 py-1 text-xs font-medium ${
                aiStatus?.configured
                  ? "bg-emerald-brand/15 text-emerald-brand"
                  : "bg-amber-brand/15 text-amber-brand"
              }`}
            >
              {aiStatus?.configured ? "Conectado" : "Não configurado"}
            </span>
          </div>

          {aiStatus?.maskedKey && (
            <div className="flex items-center justify-between rounded-xl bg-canvas px-4 py-3 text-xs">
              <div>
                <span className="text-ink-muted">Chave ativa ({aiStatus.source === "db" ? "banco criptografado" : "variável .env"}): </span>
                <span className="font-mono text-ink">{aiStatus.maskedKey}</span>
              </div>
              {aiStatus.source === "db" && (
                confirmClearAiKeyOpen ? (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={savingAi}
                      onClick={() => void handleClearAiKey()}
                      className="h-7 rounded-md bg-danger-brand px-2.5 text-[11px] font-semibold text-white disabled:opacity-50"
                    >
                      Confirmar remoção
                    </button>
                    <button
                      type="button"
                      disabled={savingAi}
                      onClick={() => setConfirmClearAiKeyOpen(false)}
                      className="h-7 rounded-md border border-subtle px-2 text-[11px] text-ink-secondary"
                    >
                      Cancelar
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={savingAi}
                    onClick={() => setConfirmClearAiKeyOpen(true)}
                    className="inline-flex items-center gap-1 text-danger-brand hover:underline"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Remover
                  </button>
                )
              )}
            </div>
          )}

          <div>
            <label className="mb-1.5 block text-xs font-medium text-ink-secondary">
              Chave API do Google AI Studio (GEMINI_API_KEY)
            </label>
            <input
              type="password"
              value={geminiKeyInput}
              onChange={(e) => setGeminiKeyInput(e.target.value)}
              placeholder="Cole sua chave AIza… (salva criptografada com AES-256-GCM)"
              className="h-11 w-full rounded-lg border border-subtle bg-canvas px-3 font-mono text-base text-ink placeholder:text-ink-muted focus:border-crimson sm:h-10 sm:text-xs"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-ink-secondary">
              Modelo Gemini padrão
            </label>
            <select
              value={geminiModel}
              onChange={(e) => setGeminiModel(e.target.value)}
              className="h-11 w-full rounded-lg border border-subtle bg-canvas px-3 text-base text-ink focus:border-crimson sm:h-10 sm:text-xs"
            >
              <option value="auto">Automático Multi-Gemini (Detecta 3.5 Flash-Lite / Flash ativo)</option>
              <option value="gemini-3.5-flash-lite">gemini-3.5-flash-lite (Ultra-rápido)</option>
              <option value="gemini-3.5-flash">gemini-3.5-flash (Recomendado + Google Search)</option>
              <option value="gemini-3.5-pro">gemini-3.5-pro (Alta precisão)</option>
            </select>
          </div>

          <div className="border-t border-subtle pt-4">
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <label className="text-xs font-medium text-ink-secondary">
                Google Places API Key — Opcional (Empresas reais do Google Maps)
              </label>
              <span
                className={`rounded-md px-2 py-0.5 text-[11px] font-medium ${
                  aiStatus?.placesConfigured
                    ? "bg-emerald-brand/15 text-emerald-brand"
                    : "bg-elevated text-ink-muted"
                }`}
              >
                {aiStatus?.placesConfigured
                  ? `Ativa (${aiStatus.placesMaskedKey ?? "***"})`
                  : "Opcional"}
              </span>
            </div>
            <input
              type="password"
              value={placesKeyInput}
              onChange={(e) => setPlacesKeyInput(e.target.value)}
              placeholder="Cole sua chave Google Cloud Places API (New) — salva criptografada"
              className="h-11 w-full rounded-lg border border-subtle bg-canvas px-3 font-mono text-base text-ink placeholder:text-ink-muted focus:border-crimson sm:h-10 sm:text-xs"
            />
          </div>

          <button
            type="submit"
            disabled={savingAi}
            className="inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-crimson px-5 text-xs font-semibold text-ink hover:bg-crimson-hover disabled:opacity-50 sm:h-10"
          >
            <Sparkles className="h-4 w-4" />
            {savingAi ? "Salvando…" : "Salvar configurações"}
          </button>
        </form>
      )}

      {/* SUB-ABA 4: SEGURANÇA & IPS */}
      {subTab === "security" && (
        <div className="space-y-5">
          <section className="overflow-hidden rounded-2xl border border-subtle bg-surface">
            <div className="border-b border-subtle px-5 py-3.5">
              <h2 className="text-sm font-semibold text-ink">Controle de Rate Limit por IP</h2>
              <p className="text-xs text-ink-muted">
                Política ativa: 10 tentativas erradas em 1 minuto (1ª infração 1h, 2ª infração 4h, 3ª+ infração 24h).
              </p>
            </div>

            {/* Mobile */}
            <div className="divide-y divide-subtle md:hidden">
              {rateLimits.map((rl) => (
                <div key={rl.id} className="flex items-center justify-between gap-3 p-4">
                  <div>
                    <div className="font-mono text-xs font-semibold text-ink">{rl.ip}</div>
                    <div className="mt-0.5 text-xs text-ink-muted">
                      {rl.isBlocked ? `Bloqueado (${formatCountdown(rl.remainingSeconds)})` : "Liberado"} • Falhas: {rl.failedAttempts}/10 • Strikes: {rl.strikeCount}
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={busyIp === rl.ip}
                    onClick={() => void handleUnlockIp(rl.ip)}
                    className="inline-flex h-9 shrink-0 items-center gap-1 rounded-lg border border-subtle bg-canvas px-3 text-xs font-medium text-ink"
                  >
                    <Unlock className="h-3.5 w-3.5" />
                    Liberar
                  </button>
                </div>
              ))}
            </div>

            {/* Desktop */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-subtle text-ink-secondary">
                    <th className="px-5 py-3 font-medium">IP</th>
                    <th className="px-4 py-3 font-medium">Status</th>
                    <th className="px-4 py-3 font-medium">Falhas</th>
                    <th className="px-4 py-3 font-medium">Strikes</th>
                    <th className="px-4 py-3 font-medium">Tempo restante</th>
                    <th className="px-5 py-3 text-right font-medium">Ação</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-subtle">
                  {rateLimits.map((rl) => (
                    <tr key={rl.id} className="hover:bg-hover">
                      <td className="px-5 py-3.5 font-mono font-medium text-ink">{rl.ip}</td>
                      <td className="px-4 py-3.5">
                        {rl.isBlocked ? (
                          <span className="inline-flex items-center gap-1 rounded-md bg-danger-brand/15 px-2 py-0.5 text-[11px] font-medium text-danger-brand">
                            <ShieldAlert className="h-3 w-3" />
                            Bloqueado
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-md bg-emerald-brand/15 px-2 py-0.5 text-[11px] font-medium text-emerald-brand">
                            <ShieldCheck className="h-3 w-3" />
                            Liberado
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3.5 font-mono text-ink-secondary tabular-nums">
                        {rl.failedAttempts}/10
                      </td>
                      <td className="px-4 py-3.5 font-mono text-ink-secondary tabular-nums">
                        {rl.strikeCount}
                      </td>
                      <td className="px-4 py-3.5 font-mono text-ink-secondary tabular-nums">
                        {rl.isBlocked ? formatCountdown(rl.remainingSeconds) : "00:00:00"}
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <button
                          type="button"
                          disabled={busyIp === rl.ip}
                          onClick={() => void handleUnlockIp(rl.ip)}
                          className="inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-lg border border-subtle bg-canvas px-3 text-xs font-medium text-ink transition-colors hover:border-emerald-brand/50 hover:text-emerald-brand disabled:opacity-45"
                        >
                          <Unlock className="h-3.5 w-3.5" />
                          Desbloquear IP
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section className="overflow-hidden rounded-2xl border border-subtle bg-surface">
            <div className="border-b border-subtle px-5 py-3.5">
              <h2 className="text-sm font-semibold text-ink">
                Últimas tentativas de login ({recentAttempts.length})
              </h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[520px] border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-subtle text-ink-secondary">
                    <th className="px-5 py-2.5 font-medium">Data / Hora</th>
                    <th className="px-4 py-2.5 font-medium">IP</th>
                    <th className="px-4 py-2.5 font-medium">Resultado</th>
                    <th className="px-4 py-2.5 font-medium">Usuário</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-subtle">
                  {recentAttempts.map((att) => (
                    <tr key={att.id}>
                      <td className="px-5 py-2.5 font-mono text-ink-muted tabular-nums">
                        {new Date(att.createdAt).toLocaleString("pt-BR")}
                      </td>
                      <td className="px-4 py-2.5 font-mono text-ink-secondary">{att.ip}</td>
                      <td className="px-4 py-2.5">
                        <span
                          className={`rounded-md px-2 py-0.5 text-[11px] font-medium ${
                            att.success
                              ? "bg-emerald-brand/15 text-emerald-brand"
                              : "bg-danger-brand/15 text-danger-brand"
                          }`}
                        >
                          {att.success ? "Sucesso" : "PIN incorreto"}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 text-ink-secondary">
                        {att.user ? `${att.user.name} (${att.user.role})` : "Desconhecido"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}
      {/* MODAL DISPOSITIVOS SALVOS DO COLABORADOR — SOMENTE ADMIN */}
      {devicesTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="admin-user-devices-title"
          onClick={() => setDevicesTargetId(null)}
        >
          <div
            className="wow-panel w-full max-w-md space-y-4 rounded-2xl border border-subtle bg-surface p-5 sm:p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-crimson/15 text-crimson">
                  <Fingerprint className="h-5 w-5" />
                </span>
                <div>
                  <h2 id="admin-user-devices-title" className="text-base font-semibold text-ink">
                    Dispositivos salvos
                  </h2>
                  <p className="text-xs text-ink-secondary">
                    Colaborador: <strong className="text-ink">{devicesTarget.name}</strong>
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDevicesTargetId(null)}
                aria-label="Fechar modal"
                className="flex h-8 w-8 items-center justify-center rounded-lg text-ink-secondary hover:bg-hover hover:text-ink"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {!devicesTarget.deviceCredentials || devicesTarget.deviceCredentials.length === 0 ? (
              <div className="rounded-xl border border-subtle bg-canvas p-5 text-center text-xs text-ink-muted">
                Este colaborador ainda não ativou login salvo com biometria/senha em nenhum aparelho.
              </div>
            ) : (
              <>
                <div className="max-h-64 divide-y divide-subtle overflow-y-auto rounded-xl border border-subtle bg-canvas">
                  {devicesTarget.deviceCredentials.map((dev) => (
                    <div
                      key={dev.id}
                      className="flex items-center justify-between gap-3 px-3.5 py-3"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 text-xs font-semibold text-ink">
                          <Smartphone className="h-3.5 w-3.5 shrink-0 text-emerald-brand" />
                          <span className="truncate">{dev.deviceName}</span>
                        </div>
                        <p className="mt-0.5 text-[11px] text-ink-muted">
                          Salvo em {new Date(dev.createdAt).toLocaleDateString("pt-BR")}
                          {dev.lastUsedAt
                            ? ` · Último acesso: ${new Date(dev.lastUsedAt).toLocaleString(
                                "pt-BR",
                                {
                                  day: "2-digit",
                                  month: "2-digit",
                                  hour: "2-digit",
                                  minute: "2-digit",
                                }
                              )}`
                            : ""}
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={revokingDeviceId === dev.id || revokingAllDevices}
                        onClick={() =>
                          void handleRevokeUserDevice(devicesTarget.id, dev.id, dev.deviceName)
                        }
                        className="inline-flex h-8 shrink-0 items-center gap-1 rounded-lg border border-danger-brand/40 bg-danger-brand/10 px-2.5 text-xs font-medium text-danger-brand hover:bg-danger-brand/20 disabled:opacity-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Revogar
                      </button>
                    </div>
                  ))}
                </div>

                <p className="text-[11px] text-ink-muted">
                  Ao revogar um aparelho, o colaborador precisará informar o PIN de 6 dígitos novamente para entrar.
                </p>

                <div className="flex items-center justify-between gap-2 pt-1">
                  <button
                    type="button"
                    disabled={revokingAllDevices}
                    onClick={() => void handleRevokeAllUserDevices(devicesTarget)}
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-danger-brand/40 bg-danger-brand/10 px-3 text-xs font-semibold text-danger-brand hover:bg-danger-brand hover:text-white disabled:opacity-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    {revokingAllDevices ? "Revogando…" : "Revogar todos"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setDevicesTargetId(null)}
                    className="h-9 rounded-lg border border-subtle bg-canvas px-4 text-xs font-medium text-ink-secondary hover:text-ink"
                  >
                    Fechar
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* MODAL REDEFINIR SENHA (PIN) — SOMENTE ADMIN */}
      {resetTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="reset-pin-title"
        >
          <div className="w-full max-w-md rounded-2xl border border-subtle bg-surface p-5 sm:p-6">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 id="reset-pin-title" className="text-base font-semibold text-ink">
                  Redefinir senha (PIN)
                </h2>
                <p className="mt-0.5 text-xs text-ink-secondary">
                  Colaborador: <strong className="text-ink">{resetTarget.name}</strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setResetTarget(null)}
                aria-label="Fechar modal"
                className="flex h-8 w-8 items-center justify-center rounded-lg text-ink-secondary hover:bg-hover hover:text-ink"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-4">
              <div>
                <label
                  htmlFor="custom-reset-pin"
                  className="mb-1.5 block text-xs font-medium text-ink-secondary"
                >
                  Digite o novo PIN de 6 dígitos
                </label>
                <input
                  id="custom-reset-pin"
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  value={customResetPin}
                  onChange={(e) => setCustomResetPin(e.target.value.replace(/\D/g, ""))}
                  placeholder="Ex: 482910"
                  className="h-11 w-full rounded-lg border border-subtle bg-canvas px-3.5 font-mono text-base tracking-widest text-ink placeholder:tracking-normal placeholder:text-ink-muted focus:border-crimson"
                />
              </div>

              <p className="text-[11px] text-ink-muted">
                Ao redefinir o PIN, os dispositivos salvos deste colaborador são revogados automaticamente.
              </p>

              <div className="flex flex-col gap-2 sm:flex-row">
                <button
                  type="button"
                  disabled={resettingPin || customResetPin.length !== 6}
                  onClick={() => void handleConfirmResetPin(false)}
                  className="inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-lg bg-crimson px-4 text-xs font-semibold text-ink transition-colors hover:bg-crimson-hover disabled:opacity-45"
                >
                  <KeyRound className="h-3.5 w-3.5" />
                  {resettingPin ? "Salvando…" : "Salvar novo PIN"}
                </button>
                <button
                  type="button"
                  disabled={resettingPin}
                  onClick={() => void handleConfirmResetPin(true)}
                  className="inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-lg border border-subtle bg-canvas px-4 text-xs font-medium text-ink transition-colors hover:border-strong hover:bg-hover disabled:opacity-45"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Gerar automático
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL EXCLUIR USUÁRIO — SOMENTE ADMIN */}
      {deleteTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-user-title"
        >
          <div className="w-full max-w-md rounded-2xl border border-danger-brand/40 bg-surface p-5 sm:p-6">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 id="delete-user-title" className="text-base font-semibold text-ink">
                  Excluir usuário permanentemente
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-ink-secondary">
                  Tem certeza que deseja excluir{" "}
                  <strong className="text-ink">{deleteTarget.name}</strong> ({deleteTarget.role})?
                  Leads em aberto atribuídos a ele voltarão automaticamente para a fila livre.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                aria-label="Fechar modal"
                className="flex h-8 w-8 items-center justify-center rounded-lg text-ink-secondary hover:bg-hover hover:text-ink"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {(deleteTarget._count?.sales ?? 0) > 0 && (
              <div className="mt-3 rounded-lg border border-amber-brand/35 bg-amber-brand/10 px-3 py-2 text-xs text-amber-brand">
                Atenção: este usuário possui {deleteTarget._count?.sales} venda(s) registrada(s).
                Se quiser preservar o histórico de faturamento, use a opção{" "}
                <strong className="text-ink">Desativar</strong> em vez de excluir.
              </div>
            )}

            <div className="mt-4">
              <label
                htmlFor="confirm-delete-user-input"
                className="mb-1.5 block text-xs font-medium text-ink-secondary"
              >
                Para confirmar, digite <code className="font-mono font-bold text-danger-brand">EXCLUIR</code>:
              </label>
              <input
                id="confirm-delete-user-input"
                type="text"
                value={deleteUserConfirmText}
                onChange={(e) => setDeleteUserConfirmText(e.target.value)}
                placeholder="Digite EXCLUIR"
                className="h-10 w-full rounded-lg border border-subtle bg-canvas px-3 font-mono text-base text-ink focus:border-danger-brand sm:text-xs"
              />
            </div>

            <div className="mt-5 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setDeleteTarget(null);
                  setDeleteUserConfirmText("");
                }}
                className="h-10 rounded-lg border border-subtle bg-canvas px-4 text-xs font-medium text-ink-secondary hover:text-ink"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={deletingUser || deleteUserConfirmText.trim().toUpperCase() !== "EXCLUIR"}
                onClick={() => {
                  setDeleteUserConfirmText("");
                  void handleConfirmDeleteUser();
                }}
                className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-danger-brand px-4 text-xs font-semibold text-white transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-45"
              >
                <Trash2 className="h-3.5 w-3.5" />
                {deletingUser ? "Excluindo…" : "Confirmar exclusão"}
              </button>
            </div>
          </div>
        </div>
      )}
      {editGoalsTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
          onClick={() => !savingGoals && setEditGoalsTarget(null)}
        >
          <form
            onSubmit={handleSaveUserGoals}
            onClick={(e) => e.stopPropagation()}
            className="wow-panel w-full max-w-md space-y-4 rounded-2xl border border-subtle bg-surface p-5"
          >
            <div>
              <h3 className="font-display text-base font-bold text-ink">
                Editar colaborador — {editGoalsTarget.name}
              </h3>
              <p className="mt-0.5 text-xs text-ink-secondary">
                Altere o nome, marca (visual e base de leads), cargo, comissão e metas.
              </p>
            </div>

            <div>
              <label
                htmlFor="edit-user-name"
                className="mb-1 block text-xs font-medium text-ink-secondary"
              >
                Nome do colaborador *
              </label>
              <input
                id="edit-user-name"
                type="text"
                required
                minLength={2}
                maxLength={80}
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                placeholder="Ex: Marcos Silva"
                className="h-10 w-full rounded-lg border border-subtle bg-canvas px-3 text-base text-ink placeholder:text-ink-muted focus:border-crimson sm:text-xs"
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-ink-secondary">
                  Marca / Acesso
                </label>
                <select
                  value={editBrandAccess}
                  disabled={!canManageBothBrands}
                  onChange={(e) => setEditBrandAccess(e.target.value as BrandAccess)}
                  className="h-10 w-full rounded-lg border border-subtle bg-canvas px-3 text-base text-ink focus:border-crimson disabled:opacity-65 sm:text-xs"
                >
                  <option value="WOW">WOW Systems</option>
                  <option value="VENDRA">Vendra</option>
                  <option value="BOTH">Ambas (WOW + Vendra)</option>
                </select>
                <p className="mt-1 text-[11px] text-ink-muted">
                  {BRAND_ACCESS_META[editBrandAccess].description}
                </p>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-ink-secondary">
                  Cargo
                </label>
                <select
                  value={editRole}
                  disabled={editGoalsTarget.id === currentUserId}
                  onChange={(e) => setEditRole(e.target.value as UserRole)}
                  className="h-10 w-full rounded-lg border border-subtle bg-canvas px-3 text-base text-ink focus:border-crimson disabled:opacity-65 sm:text-xs"
                >
                  <option value="VENDEDOR">Vendedor</option>
                  <option value="ADMIN">Admin (Dono)</option>
                </select>
                <p className="mt-1 text-[11px] text-ink-muted">
                  {editGoalsTarget.id === currentUserId
                    ? "Seu próprio cargo não pode ser alterado aqui."
                    : "Admin pode gerenciar equipe, scripts e aprovar vendas."}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-xs text-ink-secondary">Comissão (%)</label>
                <input
                  type="number"
                  step="0.5"
                  min={0}
                  max={100}
                  value={editCommissionPct}
                  onChange={(e) => setEditCommissionPct(e.target.value)}
                  className="h-10 w-full rounded-lg border border-subtle bg-canvas px-3 font-mono text-base text-ink focus:border-crimson sm:text-xs"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-ink-secondary">Meta mês (R$)</label>
                <input
                  type="number"
                  step="100"
                  min={0}
                  max={1000000}
                  value={editMonthlyGoal}
                  onChange={(e) => setEditMonthlyGoal(e.target.value)}
                  className="h-10 w-full rounded-lg border border-subtle bg-canvas px-3 font-mono text-base text-ink focus:border-crimson sm:text-xs"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-ink-secondary">Meta/dia</label>
                <input
                  type="number"
                  min={1}
                  max={500}
                  value={editDailyGoal}
                  onChange={(e) => setEditDailyGoal(e.target.value)}
                  className="h-10 w-full rounded-lg border border-subtle bg-canvas px-3 font-mono text-base text-ink focus:border-crimson sm:text-xs"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={savingGoals}
                onClick={() => setEditGoalsTarget(null)}
                className="h-10 rounded-lg border border-subtle bg-canvas px-4 text-xs font-medium text-ink-secondary hover:text-ink"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={savingGoals}
                className="h-10 rounded-lg bg-crimson px-4 text-xs font-semibold text-on-accent hover:bg-crimson-hover disabled:opacity-50"
              >
                {savingGoals ? "Salvando…" : "Salvar alterações"}
              </button>
            </div>
          </form>
        </div>
      )}

      {confirmClearLeadsOpen && (() => {
        const expectedPhrase = `LIMPAR ${activeBrandMeta.shortName.toUpperCase()}`;
        const phraseMatches = clearLeadsConfirmText.trim().toUpperCase() === expectedPhrase;
        return (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
            role="dialog"
            aria-modal="true"
            aria-labelledby="clear-leads-title"
            onClick={() => {
              if (!clearingLeads) {
                setConfirmClearLeadsOpen(false);
                setClearLeadsConfirmText("");
              }
            }}
          >
            <div
              className="wow-panel w-full max-w-md space-y-4 rounded-2xl border border-danger-brand/40 bg-surface p-5"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-start gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-danger-brand/15 text-danger-brand">
                  <Trash2 className="h-5 w-5" />
                </span>
                <div>
                  <h3 id="clear-leads-title" className="font-display text-base font-bold text-ink">
                    Limpar todos os leads da {activeBrandMeta.name}?
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-ink-secondary">
                    Esta ação é <strong>irreversível</strong> e remove permanentemente{" "}
                    <strong className="text-ink">todos os leads da {activeBrandMeta.name}</strong>{" "}
                    (livres, em atendimento, contatados e histórico). Os leads da outra marca permanecem intactos.
                  </p>
                </div>
              </div>

              <div>
                <label
                  htmlFor="confirm-clear-leads-phrase"
                  className="mb-1.5 block text-xs font-medium text-ink-secondary"
                >
                  Digite <code className="font-mono font-bold text-danger-brand">{expectedPhrase}</code> para liberar a exclusão:
                </label>
                <input
                  id="confirm-clear-leads-phrase"
                  type="text"
                  value={clearLeadsConfirmText}
                  onChange={(e) => setClearLeadsConfirmText(e.target.value)}
                  placeholder={expectedPhrase}
                  className="h-10 w-full rounded-lg border border-subtle bg-canvas px-3 font-mono text-base text-ink focus:border-danger-brand sm:text-xs"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  disabled={clearingLeads}
                  onClick={() => {
                    setConfirmClearLeadsOpen(false);
                    setClearLeadsConfirmText("");
                  }}
                  className="h-10 rounded-lg border border-subtle bg-canvas px-4 text-xs font-medium text-ink-secondary hover:text-ink disabled:opacity-50"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  disabled={clearingLeads || !phraseMatches}
                  onClick={() => {
                    setClearLeadsConfirmText("");
                    void handleClearAllLeads();
                  }}
                  className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-danger-brand px-4 text-xs font-semibold text-white hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-45"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  {clearingLeads ? "Limpando…" : "Sim, limpar tudo"}
                </button>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}
