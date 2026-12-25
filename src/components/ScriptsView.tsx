"use client";

import React, { useEffect, useState } from "react";
import {
  Check,
  Copy,
  Edit3,
  FileText,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import { getBrandMeta } from "@/lib/brand";
import { copyToClipboardSafe } from "@/lib/client-utils";
import { getGreetingByTimezone, interpolateScript, SCRIPT_CATEGORIES } from "@/lib/constants";
import type { CurrentUser, ScriptItem } from "@/types/crm";

type ScriptsViewProps = {
  user: CurrentUser;
  scripts: ScriptItem[];
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, tone?: "success" | "error") => void;
};

const VARIABLES = ["{{saudacao}}", "{{vendedor}}", "{{empresa}}", "{{nicho}}", "{{cidade}}", "{{dificuldade}}"];

export function ScriptsView({ user, scripts, onRefresh, onNotify }: ScriptsViewProps) {
  const isAdmin = user.role === "ADMIN";
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [editing, setEditing] = useState<ScriptItem | null>(null);
  const [creating, setCreating] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<ScriptItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (!deleteTarget) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !deleting) setDeleteTarget(null);
    };
    const onBack = (e: Event) => {
      if (!deleting) {
        e.preventDefault();
        setDeleteTarget(null);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("wow:back", onBack);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("wow:back", onBack);
    };
  }, [deleteTarget, deleting]);

  const [title, setTitle] = useState("");
  const [category, setCategory] = useState<ScriptItem["category"]>("SEM_SITE");
  const [content, setContent] = useState("");
  const [priceInfo, setPriceInfo] = useState("");
  const [saving, setSaving] = useState(false);

  const openCreate = () => {
    setEditing(null);
    setTitle("");
    setCategory("SEM_SITE");
    setContent("");
    setPriceInfo("");
    setCreating(true);
  };

  const openEdit = (script: ScriptItem) => {
    setCreating(false);
    setEditing(script);
    setTitle(script.title);
    setCategory(script.category);
    setContent(script.content);
    setPriceInfo(script.priceInfo || "");
  };

  const closeForm = () => {
    setCreating(false);
    setEditing(null);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const url = editing ? `/api/scripts/${editing.id}` : "/api/scripts";
      const method = editing ? "PATCH" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          category,
          content,
          priceInfo: priceInfo.trim() || null,
        }),
      });

      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        onNotify(data.error || "Não foi possível salvar o script.", "error");
        return;
      }

      onNotify(editing ? "Script atualizado." : "Novo script criado.");
      closeForm();
      await onRefresh();
    } catch {
      onNotify("Erro de conexão ao salvar script.", "error");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    setDeleting(true);
    try {
      const res = await fetch(`/api/scripts/${id}`, { method: "DELETE" });
      if (!res.ok) {
        const data = (await res.json()) as { error?: string };
        onNotify(data.error || "Erro ao excluir script.", "error");
        return;
      }
      onNotify("Script removido.");
      setDeleteTarget(null);
      await onRefresh();
    } catch {
      onNotify("Erro de conexão ao remover script.", "error");
    } finally {
      setDeleting(false);
    }
  };

  const handleCopy = async (script: ScriptItem) => {
    const preview = interpolateScript(script.content, {
      empresa: "Cantina Bella Massa",
      nicho: "Restaurante",
      cidade: "Americana",
      vendedor: user.name,
      dificuldade: "Não possui site",
      saudacao: getGreetingByTimezone().greeting,
    });
    const ok = await copyToClipboardSafe(preview);
    if (ok) {
      setCopiedId(script.id);
      setTimeout(() => setCopiedId(null), 1600);
    } else {
      onNotify("Não foi possível copiar o script.", "error");
    }
  };

  const categoryLabel = (cat: string) =>
    SCRIPT_CATEGORIES.find((c) => c.value === cat)?.label || cat;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-ink sm:text-3xl">
            Scripts de Vendas &amp; Valores
            {user.brandAccess === "BOTH" && (
              <span className="ml-2.5 inline-flex align-middle rounded-lg border border-subtle bg-surface px-2.5 py-0.5 font-sans text-xs font-semibold text-ink-secondary">
                {getBrandMeta(user.activeBrand).name}
              </span>
            )}
          </h1>
          <p className="mt-1 text-sm text-ink-secondary">
            Mensagens prontas com preenchimento automático de variáveis na ficha do lead.
          </p>
        </div>
        {isAdmin && (
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-crimson px-4 text-xs font-semibold text-ink transition-colors hover:bg-crimson-hover"
          >
            <Plus className="h-4 w-4" />
            Novo script
          </button>
        )}
      </div>

      {/* Formulário Admin (Criar / Editar) */}
      {isAdmin && (creating || editing) && (
        <form
          onSubmit={handleSave}
          className="space-y-4 rounded-xl border border-crimson/40 bg-surface p-5"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-ink">
              {editing ? "Editar script" : "Criar novo script"}
            </h2>
            <button
              type="button"
              onClick={closeForm}
              className="rounded-lg p-1 text-ink-secondary hover:bg-hover hover:text-ink"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-ink-secondary">
                Título *
              </label>
              <input
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Ex: Abordagem Empresa Sem Site"
                className="h-10 w-full rounded-lg border border-subtle bg-canvas px-3 text-sm text-ink focus:border-crimson"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-ink-secondary">
                Categoria *
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as ScriptItem["category"])}
                className="h-10 w-full rounded-lg border border-subtle bg-canvas px-3 text-sm text-ink focus:border-crimson"
              >
                {SCRIPT_CATEGORIES.map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-ink-secondary">
              Resumo de valores (opcional)
            </label>
            <input
              value={priceInfo}
              onChange={(e) => setPriceInfo(e.target.value)}
              placeholder="Ex: Landing Page R$ 690 | Institucional R$ 1.190"
              className="h-10 w-full rounded-lg border border-subtle bg-canvas px-3 text-sm text-ink focus:border-crimson"
            />
          </div>

          <div>
            <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
              <label className="text-xs font-medium text-ink-secondary">
                Texto da mensagem *
              </label>
              <div className="flex flex-wrap gap-1.5">
                {VARIABLES.map((v) => (
                  <button
                    key={v}
                    type="button"
                    onClick={() => setContent((prev) => `${prev}${prev ? " " : ""}${v}`)}
                    className="rounded-md border border-subtle bg-canvas px-2 py-0.5 font-mono text-[11px] text-ink-secondary transition-colors hover:border-crimson/50 hover:text-ink"
                  >
                    + {v}
                  </button>
                ))}
              </div>
            </div>
            <textarea
              required
              rows={5}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="Olá! Vi a {{empresa}} em {{cidade}}..."
              className="w-full rounded-lg border border-subtle bg-canvas px-3 py-2.5 text-sm text-ink focus:border-crimson"
            />
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={closeForm}
              className="h-9 rounded-lg border border-subtle bg-canvas px-4 text-xs font-medium text-ink-secondary hover:text-ink"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="h-9 rounded-lg bg-crimson px-5 text-xs font-semibold text-ink hover:bg-crimson-hover disabled:opacity-50"
            >
              {saving ? "Salvando..." : "Salvar script"}
            </button>
          </div>
        </form>
      )}

      {/* Lista de Scripts */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {scripts.map((script) => (
          <article
            key={script.id}
            className="flex flex-col justify-between rounded-xl border border-subtle bg-surface p-5"
          >
            <div>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <span className="inline-flex items-center gap-1 rounded-md border border-subtle bg-canvas px-2 py-0.5 text-[11px] font-medium text-ink-secondary">
                    <FileText className="h-3 w-3 text-crimson" />
                    {categoryLabel(script.category)}
                  </span>
                  <h2 className="mt-2 text-sm font-semibold text-ink">{script.title}</h2>
                </div>
                {isAdmin && (
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => openEdit(script)}
                      aria-label={`Editar ${script.title}`}
                      className="rounded-lg p-1.5 text-ink-secondary transition-colors hover:bg-hover hover:text-ink"
                    >
                      <Edit3 className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(script)}
                      aria-label={`Excluir ${script.title}`}
                      className="rounded-lg p-1.5 text-ink-secondary transition-colors hover:bg-danger-brand/15 hover:text-danger-brand"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                )}
              </div>

              {script.priceInfo && (
                <div className="mt-3 rounded-lg border border-emerald-brand/30 bg-emerald-brand/10 px-3 py-2 text-xs font-medium text-emerald-brand">
                  {script.priceInfo}
                </div>
              )}

              <pre className="mt-3 whitespace-pre-wrap rounded-lg border border-subtle bg-canvas p-3.5 font-sans text-xs leading-relaxed text-ink-secondary">
                {script.content}
              </pre>
            </div>

            <div className="mt-4 flex items-center justify-between border-t border-subtle pt-3">
              <span className="text-[11px] text-ink-muted">
                Variáveis substituídas automaticamente na ficha do lead
              </span>
              <button
                type="button"
                onClick={() => void handleCopy(script)}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-subtle bg-canvas px-3 text-xs font-medium text-ink transition-colors hover:border-strong hover:bg-hover"
              >
                {copiedId === script.id ? (
                  <Check className="h-3.5 w-3.5 text-emerald-brand" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
                {copiedId === script.id ? "Copiado" : "Copiar exemplo"}
              </button>
            </div>
          </article>
        ))}
      </div>

      {deleteTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-script-title"
          onClick={() => !deleting && setDeleteTarget(null)}
        >
          <div
            className="wow-panel w-full max-w-md space-y-4 rounded-2xl border border-danger-brand/40 bg-surface p-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 id="delete-script-title" className="text-base font-bold text-ink">
                  Excluir script de vendas?
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-ink-secondary">
                  O script <strong className="text-ink">{deleteTarget.title}</strong> será removido permanentemente da biblioteca da equipe.
                </p>
              </div>
              <button
                type="button"
                disabled={deleting}
                onClick={() => setDeleteTarget(null)}
                aria-label="Fechar"
                className="flex h-8 w-8 items-center justify-center rounded-lg text-ink-secondary hover:bg-hover"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setDeleteTarget(null)}
                className="h-9 rounded-lg border border-subtle bg-canvas px-4 text-xs font-medium text-ink-secondary"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={() => void handleDelete(deleteTarget.id)}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-danger-brand px-4 text-xs font-semibold text-white disabled:opacity-50"
              >
                <Trash2 className="h-3.5 w-3.5" />
                {deleting ? "Excluindo…" : "Confirmar exclusão"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
