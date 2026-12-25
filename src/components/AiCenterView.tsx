"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Check,
  ChevronDown,
  Clock,
  Copy,
  Download,
  ExternalLink,
  MessageCircle,
  Search,
  Settings,
  Sparkles,
  Wand2,
  X,
} from "lucide-react";
import {
  BR_STATES_META,
  buildWhatsAppUrl,
  classifyBrazilianPhone,
  formatPhoneBR,
  normalizeText,
} from "@/lib/constants";
import { copyToClipboardSafe, toSafeHref } from "@/lib/client-utils";
import { assessLeadQuality } from "@/lib/lead-quality";
import type {
  AiConfigStatus,
  CurrentUser,
  DiscoveredLeadCandidate,
  LeadItem,
} from "@/types/crm";

type AiCenterViewProps = {
  user: CurrentUser;
  aiStatus: AiConfigStatus | null;
  leads: LeadItem[];
  initialState?: string;
  initialCities?: string[];
  onRefreshLeads: () => Promise<void>;
  onGoToAdminAi: () => void;
  onNotify: (msg: string, tone?: "success" | "error") => void;
};

const QUICK_NICHES = [
  "Restaurante",
  "Clínica Odontológica",
  "Barbearia",
  "Oficina Mecânica",
  "Pet Shop",
  "Clínica de Estética",
];

const COPILOT_MODES = [
  {
    id: "whatsapp",
    label: "Abordagem WhatsApp",
    placeholder: "Ex: Escreva uma primeira mensagem direta oferecendo um esboço gratuito…",
  },
  {
    id: "objection",
    label: "Quebra de objeção",
    placeholder: "Ex: O cliente disse que já usa Instagram e acha site caro. Como responder?",
  },
  {
    id: "proposal",
    label: "Proposta comercial",
    placeholder: "Ex: Monte uma proposta de Landing Page por R$ 890 com entrega em 5 dias…",
  },
  {
    id: "audit",
    label: "Diagnóstico digital",
    placeholder: "Ex: Liste os 3 pontos mais fortes para convencer esta empresa a fechar hoje…",
  },
  {
    id: "custom",
    label: "Pedido livre",
    placeholder: "Peça qualquer coisa: roteiro de ligação, sequência de follow-up, copy de anúncio…",
  },
] as const;

