"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowRightLeft,
  Building2,
  CornerDownLeft,
  Lock,
  RefreshCw,
  Search,
  X,
  Zap,
} from "lucide-react";
import { normalizeText } from "@/lib/constants";
import type { LeadItem, NavSection } from "@/types/crm";

export type CommandNavOption = {
  id: NavSection;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: number;
};

type CommandPaletteModalProps = {
  open: boolean;
  onClose: () => void;
  navItems: CommandNavOption[];
  leads: LeadItem[];
  canSwitchBrand: boolean;
  activeBrandLabel: string;
  canLock: boolean;
  onSelectNav: (nav: NavSection) => void;
  onSelectLead: (lead: LeadItem) => void;
  onOpenQuickCadence: () => void;
  onRefresh: () => void;
  onSwitchBrand: () => void;
  onLockNow: () => void;
};

type PaletteEntry = {
  key: string;
  group: "Telas" | "Leads carregados" | "Ações rápidas";
  title: string;
  subtitle?: string;
  shortcut?: string;
  icon: React.ComponentType<{ className?: string }>;
  onRun: () => void;
};

export function CommandPaletteModal({
  open,
  onClose,
  navItems,
  leads,
  canSwitchBrand,
  activeBrandLabel,
  canLock,
  onSelectNav,
  onSelectLead,
  onOpenQuickCadence,
  onRefresh,
  onSwitchBrand,
  onLockNow,
}: CommandPaletteModalProps) {
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const optionRefs = useRef<Array<HTMLButtonElement | null>>([]);

  useEffect(() => {
    if (!open) return;
    setQuery("");
    setActiveIndex(0);
    const frame = window.requestAnimationFrame(() => {
      inputRef.current?.focus();
    });
    return () => window.cancelAnimationFrame(frame);
  }, [open]);

  const entries = useMemo<PaletteEntry[]>(() => {
    const q = normalizeText(query.trim());
    const list: PaletteEntry[] = [];

    for (const item of navItems) {
      if (!q || normalizeText(item.label).includes(q)) {
        list.push({
          key: `nav:${item.id}`,
          group: "Telas",
          title: item.label,
          subtitle: typeof item.badge === "number" ? `${item.badge} ativos` : undefined,
          icon: item.icon,
          onRun: () => {
            onSelectNav(item.id);
            onClose();
          },
        });
      }
    }

    const matchingLeads = leads
      .filter((lead) => {
        if (!q) return true;
        return (
          normalizeText(lead.companyName).includes(q) ||
          normalizeText(lead.city).includes(q) ||
          normalizeText(lead.niche).includes(q) ||
          lead.phone.replace(/\D/g, "").includes(q.replace(/\D/g, "") || "__none__")
        );
      })
      .slice(0, q ? 8 : 5);

    for (const lead of matchingLeads) {
      list.push({
        key: `lead:${lead.id}`,
        group: "Leads carregados",
        title: lead.companyName,
        subtitle: `${lead.city}, ${lead.state} — ${lead.niche}`,
        icon: Building2,
        onRun: () => {
          onSelectLead(lead);
          onClose();
        },
      });
    }

    const quickActions: PaletteEntry[] = [
      {
        key: "act:cadence",
        group: "Ações rápidas",
        title: "Abrir Modo Disparo 1-a-1",
        subtitle: "Cadência rápida de mensagens",
        icon: Zap,
        onRun: () => {
          onOpenQuickCadence();
          onClose();
        },
      },
      {
        key: "act:refresh",
        group: "Ações rápidas",
        title: "Atualizar dados do CRM",
        shortcut: "F5",
        icon: RefreshCw,
        onRun: () => {
          onRefresh();
          onClose();
        },
      },
    ];

    if (canSwitchBrand) {
      quickActions.push({
        key: "act:brand",
        group: "Ações rápidas",
        title: `Alternar marca (atual: ${activeBrandLabel})`,
        subtitle: "Trocar entre WOW Systems e Vendra",
        icon: ArrowRightLeft,
        onRun: () => {
          onSwitchBrand();
          onClose();
        },
      });
    }

    if (canLock) {
      quickActions.push({
        key: "act:lock",
        group: "Ações rápidas",
        title: "Bloquear tela agora",
        shortcut: "Ctrl+L",
        icon: Lock,
        onRun: () => {
          onLockNow();
          onClose();
        },
      });
    }

    for (const act of quickActions) {
      if (
        !q ||
        normalizeText(act.title).includes(q) ||
        normalizeText(act.subtitle || "").includes(q)
      ) {
        list.push(act);
      }
    }

    return list;
  }, [
    activeBrandLabel,
    canLock,
    canSwitchBrand,
    leads,
    navItems,
    onClose,
    onLockNow,
    onOpenQuickCadence,
    onRefresh,
    onSelectLead,
    onSelectNav,
    onSwitchBrand,
    query,
  ]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  useEffect(() => {
    if (!open) return;
    optionRefs.current[activeIndex]?.scrollIntoView({ block: "nearest" });
  }, [activeIndex, open]);

  if (!open) return null;

  const grouped: Array<{ name: PaletteEntry["group"]; items: Array<PaletteEntry & { flatIdx: number }> }> = [];
  let cursor = 0;
  for (const groupName of ["Telas", "Leads carregados", "Ações rápidas"] as const) {
    const groupItems = entries
      .filter((e) => e.group === groupName)
      .map((item) => ({ ...item, flatIdx: cursor++ }));
    if (groupItems.length > 0) {
      grouped.push({ name: groupName, items: groupItems });
    }
  }

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Escape") {
      e.preventDefault();
      onClose();
      return;
    }
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIndex((prev) => (entries.length ? (prev + 1) % entries.length : 0));
      return;
    }
    if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIndex((prev) =>
        entries.length ? (prev - 1 + entries.length) % entries.length : 0
      );
      return;
    }
    if (e.key === "Enter" && entries[activeIndex]) {
      e.preventDefault();
      entries[activeIndex].onRun();
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Busca rápida e comandos"
      className="wow-cmd-backdrop fixed inset-0 z-50 flex items-start justify-center px-4 pt-[12vh]"
      onClick={onClose}
    >
      <div
        className="wow-panel w-full max-w-xl overflow-hidden rounded-2xl border border-strong bg-surface"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2.5 border-b border-subtle px-4 py-3">
          <Search className="h-4 w-4 shrink-0 text-crimson" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Buscar leads, telas ou comandos…"
            aria-label="Digitar comando ou nome do lead"
            className="h-7 flex-1 bg-transparent text-sm text-ink placeholder:text-ink-muted focus:outline-none"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery("")}
              aria-label="Limpar busca"
              className="flex h-7 w-7 items-center justify-center rounded-md text-ink-muted hover:bg-hover hover:text-ink"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
          <kbd className="hidden rounded-md border border-subtle bg-canvas px-1.5 py-0.5 font-mono text-[10px] text-ink-muted sm:inline-block">
            Esc
          </kbd>
        </div>

        <div role="listbox" aria-label="Resultados da busca" className="max-h-[54vh] overflow-y-auto p-2">
          {grouped.length === 0 ? (
            <div className="px-4 py-10 text-center text-xs text-ink-muted">
              Nenhum resultado para &ldquo;{query}&rdquo;.
            </div>
          ) : (
            grouped.map((group) => (
              <div key={group.name} className="mb-2 last:mb-0">
                <div className="px-2.5 py-1.5 text-[11px] font-medium text-ink-muted">
                  {group.name}
                </div>
                <div className="space-y-0.5">
                  {group.items.map((item) => {
                    const Icon = item.icon;
                    const selected = item.flatIdx === activeIndex;
                    return (
                      <button
                        key={item.key}
                        ref={(el) => {
                          optionRefs.current[item.flatIdx] = el;
                        }}
                        type="button"
                        role="option"
                        aria-selected={selected}
                        onMouseEnter={() => setActiveIndex(item.flatIdx)}
                        onClick={item.onRun}
                        className={`flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2 text-left text-xs transition-[background-color,color] duration-100 ${
                          selected
                            ? "bg-crimson/12 text-ink"
                            : "text-ink-secondary hover:bg-hover hover:text-ink"
                        }`}
                      >
                        <span className="flex min-w-0 items-center gap-2.5">
                          <Icon
                            className={`h-4 w-4 shrink-0 ${
                              selected ? "text-crimson" : "text-ink-muted"
                            }`}
                          />
                          <span className="min-w-0">
                            <span className="block truncate font-medium text-ink">
                              {item.title}
                            </span>
                            {item.subtitle && (
                              <span className="block truncate text-[11px] text-ink-muted">
                                {item.subtitle}
                              </span>
                            )}
                          </span>
                        </span>
                        <span className="flex shrink-0 items-center gap-1.5">
                          {item.shortcut && (
                            <kbd className="rounded border border-subtle bg-canvas px-1.5 py-0.5 font-mono text-[10px] text-ink-muted">
                              {item.shortcut}
                            </kbd>
                          )}
                          {selected && <CornerDownLeft className="h-3.5 w-3.5 text-crimson" />}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))
          )}
        </div>

        <div className="flex items-center justify-between border-t border-subtle bg-canvas/70 px-4 py-2 text-[11px] text-ink-muted">
          <span>Use ↑ ↓ para navegar e Enter para abrir</span>
          <span className="font-mono tabular-nums">{entries.length} opções</span>
        </div>
      </div>
    </div>
  );
}