export function AiCenterView({
  user,
  aiStatus,
  leads,
  initialState,
  initialCities,
  onRefreshLeads,
  onGoToAdminAi,
  onNotify,
}: AiCenterViewProps) {
  const [tab, setTab] = useState<"prospect" | "copilot">("prospect");

  // Buscador de leads (Brasil inteiro: 27 UFs + múltipla seleção de cidades IBGE)
  const [stateUf, setStateUf] = useState(initialState || "SP");
  const [selectedCities, setSelectedCities] = useState<string[]>(
    initialCities && initialCities.length > 0 ? initialCities.slice(0, 12) : ["São Paulo"]
  );
  const [cityPickerOpen, setCityPickerOpen] = useState(false);
  const [cityFilterText, setCityFilterText] = useState("");
  const [stateCities, setStateCities] = useState<string[]>([]);
  const [loadingCities, setLoadingCities] = useState(false);
  const cityPickerRef = useRef<HTMLDivElement | null>(null);
  const stateCitiesCacheRef = useRef<Map<string, string[]>>(new Map());
  const [niche, setNiche] = useState("Restaurante");
  const [count, setCount] = useState(20);
  const [criteria, setCriteria] = useState("");
  const [prospectSource, setProspectSource] = useState<
    "combined" | "gemini" | "osm" | "places"
  >("combined");
  const [onlyWithoutSite, setOnlyWithoutSite] = useState(false);
  const [onlyWhatsApp, setOnlyWhatsApp] = useState(false);
  const [searching, setSearching] = useState(false);
  const [batchProgress, setBatchProgress] = useState<{
    collected: number;
    target: number;
    currentBatch: number;
    totalBatches: number;
    cooldownSeconds: number;
    estimatedTotalSeconds: number;
    phaseLabel: string;
  } | null>(null);
  const cancelSearchRef = useRef(false);
  const [candidates, setCandidates] = useState<DiscoveredLeadCandidate[]>([]);
  const [selectedIndices, setSelectedIndices] = useState<number[]>([]);
  const [candidateFilter, setCandidateFilter] = useState<
    "all" | "verified" | "ready" | "needs_review"
  >("all");
  const [importing, setImporting] = useState(false);

  useEffect(() => {
    if (initialState) setStateUf(initialState);
    if (initialCities && initialCities.length > 0) {
      setSelectedCities(initialCities.slice(0, 12));
    }
  }, [initialState, initialCities]);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (cityPickerRef.current && !cityPickerRef.current.contains(e.target as Node)) {
        setCityPickerOpen(false);
      }
    };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, []);

  useEffect(() => {
    let cancelled = false;
    const cached = stateCitiesCacheRef.current.get(stateUf);
    if (cached) {
      setStateCities(cached);
      setLoadingCities(false);
      return;
    }
    setLoadingCities(true);
    fetch(`/api/locations/cities?state=${encodeURIComponent(stateUf)}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { items?: Array<{ city: string }> } | null) => {
        if (cancelled || !data?.items) return;
        const list = data.items.map((i) => i.city);
        stateCitiesCacheRef.current.set(stateUf, list);
        setStateCities(list);
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoadingCities(false);
      });
    return () => {
      cancelled = true;
    };
  }, [stateUf]);

  const filteredStateCities = useMemo(() => {
    const q = normalizeText(cityFilterText);
    const list = q
      ? stateCities.filter((c) => normalizeText(c).includes(q))
      : stateCities;
    return [...list].sort((a, b) => {
      const aSel = selectedCities.includes(a) ? 1 : 0;
      const bSel = selectedCities.includes(b) ? 1 : 0;
      if (aSel !== bSel) return bSel - aSel;
      return a.localeCompare(b, "pt-BR");
    });
  }, [cityFilterText, selectedCities, stateCities]);

  const toggleAiCity = (cityName: string) => {
    setSelectedCities((prev) => {
      if (prev.includes(cityName)) {
        return prev.filter((c) => c !== cityName);
      }
      if (prev.length >= 12) {
        onNotify("Limite de 12 cidades por busca atingido.", "error");
        return prev;
      }
      return [...prev, cityName];
    });
  };

  // Copiloto IA
  const [copilotMode, setCopilotMode] = useState<
    "whatsapp" | "objection" | "proposal" | "audit" | "custom"
  >("whatsapp");
  const [selectedLeadId, setSelectedLeadId] = useState("");
  const [prompt, setPrompt] = useState("");
  const [generating, setGenerating] = useState(false);
  const [output, setOutput] = useState<string | null>(null);
  const [copiedOutput, setCopiedOutput] = useState(false);

  const selectedLead = leads.find((l) => l.id === selectedLeadId) ?? null;
  const activeModeMeta =
    COPILOT_MODES.find((m) => m.id === copilotMode) ?? COPILOT_MODES[0];

  const waitCooldown = async (
    seconds: number,
    meta: {
      collected: number;
      target: number;
      currentBatch: number;
      totalBatches: number;
      estimatedTotalSeconds: number;
      phaseLabel: string;
    }
  ): Promise<boolean> => {
    for (let s = Math.max(1, Math.ceil(seconds)); s > 0; s--) {
      if (cancelSearchRef.current) return false;
      setBatchProgress({
        ...meta,
        cooldownSeconds: s,
        estimatedTotalSeconds: Math.max(s, meta.estimatedTotalSeconds - (Math.ceil(seconds) - s)),
      });
      await new Promise((resolve) => setTimeout(resolve, 1000));
    }
    return !cancelSearchRef.current;
  };

  const handleSearchLeads = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedCities.length === 0) {
      onNotify("Selecione pelo menos uma cidade para buscar leads.", "error");
      setCityPickerOpen(true);
      return;
    }
    setCityPickerOpen(false);
    setSearching(true);
    cancelSearchRef.current = false;
    setCandidates([]);
    setSelectedIndices([]);

    const batchSize = 20;
    const totalBatches = Math.max(1, Math.ceil(count / batchSize));
    const pacingSecondsPerBatch = prospectSource === "osm" ? 3 : 5;
    const avgBatchDuration = prospectSource === "osm" ? 5 : 9;

    const collected: DiscoveredLeadCandidate[] = [];
    const seenKeys = new Set<string>();
    let totalOsm = 0;
    let totalGemini = 0;
    let emptyRounds = 0;

    const endpoint =
      prospectSource === "combined"
        ? "/api/ai/prospect/combined"
        : prospectSource === "osm"
          ? "/api/ai/prospect/osm"
          : prospectSource === "places"
            ? "/api/ai/prospect/places"
            : "/api/ai/prospect";

    try {
      let batchIndex = 0;
      while (collected.length < count && batchIndex < totalBatches + 2) {
        if (cancelSearchRef.current) break;

        const remaining = count - collected.length;
        const thisBatchCount = Math.min(batchSize, remaining);
        const batchesLeft = Math.max(1, Math.ceil(remaining / batchSize));
        const estimatedRemaining =
          batchesLeft * avgBatchDuration + Math.max(0, batchesLeft - 1) * pacingSecondsPerBatch;

        setBatchProgress({
          collected: collected.length,
          target: count,
          currentBatch: Math.min(batchIndex + 1, totalBatches),
          totalBatches,
          cooldownSeconds: 0,
          estimatedTotalSeconds: estimatedRemaining,
          phaseLabel:
            totalBatches > 1
              ? `Buscando lote ${Math.min(batchIndex + 1, totalBatches)} de ${totalBatches}…`
              : "Buscando empresas na região…",
        });

        const excludeNames = collected.map((c) => c.companyName).slice(-140);
        const payload =
          prospectSource === "combined"
            ? {
                state: stateUf,
                cities: selectedCities,
                niche,
                count: thisBatchCount,
                criteria: criteria.trim() || undefined,
                onlyWithoutSite,
                onlyWhatsApp,
                excludeNames,
              }
            : prospectSource === "osm"
              ? {
                  state: stateUf,
                  cities: selectedCities.slice(0, 6),
                  niche,
                  count: thisBatchCount,
                  onlyWithoutSite,
                  onlyWhatsApp,
                  excludeNames,
                }
              : prospectSource === "places"
                ? {
                    state: stateUf,
                    cities: selectedCities.slice(0, 6),
                    niche,
                    count: thisBatchCount,
                    onlyWithoutSite,
                    onlyWhatsApp,
                  }
                : {
                    state: stateUf,
                    cities: selectedCities,
                    niche,
                    count: thisBatchCount,
                    criteria: criteria.trim() || undefined,
                    onlyWhatsApp,
                    excludeNames,
                  };

        const res = await fetch(endpoint, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        const data = (await res.json()) as {
          candidates?: DiscoveredLeadCandidate[];
          stats?: { osmCount: number; geminiCount: number; total: number };
          retryAfterSeconds?: number;
          error?: string;
        };

        // Em vez de exibir erro 429, entra em cooldown visual automático e retoma sozinho
        if (res.status === 429) {
          const waitSecs = Math.min(45, Math.max(4, Number(data.retryAfterSeconds) || 10));
          const okToContinue = await waitCooldown(waitSecs, {
            collected: collected.length,
            target: count,
            currentBatch: Math.min(batchIndex + 1, totalBatches),
            totalBatches,
            estimatedTotalSeconds: estimatedRemaining + waitSecs,
            phaseLabel: "Cooldown automático para evitar limite — retomando busca sozinho…",
          });
          if (!okToContinue) break;
          continue;
        }

        if (!res.ok || !data.candidates) {
          if (collected.length > 0) {
            break;
          }
          onNotify(data.error || "Não foi possível concluir a busca de leads.", "error");
          return;
        }

        let addedInBatch = 0;
        for (const item of data.candidates) {
          const key = `${item.companyName.toLowerCase()}|${item.city.toLowerCase()}`;
          if (seenKeys.has(key)) continue;
          seenKeys.add(key);
          collected.push(item);
          addedInBatch++;
          if (collected.length >= count) break;
        }

        if (data.stats) {
          totalOsm += data.stats.osmCount;
          totalGemini += data.stats.geminiCount;
        }

        // Mantém celulares/WhatsApp sempre ordenados no topo da lista ao vivo
        collected.sort((a, b) => {
          const rank = (p: string) => {
            const t = classifyBrazilianPhone(p).type;
            return t === "MOBILE" ? 2 : t === "LANDLINE" ? 1 : 0;
          };
          return rank(b.phone) - rank(a.phone);
        });

        // Atualiza lista ao vivo conforme cada lote chega — pré-seleciona apenas leads que não exigem revisão crítica
        setCandidates([...collected]);
        setSelectedIndices(
          collected
            .map((item, idx) => ({ idx, quality: assessLeadQuality(item) }))
            .filter((entry) => entry.quality.tier !== "INCOMPLETO")
            .map((entry) => entry.idx)
        );

        if (addedInBatch === 0) {
          emptyRounds++;
          if (emptyRounds >= 2) break;
        } else {
          emptyRounds = 0;
        }

        batchIndex++;

        // Cooldown gentil entre lotes para nunca bater 429
        if (collected.length < count && batchIndex < totalBatches + 2 && !cancelSearchRef.current) {
          const nextBatchesLeft = Math.max(1, Math.ceil((count - collected.length) / batchSize));
          const ok = await waitCooldown(pacingSecondsPerBatch, {
            collected: collected.length,
            target: count,
            currentBatch: Math.min(batchIndex, totalBatches),
            totalBatches,
            estimatedTotalSeconds:
              nextBatchesLeft * avgBatchDuration + nextBatchesLeft * pacingSecondsPerBatch,
            phaseLabel: `Lote concluído (${collected.length}/${count}). Pausa segura antes do próximo lote…`,
          });
          if (!ok) break;
        }
      }

      if (collected.length > 0) {
        if (prospectSource === "combined" && (totalOsm > 0 || totalGemini > 0)) {
          onNotify(
            `${collected.length} empresas encontradas (${totalOsm} Mapa Real + ${totalGemini} Gemini IA).`
          );
        } else {
          onNotify(`${collected.length} empresas encontradas e prontas para importar.`);
        }
      }
    } catch {
      if (collected.length > 0) {
        onNotify(`${collected.length} empresas coletadas antes da pausa de conexão.`);
      } else {
        onNotify("Erro de conexão ao buscar novos leads.", "error");
      }
    } finally {
      setSearching(false);
      setBatchProgress(null);
    }
  };

  const toggleCandidate = (idx: number) => {
    setSelectedIndices((prev) =>
      prev.includes(idx) ? prev.filter((i) => i !== idx) : [...prev, idx]
    );
  };

  const handleImportSelected = async () => {
    const chosen = selectedIndices
      .map((idx) => candidates[idx])
      .filter(Boolean);
    if (chosen.length === 0) return;

    setImporting(true);
    try {
      const res = await fetch("/api/ai/prospect/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ leads: chosen }),
      });
      const data = (await res.json()) as {
        imported?: number;
        skippedDuplicates?: number;
        error?: string;
      };
      if (!res.ok) {
        onNotify(data.error || "Falha ao importar leads.", "error");
        return;
      }
      const importedCount = data.imported ?? chosen.length;
      const dupCount = data.skippedDuplicates ?? 0;
      onNotify(
        dupCount > 0
          ? `${importedCount} leads importados (${dupCount} duplicado${dupCount > 1 ? "s" : ""} ignorado${dupCount > 1 ? "s" : ""}).`
          : `${importedCount} leads adicionados à fila livre.`
      );
      setCandidates([]);
      setSelectedIndices([]);
      await onRefreshLeads();
    } catch {
      onNotify("Erro de conexão ao importar leads.", "error");
    } finally {
      setImporting(false);
    }
  };

  const handleRunCopilot = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!prompt.trim()) return;
    setGenerating(true);
    setOutput(null);
    try {
      const res = await fetch("/api/ai/assistant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: copilotMode,
          prompt: prompt.trim(),
          leadId: selectedLeadId || null,
        }),
      });
      const data = (await res.json()) as { content?: string; error?: string };
      if (!res.ok || !data.content) {
        onNotify(data.error || "Falha ao gerar conteúdo com o Gemini.", "error");
        return;
      }
      setOutput(data.content);
    } catch {
      onNotify("Erro de conexão ao consultar o copiloto IA.", "error");
    } finally {
      setGenerating(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Cabeçalho e Status do Gemini */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-ink sm:text-3xl">
            Central IA (Gemini)
          </h1>
          <p className="mt-1 text-sm text-ink-secondary">
            Busque até 25 leads por estado e múltiplas cidades ou gere abordagens e propostas sob demanda.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <span
            className={`inline-flex h-8 items-center gap-1.5 rounded-lg border px-3 text-xs font-medium ${
              aiStatus?.configured
                ? "border-emerald-brand/35 bg-emerald-brand/10 text-emerald-brand"
                : "border-amber-brand/35 bg-amber-brand/10 text-amber-brand"
            }`}
          >
            <Sparkles className="h-3.5 w-3.5" />
            {aiStatus?.configured ? `Gemini ativo (${aiStatus.model})` : "Chave Gemini pendente"}
          </span>

          {user.role === "ADMIN" && !aiStatus?.configured && (
            <button
              type="button"
              onClick={onGoToAdminAi}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-crimson px-3 text-xs font-semibold text-ink hover:bg-crimson-hover"
            >
              <Settings className="h-3.5 w-3.5" />
              Configurar chave
            </button>
          )}
        </div>
      </div>

      {/* Aviso se API key ainda não foi salva */}
      {aiStatus && !aiStatus.configured && (
        <div className="flex flex-col gap-2 rounded-xl border border-amber-brand/35 bg-amber-brand/10 p-4 text-xs text-amber-brand sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>
              Para ativar a busca em tempo real e a geração de conteúdo, informe sua{" "}
              <strong className="text-ink">GEMINI_API_KEY</strong> em{" "}
              <strong className="text-ink">Configurações / Equipe &gt; Inteligência Artificial</strong>{" "}
              ou no arquivo <code className="font-mono text-ink">.env</code>.
            </span>
          </div>
          {user.role === "ADMIN" && (
            <button
              type="button"
              onClick={onGoToAdminAi}
              className="h-9 shrink-0 rounded-lg border border-amber-brand/40 bg-canvas px-3 text-xs font-semibold text-ink"
            >
              Inserir chave agora
            </button>
          )}
        </div>
      )}

      {/* Alternador de modo */}
      <div className="flex gap-1.5 border-b border-subtle pb-3">
        <button
          type="button"
          onClick={() => setTab("prospect")}
          className={`inline-flex h-10 items-center gap-2 rounded-lg border px-4 text-xs font-semibold transition-colors ${
            tab === "prospect"
              ? "border-crimson bg-crimson text-ink"
              : "border-subtle bg-surface text-ink-secondary hover:text-ink"
          }`}
        >
          <Search className="h-3.5 w-3.5" />
          Buscar mais leads
        </button>
        <button
          type="button"
          onClick={() => setTab("copilot")}
          className={`inline-flex h-10 items-center gap-2 whitespace-nowrap rounded-lg border px-4 text-xs font-semibold transition-colors ${
            tab === "copilot"
              ? "border-crimson bg-crimson text-ink"
              : "border-subtle bg-surface text-ink-secondary hover:text-ink"
          }`}
        >
          <Wand2 className="h-3.5 w-3.5 shrink-0" />
          Gerar textos e propostas
        </button>
      </div>

      {/* MODO 1: BUSCADOR DE LEADS COM GEMINI OU GOOGLE PLACES REAL */}
      {tab === "prospect" && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-subtle bg-surface px-4 py-2.5">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs font-medium text-ink-secondary">Fonte da busca:</span>
              <div className="flex flex-wrap items-center gap-1 rounded-lg border border-subtle bg-canvas p-0.5">
                <button
                  type="button"
                  onClick={() => setProspectSource("combined")}
                  className={`h-7 rounded-md px-2.5 text-[11px] font-semibold transition-colors ${
                    prospectSource === "combined"
                      ? "bg-crimson text-on-accent"
                      : "text-ink-secondary hover:text-ink"
                  }`}
                >
                  IA + Mapa Real
                </button>
                <button
                  type="button"
                  onClick={() => setProspectSource("gemini")}
                  className={`h-7 rounded-md px-2.5 text-[11px] font-semibold transition-colors ${
                    prospectSource === "gemini"
                      ? "bg-crimson text-on-accent"
                      : "text-ink-secondary hover:text-ink"
                  }`}
                >
                  Gemini IA
                </button>
                <button
                  type="button"
                  onClick={() => setProspectSource("osm")}
                  className={`h-7 rounded-md px-2.5 text-[11px] font-semibold transition-colors ${
                    prospectSource === "osm"
                      ? "bg-emerald-brand text-on-accent"
                      : "text-ink-secondary hover:text-ink"
                  }`}
                >
                  Mapa Real
                </button>
                <button
                  type="button"
                  onClick={() => setProspectSource("places")}
                  className={`h-7 rounded-md px-2.5 text-[11px] font-semibold transition-colors ${
                    prospectSource === "places"
                      ? "bg-amber-brand text-on-accent"
                      : "text-ink-secondary hover:text-ink"
                  }`}
                >
                  Google Places
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-medium text-emerald-brand">
                <input
                  type="checkbox"
                  checked={onlyWhatsApp}
                  onChange={(e) => setOnlyWhatsApp(e.target.checked)}
                  className="h-3.5 w-3.5 accent-emerald-brand"
                />
                Somente WhatsApp (celular)
              </label>
              {prospectSource !== "gemini" && (
                <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs text-ink-secondary">
                  <input
                    type="checkbox"
                    checked={onlyWithoutSite}
                    onChange={(e) => setOnlyWithoutSite(e.target.checked)}
                    className="h-3.5 w-3.5 accent-emerald-brand"
                  />
                  Somente empresas sem site
                </label>
              )}
              {prospectSource === "places" && !aiStatus?.placesConfigured && user.role === "ADMIN" && (
                <button
                  type="button"
                  onClick={onGoToAdminAi}
                  className="text-xs font-semibold text-crimson hover:underline"
                >
                  Configurar chave Places
                </button>
              )}
            </div>
            <div className="w-full border-t border-subtle pt-2 text-[11px] text-ink-muted">
              {prospectSource === "osm" ? (
                <span>
                  <strong className="text-emerald-brand">Mapa Real (OpenStreetMap):</strong> dados públicos reais de estabelecimentos. Alguns cadastros podem não ter telefone — revise os selos antes de importar.
                </span>
              ) : prospectSource === "places" ? (
                <span>
                  <strong className="text-emerald-brand">Google Places API:</strong> dados verificados diretamente do Google Maps (avaliações, site e telefone oficial).
                </span>
              ) : prospectSource === "gemini" ? (
                <span>
                  <strong className="text-amber-brand">Gemini IA:</strong> pesquisa assistida por IA. Se a busca web não estiver ativa, os resultados serão marcados como <strong>IA sem busca web</strong> e exigem conferência no Maps antes de abordar.
                </span>
              ) : (
                <span>
                  <strong className="text-ink">IA + Mapa Real:</strong> combina OpenStreetMap (verificado) com Gemini IA. Cada empresa recebe um selo individual de <strong>origem</strong> e <strong>qualidade</strong> para revisão antes da importação.
                </span>
              )}
            </div>
          </div>

          <form
            onSubmit={handleSearchLeads}
            className="wow-panel space-y-4 rounded-2xl border border-subtle bg-surface p-5 sm:p-6"
          >
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-ink-secondary">
                  Estado (Brasil inteiro)
                </label>
                <select
                  value={stateUf}
                  onChange={(e) => {
                    setStateUf(e.target.value);
                    setSelectedCities([]);
                    setCityFilterText("");
                    setCityPickerOpen(true);
                  }}
                  className="h-11 w-full rounded-lg border border-subtle bg-canvas px-3 text-base text-ink focus:border-crimson sm:h-10 sm:text-xs"
                >
                  {BR_STATES_META.map((st) => (
                    <option key={st.uf} value={st.uf}>
                      {st.uf} ({st.name})
                    </option>
                  ))}
                </select>
              </div>

              <div className="relative" ref={cityPickerRef}>
                <label className="mb-1.5 flex items-center justify-between text-xs font-medium text-ink-secondary">
                  <span>Cidades * (selecione 1 ou mais)</span>
                  <span className="font-mono text-[10px] text-ink-muted">
                    {loadingCities
                      ? "IBGE…"
                      : stateCities.length > 0
                        ? `${stateCities.length} em ${stateUf}`
                        : stateUf}
                  </span>
                </label>
                <button
                  type="button"
                  onClick={() => setCityPickerOpen((o) => !o)}
                  className="flex h-11 w-full items-center justify-between gap-2 rounded-lg border border-subtle bg-canvas px-3 text-left text-base text-ink transition-colors hover:border-strong focus:border-crimson sm:h-10 sm:text-xs"
                >
                  <span className="truncate">
                    {selectedCities.length === 0
                      ? `Escolher cidades de ${stateUf}…`
                      : selectedCities.length === 1
                        ? selectedCities[0]
                        : `${selectedCities.length} cidades selecionadas`}
                  </span>
                  <ChevronDown className="h-4 w-4 shrink-0 text-ink-muted" />
                </button>

                {cityPickerOpen && (
                  <div className="absolute left-0 right-0 top-full z-30 mt-1.5 rounded-xl border border-subtle bg-surface p-2.5 sm:w-80">
                    <div className="mb-2 flex items-center justify-between px-1 text-[11px] text-ink-muted">
                      <span>Marque quantas cidades quiser</span>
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

                    <div className="relative mb-2">
                      <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-muted" />
                      <input
                        type="text"
                        value={cityFilterText}
                        onChange={(e) => setCityFilterText(e.target.value)}
                        placeholder={`Filtrar opcional em ${stateUf}…`}
                        className="h-8 w-full rounded-lg border border-subtle bg-canvas pl-8 pr-7 text-xs text-ink placeholder:text-ink-muted focus:border-crimson"
                      />
                      {cityFilterText && (
                        <button
                          type="button"
                          onClick={() => setCityFilterText("")}
                          aria-label="Limpar filtro"
                          className="absolute right-2 top-1/2 -translate-y-1/2 text-ink-muted hover:text-ink"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      )}
                    </div>

                    <div className="max-h-56 space-y-0.5 overflow-y-auto pr-0.5">
                      {loadingCities && stateCities.length === 0 ? (
                        <div className="px-2 py-4 text-center text-xs text-ink-muted">
                          Carregando cidades de {stateUf}…
                        </div>
                      ) : filteredStateCities.length === 0 ? (
                        <div className="px-2 py-4 text-center text-xs text-ink-muted">
                          Nenhuma cidade encontrada.
                        </div>
                      ) : (
                        filteredStateCities.slice(0, 120).map((cityName) => {
                          const checked = selectedCities.includes(cityName);
                          return (
                            <button
                              key={cityName}
                              type="button"
                              onClick={() => toggleAiCity(cityName)}
                              className={`flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-xs transition-colors ${
                                checked
                                  ? "bg-crimson/15 text-ink"
                                  : "text-ink-secondary hover:bg-hover hover:text-ink"
                              }`}
                            >
                              <span className="truncate">{cityName}</span>
                              {checked && <Check className="h-3.5 w-3.5 shrink-0 text-crimson" />}
                            </button>
                          );
                        })
                      )}
                    </div>

                    {filteredStateCities.length > 120 && (
                      <p className="mt-1.5 border-t border-subtle pt-1.5 text-center text-[10px] text-ink-muted">
                        Mostrando 120 de {filteredStateCities.length}. Use o filtro acima para refinar.
                      </p>
                    )}
                  </div>
                )}
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-ink-secondary">
                  Nicho / Segmento *
                </label>
                <input
                  required
                  value={niche}
                  onChange={(e) => setNiche(e.target.value)}
                  placeholder="Ex: Clínica Odontológica"
                  className="h-11 w-full rounded-lg border border-subtle bg-canvas px-3 text-base text-ink focus:border-crimson sm:h-10 sm:text-xs"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-ink-secondary">
                  Quantidade
                </label>
                <select
                  value={count}
                  onChange={(e) => setCount(Number(e.target.value))}
                  className="h-11 w-full rounded-lg border border-subtle bg-canvas px-3 font-mono text-base text-ink focus:border-crimson sm:h-10 sm:text-xs"
                >
                  {[10, 20, 30, 40, 50, 60, 70, 80, 90, 100].map((qty) => (
                    <option key={qty} value={qty}>
                      {qty} empresas{qty === 20 ? " (Padrão)" : ""}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {selectedCities.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-medium text-ink-muted">
                  Cidades ({stateUf}):
                </span>
                {selectedCities.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => toggleAiCity(c)}
                    className="inline-flex h-7 items-center gap-1 rounded-md border border-crimson/40 bg-crimson/15 px-2 text-[11px] font-medium text-ink"
                  >
                    <span>{c}</span>
                    <X className="h-3 w-3 text-crimson" />
                  </button>
                ))}
              </div>
            )}

            <div className="flex flex-wrap gap-1.5">
              {QUICK_NICHES.map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => setNiche(q)}
                  className={`h-8 rounded-lg border px-2.5 text-xs transition-colors ${
                    niche === q
                      ? "border-crimson bg-crimson/15 text-ink"
                      : "border-subtle bg-canvas text-ink-secondary hover:text-ink"
                  }`}
                >
                  {q}
                </button>
              ))}
            </div>

            <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
              <div className="flex-1">
                <label className="mb-1.5 block text-xs font-medium text-ink-secondary">
                  Critério adicional (opcional)
                </label>
                <input
                  value={criteria}
                  onChange={(e) => setCriteria(e.target.value)}
                  placeholder="Ex: Priorizar empresas sem site próprio ou com site lento no celular…"
                  className="h-11 w-full rounded-lg border border-subtle bg-canvas px-3 text-base text-ink placeholder:text-ink-muted focus:border-crimson sm:h-10 sm:text-xs"
                />
              </div>
              <button
                type="submit"
                disabled={searching}
                className="inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-lg bg-crimson px-5 text-xs font-semibold text-ink transition-colors hover:bg-crimson-hover disabled:opacity-50 sm:h-10"
              >
                <Sparkles className="h-4 w-4" />
                {searching ? "Pesquisando com Gemini…" : "Buscar leads com IA"}
              </button>
            </div>
          </form>

          {/* Painel de Cooldown & Progresso ao vivo para buscas em lote (10 a 100 empresas) */}
          {searching && batchProgress && (
            <div className="space-y-3 rounded-2xl border border-crimson/35 bg-surface p-4 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Clock className="h-4 w-4 animate-pulse text-crimson" />
                  <span className="text-xs font-semibold text-ink">
                    {batchProgress.phaseLabel}
                  </span>
                </div>
                <span className="font-mono text-xs font-bold text-ink tabular-nums">
                  {batchProgress.collected} / {batchProgress.target} empresas
                </span>
              </div>

              <div className="h-2 w-full overflow-hidden rounded-full bg-elevated">
                <div
                  className="h-full rounded-full bg-crimson transition-all duration-300"
                  style={{
                    width: `${Math.min(
                      100,
                      Math.max(
                        6,
                        Math.round((batchProgress.collected / batchProgress.target) * 100)
                      )
                    )}%`,
                  }}
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-ink-secondary">
                <div className="flex flex-wrap items-center gap-3 font-mono text-[11px] tabular-nums">
                  {batchProgress.cooldownSeconds > 0 ? (
                    <span className="rounded-md bg-amber-brand/15 px-2 py-0.5 font-semibold text-amber-brand">
                      Cooldown: {batchProgress.cooldownSeconds}s
                    </span>
                  ) : (
                    <span>
                      Lote {batchProgress.currentBatch}/{batchProgress.totalBatches}
                    </span>
                  )}
                  <span className="text-ink-muted">
                    Tempo restante estimado: ~{batchProgress.estimatedTotalSeconds}s
                  </span>
                </div>

                {batchProgress.collected > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      cancelSearchRef.current = true;
                    }}
                    className="rounded-lg border border-subtle bg-canvas px-3 py-1.5 text-xs font-semibold text-ink hover:border-crimson/50 hover:text-crimson"
                  >
                    Parar e usar os {batchProgress.collected} encontrados
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Resultados encontrados pela IA / Mapas com revisão de origem e qualidade */}
          {candidates.length > 0 && (() => {
            const assessed = candidates.map((cand, idx) => ({
              cand,
              idx,
              quality: assessLeadQuality(cand),
            }));
            const readyCount = assessed.filter((a) => a.quality.tier === "PRONTO").length;
            const verifiedCount = assessed.filter(
              (a) => a.quality.origin === "osm" || a.quality.origin === "google_places"
            ).length;
            const reviewCount = assessed.filter((a) => a.quality.tier === "INCOMPLETO").length;
            const unverifiedFallbackCount = assessed.filter(
              (a) => a.quality.origin === "gemini_fallback"
            ).length;

            const filteredAssessed = assessed.filter((a) => {
              if (candidateFilter === "verified") {
                return a.quality.origin === "osm" || a.quality.origin === "google_places";
              }
              if (candidateFilter === "ready") {
                return a.quality.tier === "PRONTO";
              }
              if (candidateFilter === "needs_review") {
                return a.quality.needsReview;
              }
              return true;
            });

            return (
              <section className="overflow-hidden rounded-2xl border border-subtle bg-surface">
                <div className="space-y-3 border-b border-subtle px-4 py-3.5 sm:px-5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h2 className="text-sm font-semibold text-ink">
                        Empresas encontradas ({candidates.length}) — revise origem e qualidade
                      </h2>
                      <p className="mt-0.5 text-xs text-ink-muted">
                        <strong className="text-emerald-brand">{verifiedCount}</strong> de mapa verificado ·{" "}
                        <strong className="text-emerald-brand">{readyCount}</strong> prontos p/ WhatsApp ·{" "}
                        <strong className="text-amber-brand">{reviewCount}</strong> exigem revisão (desmarcados por padrão).
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          setSelectedIndices(
                            assessed
                              .filter((a) => a.quality.tier === "PRONTO")
                              .map((a) => a.idx)
                          )
                        }
                        className="inline-flex h-9 items-center rounded-lg border border-subtle bg-canvas px-3 text-xs font-medium text-ink hover:border-emerald-brand/50"
                      >
                        Selecionar só prontos ({readyCount})
                      </button>
                      <button
                        type="button"
                        disabled={importing || selectedIndices.length === 0}
                        onClick={() => void handleImportSelected()}
                        className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-emerald-brand px-4 text-xs font-semibold text-on-status transition-opacity hover:opacity-90 disabled:opacity-45"
                      >
                        <Download className="h-4 w-4" />
                        {importing
                          ? "Importando…"
                          : `Importar ${selectedIndices.length} lead${selectedIndices.length === 1 ? "" : "s"}`}
                      </button>
                    </div>
                  </div>

                  {unverifiedFallbackCount > 0 && (
                    <div className="flex items-start gap-2 rounded-xl border border-danger-brand/35 bg-danger-brand/10 px-3 py-2 text-xs text-danger-brand">
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                      <span>
                        {unverifiedFallbackCount} sugestão(ões) vieram da IA <strong>sem busca web ativa</strong> e foram deixadas desmarcadas. Confira no Google Maps antes de importar.
                      </span>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-1.5">
                    {(
                      [
                        { id: "all", label: `Todos (${candidates.length})` },
                        { id: "verified", label: `Mapa / Places (${verifiedCount})` },
                        { id: "ready", label: `Prontos (${readyCount})` },
                        { id: "needs_review", label: `Conferir / Revisar (${candidates.length - readyCount})` },
                      ] as const
                    ).map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setCandidateFilter(f.id)}
                        className={`h-8 rounded-lg border px-2.5 text-xs font-medium transition-colors ${
                          candidateFilter === f.id
                            ? "border-crimson bg-crimson/15 text-ink"
                            : "border-subtle bg-canvas text-ink-secondary hover:text-ink"
                        }`}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="divide-y divide-subtle">
                  {filteredAssessed.length === 0 ? (
                    <div className="p-6 text-center text-xs text-ink-muted">
                      Nenhum candidato neste filtro de qualidade.
                    </div>
                  ) : (
                    filteredAssessed.map(({ cand, idx, quality }) => {
                      const checked = selectedIndices.includes(idx);
                      const pInfo = classifyBrazilianPhone(cand.phone);
                      return (
                        <div
                          key={`${cand.companyName}-${idx}`}
                          onClick={() => toggleCandidate(idx)}
                          className={`flex cursor-pointer items-start gap-3 p-4 transition-colors ${
                            checked ? "bg-crimson/5" : "hover:bg-hover"
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleCandidate(idx)}
                            onClick={(e) => e.stopPropagation()}
                            aria-label={`Selecionar ${cand.companyName}`}
                            className="mt-1 h-4 w-4 rounded border-subtle accent-crimson"
                          />
                          <div className="min-w-0 flex-1 space-y-1.5">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="text-sm font-semibold text-ink">
                                  {cand.companyName}
                                </span>
                                <span
                                  className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                                    quality.originTone === "emerald"
                                      ? "bg-emerald-brand/15 text-emerald-brand"
                                      : quality.originTone === "danger"
                                        ? "bg-danger-brand/15 text-danger-brand"
                                        : quality.originTone === "amber"
                                          ? "bg-amber-brand/15 text-amber-brand"
                                          : "bg-elevated text-ink-secondary"
                                  }`}
                                >
                                  {quality.originLabel}
                                </span>
                                <span
                                  className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                                    quality.tier === "PRONTO"
                                      ? "bg-emerald-brand/15 text-emerald-brand"
                                      : quality.tier === "CONFERIR"
                                        ? "bg-amber-brand/15 text-amber-brand"
                                        : "bg-danger-brand/15 text-danger-brand"
                                  }`}
                                >
                                  {quality.tierLabel}
                                </span>
                              </div>
                              <div className="flex items-center gap-1.5">
                                <span className="font-mono text-xs text-ink-secondary tabular-nums">
                                  {cand.phone ? formatPhoneBR(cand.phone) : "Sem telefone"}
                                </span>
                                <span
                                  className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                                    pInfo.type === "MOBILE" && !quality.isPhoneSuspicious
                                      ? "bg-emerald-brand/15 text-emerald-brand"
                                      : pInfo.type === "LANDLINE"
                                        ? "bg-amber-brand/15 text-amber-brand"
                                        : "bg-danger-brand/15 text-danger-brand"
                                  }`}
                                >
                                  {quality.isPhoneSuspicious ? "Suspeito" : pInfo.shortLabel}
                                </span>
                              </div>
                            </div>
                            <p className="text-xs text-ink-secondary">
                              {cand.niche} ({cand.city}/{cand.state})
                              {cand.address ? ` • ${cand.address}` : ""}
                            </p>
                            {quality.issues.length > 0 && (
                              <p className="text-[11px] font-medium text-amber-brand">
                                {quality.issues.join(" · ")}
                              </p>
                            )}
                            {cand.notes && (
                              <p className="text-xs text-ink-muted">{cand.notes}</p>
                            )}
                            <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                              {cand.difficulties.map((d) => (
                                <span
                                  key={d}
                                  className="rounded-md bg-amber-brand/15 px-2 py-0.5 text-[11px] font-medium text-amber-brand"
                                >
                                  {d}
                                </span>
                              ))}
                              {(() => {
                                const safeMaps = toSafeHref(cand.googleMapsUrl);
                                if (!safeMaps) return null;
                                return (
                                  <a
                                    href={safeMaps}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    onClick={(e) => e.stopPropagation()}
                                    className="inline-flex items-center gap-1 text-[11px] font-medium text-ink-secondary hover:text-ink"
                                  >
                                    <ExternalLink className="h-3 w-3" />
                                    Conferir no Maps
                                  </a>
                                );
                              })()}
                            </div>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </section>
            );
          })()}
        </div>
      )}

      {/* MODO 2: COPILOTO COMERCIAL (GERAR MAIS COISAS) */}
      {tab === "copilot" && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <form
            onSubmit={handleRunCopilot}
            className="space-y-4 rounded-2xl border border-subtle bg-surface p-4 sm:p-5 lg:col-span-6"
          >
            <div>
              <span className="mb-2 block text-xs font-medium text-ink-secondary">
                O que você quer gerar?
              </span>

              <div className="flex flex-wrap gap-1.5">
                {COPILOT_MODES.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setCopilotMode(m.id)}
                    className={`h-9 rounded-lg border px-3 text-xs font-medium transition-colors ${
                      copilotMode === m.id
                        ? "border-crimson bg-crimson/15 text-ink"
                        : "border-subtle bg-canvas text-ink-secondary hover:text-ink"
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-ink-secondary">
                Contexto de um lead (opcional)
              </label>
              <select
                value={selectedLeadId}
                onChange={(e) => setSelectedLeadId(e.target.value)}
                className="h-11 w-full rounded-lg border border-subtle bg-canvas px-3 text-base text-ink focus:border-crimson sm:h-10 sm:text-xs"
              >
                <option value="">Sem lead vinculado (pedido geral)</option>
                {leads.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.companyName} ({l.niche} / {l.city})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-ink-secondary">
                Seu pedido para o Gemini *
              </label>
              <textarea
                required
                rows={5}
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                placeholder={activeModeMeta.placeholder}
                className="w-full rounded-xl border border-subtle bg-canvas px-3.5 py-2.5 text-base text-ink placeholder:text-ink-muted focus:border-crimson sm:text-xs"
              />
            </div>

            <button
              type="submit"
              disabled={generating || !prompt.trim()}
              className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-crimson px-4 text-xs font-semibold text-ink transition-colors hover:bg-crimson-hover disabled:opacity-45"
            >
              <Wand2 className="h-4 w-4" />
              {generating ? "Gerando resposta…" : "Gerar com Gemini"}
            </button>
          </form>

          <section className="flex flex-col rounded-2xl border border-subtle bg-surface p-4 sm:p-5 lg:col-span-6">
            <div className="flex items-center justify-between gap-2 border-b border-subtle pb-3">
              <h2 className="text-sm font-semibold text-ink">Resultado da IA</h2>
              {output && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={async () => {
                      const ok = await copyToClipboardSafe(output);
                      if (ok) {
                        setCopiedOutput(true);
                        setTimeout(() => setCopiedOutput(false), 1800);
                      } else {
                        onNotify("Não foi possível copiar o texto.", "error");
                      }
                    }}
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-subtle bg-canvas px-3 text-xs font-medium text-ink"
                  >
                    {copiedOutput ? (
                      <Check className="h-3.5 w-3.5 text-emerald-brand" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                    {copiedOutput ? "Copiado" : "Copiar"}
                  </button>
                  {selectedLead && (
                    <a
                      href={buildWhatsAppUrl(selectedLead.phone, output)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-emerald-brand px-3 text-xs font-semibold text-ink"
                    >
                      <MessageCircle className="h-3.5 w-3.5" />
                      WhatsApp
                    </a>
                  )}
                </div>
              )}
            </div>

            <div className="mt-4 flex-1">
              {output ? (
                <pre className="whitespace-pre-wrap rounded-xl bg-canvas p-4 font-sans text-xs leading-relaxed text-ink">
                  {output}
                </pre>
              ) : (
                <div className="flex h-full min-h-[220px] flex-col items-center justify-center rounded-xl bg-canvas p-6 text-center">
                  <Sparkles className="h-6 w-6 text-ink-muted" />
                  <p className="mt-2.5 text-xs font-medium text-ink">
                    Pronto para gerar sob demanda
                  </p>
                  <p className="mt-1 max-w-xs text-xs text-ink-muted">
                    Escolha o tipo de conteúdo ao lado ou selecione um lead para criar textos personalizados em segundos.
                  </p>
                </div>
              )}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
