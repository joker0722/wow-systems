"use client";

import React, { useRef, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  Check,
  Copy,
  ImagePlus,
  Plus,
  Tag,
  Trash2,
  X,
} from "lucide-react";
import {
  formatCurrencyBRL,
  isSafePreviewImageUrl,
  type SketchCatalogItem,
  type SketchItemVariation,
} from "@/lib/sketch-blueprint";

type CatalogItemsEditorProps = {
  categories: string[];
  items: SketchCatalogItem[];
  focusedItemId: string | null;
  onFocusItem: (id: string | null) => void;
  onChangeCategories: (nextCategories: string[], nextItems?: SketchCatalogItem[]) => void;
  onChangeItems: (nextItems: SketchCatalogItem[]) => void;
  onNotify: (msg: string, tone?: "success" | "error") => void;
};

/**
 * Redimensiona e comprime imagem localmente no browser/WebView (Android/iOS/Desktop)
 * para manter o rascunho leve no localStorage e no banco sem depender de libs externas.
 */
async function compressImageFileToDataUrl(file: File): Promise<string> {
  if (!file.type.startsWith("image/")) {
    throw new Error("Selecione um arquivo de imagem (PNG, JPG ou WebP).");
  }
  if (file.size > 8 * 1024 * 1024) {
    throw new Error("Imagem muito grande (máximo 8 MB antes da compressão).");
  }

  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error("Não foi possível ler a imagem selecionada."));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error("Formato de imagem inválido."));
    el.src = rawDataUrl;
  });

  const maxDim = 640;
  let width = img.naturalWidth || img.width;
  let height = img.naturalHeight || img.height;
  if (width > maxDim || height > maxDim) {
    const ratio = Math.min(maxDim / width, maxDim / height);
    width = Math.max(1, Math.round(width * ratio));
    height = Math.max(1, Math.round(height * ratio));
  }

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Canvas indisponível neste dispositivo.");
  }
  ctx.drawImage(img, 0, 0, width, height);

  const compressed = canvas.toDataURL("image/jpeg", 0.78);
  if (compressed.length > 200_000) {
    return canvas.toDataURL("image/jpeg", 0.6);
  }
  return compressed;
}

export function CatalogItemsEditor({
  categories,
  items,
  focusedItemId,
  onFocusItem,
  onChangeCategories,
  onChangeItems,
  onNotify,
}: CatalogItemsEditorProps) {
  const [newCategoryName, setNewCategoryName] = useState("");
  const [filterCategory, setFilterCategory] = useState<string>("ALL");
  const [confirmRemoveItemId, setConfirmRemoveItemId] = useState<string | null>(null);
  const [confirmRemoveCat, setConfirmRemoveCat] = useState<string | null>(null);
  const [uploadingItemId, setUploadingItemId] = useState<string | null>(null);
  const fileInputRefs = useRef<Record<string, HTMLInputElement | null>>({});

  const handleAddCategory = () => {
    const clean = newCategoryName.trim().slice(0, 50);
    if (!clean) return;
    if (categories.some((c) => c.toLowerCase() === clean.toLowerCase())) {
      onNotify("Essa categoria já existe.", "error");
      return;
    }
    onChangeCategories([...categories, clean]);
    setNewCategoryName("");
    onNotify(`Categoria "${clean}" criada.`);
  };

  const handleMoveCategory = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= categories.length) return;
    const next = [...categories];
    [next[idx], next[target]] = [next[target], next[idx]];
    onChangeCategories(next);
  };

  const handleRenameCategory = (oldName: string, newNameRaw: string) => {
    const newName = newNameRaw.slice(0, 50);
    if (!newName.trim()) return;
    const nextCats = categories.map((c) => (c === oldName ? newName : c));
    const nextItems = items.map((it) =>
      it.category === oldName ? { ...it, category: newName } : it
    );
    onChangeCategories(nextCats, nextItems);
    if (filterCategory === oldName) setFilterCategory(newName);
  };

  const handleRemoveCategory = (catName: string) => {
    if (categories.length <= 1) {
      onNotify("Mantenha ao menos 1 categoria no catálogo.", "error");
      return;
    }
    const nextCats = categories.filter((c) => c !== catName);
    const fallback = nextCats[0];
    const nextItems = items.map((it) =>
      it.category === catName ? { ...it, category: fallback } : it
    );
    onChangeCategories(nextCats, nextItems);
    if (filterCategory === catName) setFilterCategory("ALL");
    setConfirmRemoveCat(null);
    onNotify(`Categoria "${catName}" removida; itens movidos para "${fallback}".`);
  };

  const handleAddItem = () => {
    const defaultCat =
      filterCategory !== "ALL" && categories.includes(filterCategory)
        ? filterCategory
        : categories[0] || "Destaques";
    const newId = `item-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const newItem: SketchCatalogItem = {
      id: newId,
      category: defaultCat,
      name: "Novo item",
      description: "Descreva os ingredientes, detalhes ou o que está incluso.",
      priceLabel: "R$ 49,90",
      priceValue: 49.9,
      actionLabel: "+ Escolher",
      isExample: false,
      variations: [],
    };
    onChangeItems([newItem, ...items]);
    onFocusItem(newId);
    onNotify("Novo item adicionado — preencha nome, preço e detalhes.");
  };

  const updateItem = (itemId: string, patch: Partial<SketchCatalogItem>) => {
    onChangeItems(
      items.map((item) => {
        if (item.id !== itemId) return item;
        const next: SketchCatalogItem = { ...item, ...patch };
        // Quando o usuário edita o conteúdo do item, remove a marca de exemplo automaticamente
        if (
          patch.name !== undefined ||
          patch.description !== undefined ||
          patch.priceValue !== undefined ||
          patch.priceLabel !== undefined ||
          patch.imageUrl !== undefined
        ) {
          next.isExample = false;
        }
        return next;
      })
    );
  };

  const handleDuplicateItem = (item: SketchCatalogItem) => {
    const copyId = `item-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const clone: SketchCatalogItem = {
      ...item,
      id: copyId,
      name: `${item.name} (cópia)`,
      isExample: false,
      variations: item.variations?.map((v, i) => ({ ...v, id: `${copyId}-v${i}` })),
    };
    const idx = items.findIndex((i) => i.id === item.id);
    const next = [...items];
    next.splice(idx + 1, 0, clone);
    onChangeItems(next);
    onFocusItem(copyId);
  };

  const handleMoveItem = (itemId: string, dir: -1 | 1) => {
    const idx = items.findIndex((i) => i.id === itemId);
    const target = idx + dir;
    if (idx === -1 || target < 0 || target >= items.length) return;
    const next = [...items];
    [next[idx], next[target]] = [next[target], next[idx]];
    onChangeItems(next);
  };

  const handleRemoveItem = (itemId: string) => {
    onChangeItems(items.filter((i) => i.id !== itemId));
    setConfirmRemoveItemId(null);
    if (focusedItemId === itemId) onFocusItem(null);
    onNotify("Item removido do catálogo.");
  };

  const handleUploadPhoto = async (itemId: string, file: File | undefined) => {
    if (!file) return;
    setUploadingItemId(itemId);
    try {
      const dataUrl = await compressImageFileToDataUrl(file);

      // Tenta enviar a imagem otimizada ao storage dedicado (/api/uploads/preview-image)
      // para evitar pressão de cota no localStorage e manter o JSON do blueprint leve.
      try {
        const blobRes = await fetch(dataUrl);
        const jpegBlob = await blobRes.blob();
        const form = new FormData();
        form.append("file", jpegBlob, "preview-item.jpg");
        const uploadRes = await fetch("/api/uploads/preview-image", {
          method: "POST",
          body: form,
        });
        if (uploadRes.ok) {
          const uploadData = (await uploadRes.json()) as { imageUrl?: string };
          if (uploadData.imageUrl && isSafePreviewImageUrl(uploadData.imageUrl)) {
            updateItem(itemId, { imageUrl: uploadData.imageUrl });
            onNotify("Foto enviada e otimizada no servidor (leve para mobile e desktop).");
            return;
          }
        }
      } catch {
        // Offline ou servidor indisponível: cai para data URL comprimido local
      }

      updateItem(itemId, { imageUrl: dataUrl });
      onNotify("Foto salva no rascunho local (otimizada).");
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Erro ao processar foto.", "error");
    } finally {
      setUploadingItemId(null);
    }
  };

  const handleAddVariation = (item: SketchCatalogItem) => {
    const existing = item.variations ?? [];
    const newVar: SketchItemVariation = {
      id: `var-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      name: existing.length === 0 ? "Tamanho / Opção padrão" : `Opção ${existing.length + 1}`,
      priceDelta: 0,
      priceLabel: formatCurrencyBRL(item.priceValue),
    };
    updateItem(item.id, { variations: [...existing, newVar], isExample: false });
  };

  const handleUpdateVariation = (
    item: SketchCatalogItem,
    varId: string,
    patch: Partial<SketchItemVariation>
  ) => {
    const nextVars = (item.variations ?? []).map((v) => {
      if (v.id !== varId) return v;
      const merged = { ...v, ...patch };
      if (patch.priceDelta !== undefined && patch.priceLabel === undefined) {
        const finalPrice = Math.max(0, item.priceValue + (patch.priceDelta || 0));
        merged.priceLabel = formatCurrencyBRL(finalPrice);
      }
      return merged;
    });
    updateItem(item.id, { variations: nextVars, isExample: false });
  };

  const handleRemoveVariation = (item: SketchCatalogItem, varId: string) => {
    updateItem(item.id, {
      variations: (item.variations ?? []).filter((v) => v.id !== varId),
    });
  };

  const visibleItems =
    filterCategory === "ALL"
      ? items
      : items.filter((item) => item.category === filterCategory);

  const exampleCount = items.filter((i) => i.isExample).length;

  return (
    <div className="space-y-5">
      {/* Gestão de Categorias */}
      <div className="space-y-2.5 rounded-xl border border-subtle bg-canvas p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-semibold text-ink">
            Categorias do catálogo ({categories.length})
          </span>
          <div className="flex items-center gap-1.5">
            <input
              type="text"
              value={newCategoryName}
              onChange={(e) => setNewCategoryName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  handleAddCategory();
                }
              }}
              placeholder="Nova categoria…"
              aria-label="Nome da nova categoria"
              className="h-8 w-36 rounded-lg border border-subtle bg-surface px-2.5 text-base text-ink placeholder:text-ink-muted focus:border-crimson sm:w-44 sm:text-xs"
            />
            <button
              type="button"
              onClick={handleAddCategory}
              className="inline-flex h-8 items-center gap-1 rounded-lg bg-crimson px-2.5 text-xs font-semibold text-on-accent hover:bg-crimson-hover"
            >
              <Plus className="h-3.5 w-3.5" />
              Criar
            </button>
          </div>
        </div>

        <div className="space-y-1.5">
          {categories.map((cat, idx) => {
            const count = items.filter((i) => i.category === cat).length;
            const confirming = confirmRemoveCat === cat;
            return (
              <div
                key={`${cat}-${idx}`}
                className="flex flex-wrap items-center gap-1.5 rounded-lg border border-subtle bg-surface px-2.5 py-1.5"
              >
                <input
                  type="text"
                  aria-label={`Renomear categoria ${cat}`}
                  defaultValue={cat}
                  onBlur={(e) => {
                    if (e.target.value.trim() && e.target.value.trim() !== cat) {
                      handleRenameCategory(cat, e.target.value.trim());
                    }
                  }}
                  className="h-7 min-w-0 flex-1 bg-transparent text-xs font-semibold text-ink focus:outline-none"
                />
                <span className="rounded bg-elevated px-1.5 py-0.5 font-mono text-[10px] text-ink-muted">
                  {count}
                </span>
                <button
                  type="button"
                  disabled={idx === 0}
                  onClick={() => handleMoveCategory(idx, -1)}
                  aria-label={`Subir categoria ${cat}`}
                  className="flex h-7 w-7 items-center justify-center rounded border border-subtle text-ink-secondary hover:text-ink disabled:opacity-35"
                >
                  <ArrowUp className="h-3 w-3" />
                </button>
                <button
                  type="button"
                  disabled={idx === categories.length - 1}
                  onClick={() => handleMoveCategory(idx, 1)}
                  aria-label={`Descer categoria ${cat}`}
                  className="flex h-7 w-7 items-center justify-center rounded border border-subtle text-ink-secondary hover:text-ink disabled:opacity-35"
                >
                  <ArrowDown className="h-3 w-3" />
                </button>
                {confirming ? (
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => handleRemoveCategory(cat)}
                      className="h-7 rounded bg-danger-brand px-2 text-[10px] font-bold text-white"
                    >
                      Remover
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmRemoveCat(null)}
                      className="h-7 rounded border border-subtle px-2 text-[10px] text-ink-secondary"
                    >
                      Não
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={categories.length <= 1}
                    onClick={() => setConfirmRemoveCat(cat)}
                    aria-label={`Remover categoria ${cat}`}
                    className="flex h-7 w-7 items-center justify-center rounded border border-subtle text-ink-secondary hover:border-danger-brand/40 hover:text-danger-brand disabled:opacity-30"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Cabeçalho dos Itens + Filtro por categoria */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setFilterCategory("ALL")}
            className={`h-8 rounded-lg border px-2.5 text-xs font-medium ${
              filterCategory === "ALL"
                ? "border-crimson bg-crimson/15 text-ink"
                : "border-subtle bg-canvas text-ink-secondary hover:text-ink"
            }`}
          >
            Todos ({items.length})
          </button>
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setFilterCategory(cat)}
              className={`h-8 rounded-lg border px-2.5 text-xs font-medium ${
                filterCategory === cat
                  ? "border-crimson bg-crimson/15 text-ink"
                  : "border-subtle bg-canvas text-ink-secondary hover:text-ink"
              }`}
            >
              {cat} ({items.filter((i) => i.category === cat).length})
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          {exampleCount > 0 && (
            <button
              type="button"
              onClick={() => {
                onChangeItems(items.map((i) => ({ ...i, isExample: false })));
                onNotify("Todos os itens foram confirmados como reais.");
              }}
              className="inline-flex h-8 items-center gap-1 rounded-lg border border-amber-brand/40 bg-amber-brand/10 px-2.5 text-[11px] font-semibold text-amber-brand hover:bg-amber-brand/20"
            >
              <Check className="h-3 w-3" />
              Confirmar {exampleCount} exemplo(s)
            </button>
          )}
          <button
            type="button"
            onClick={handleAddItem}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-crimson px-3 text-xs font-semibold text-on-accent hover:bg-crimson-hover"
          >
            <Plus className="h-3.5 w-3.5" />
            Novo item
          </button>
        </div>
      </div>

      {/* Lista de Itens Editáveis */}
      {visibleItems.length === 0 ? (
        <div className="rounded-xl border border-subtle bg-canvas p-6 text-center text-xs text-ink-secondary">
          Nenhum item nesta categoria. Clique em <strong>Novo item</strong> para cadastrar.
        </div>
      ) : (
        <div className="space-y-3">
          {visibleItems.map((item) => {
            const globalIdx = items.findIndex((i) => i.id === item.id);
            const isExpanded = focusedItemId === item.id;
            const confirmingDelete = confirmRemoveItemId === item.id;

            return (
              <div
                key={item.id}
                className={`rounded-2xl border transition-colors ${
                  isExpanded
                    ? "border-crimson bg-canvas"
                    : "border-subtle bg-canvas/70 hover:border-strong"
                }`}
              >
                {/* Linha resumo clicável */}
                <div className="flex flex-wrap items-center justify-between gap-2 p-3">
                  <button
                    type="button"
                    onClick={() => onFocusItem(isExpanded ? null : item.id)}
                    className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                  >
                    {item.imageUrl && isSafePreviewImageUrl(item.imageUrl) ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={item.imageUrl}
                        alt=""
                        className="h-10 w-10 shrink-0 rounded-lg object-cover"
                      />
                    ) : (
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-subtle bg-surface text-ink-muted">
                        <Tag className="h-4 w-4" />
                      </span>
                    )}
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="truncate text-xs font-bold text-ink">{item.name}</span>
                        {item.isExample && (
                          <span className="rounded bg-amber-brand/15 px-1.5 py-0.5 text-[9px] font-bold uppercase text-amber-brand">
                            Exemplo
                          </span>
                        )}
                        {(item.variations?.length ?? 0) > 0 && (
                          <span className="rounded bg-elevated px-1.5 py-0.5 text-[10px] text-ink-secondary">
                            {item.variations?.length} var.
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 text-[11px] text-ink-muted">
                        {item.category} · <span className="font-mono text-ink">{item.priceLabel}</span>
                      </div>
                    </div>
                  </button>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      disabled={globalIdx <= 0}
                      onClick={() => handleMoveItem(item.id, -1)}
                      aria-label={`Subir ${item.name}`}
                      className="flex h-8 w-8 items-center justify-center rounded-lg border border-subtle bg-surface text-ink-secondary hover:text-ink disabled:opacity-35"
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={globalIdx === items.length - 1}
                      onClick={() => handleMoveItem(item.id, 1)}
                      aria-label={`Descer ${item.name}`}
                      className="flex h-8 w-8 items-center justify-center rounded-lg border border-subtle bg-surface text-ink-secondary hover:text-ink disabled:opacity-35"
                    >
                      <ArrowDown className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDuplicateItem(item)}
                      aria-label={`Duplicar ${item.name}`}
                      title="Duplicar item"
                      className="flex h-8 w-8 items-center justify-center rounded-lg border border-subtle bg-surface text-ink-secondary hover:text-ink"
                    >
                      <Copy className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onFocusItem(isExpanded ? null : item.id)}
                      className="h-8 rounded-lg border border-subtle bg-surface px-2.5 text-xs font-semibold text-ink hover:border-crimson/50"
                    >
                      {isExpanded ? "Fechar" : "Editar"}
                    </button>
                  </div>
                </div>

                {/* Formulário completo do item expandido */}
                {isExpanded && (
                  <div className="space-y-3 border-t border-subtle p-3.5">
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div>
                        <label className="mb-1 block text-[11px] font-medium text-ink-secondary">
                          Nome do produto / serviço *
                        </label>
                        <input
                          type="text"
                          value={item.name}
                          onChange={(e) => updateItem(item.id, { name: e.target.value })}
                          className="h-10 w-full rounded-lg border border-subtle bg-surface px-3 text-base text-ink focus:border-crimson sm:text-xs"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-[11px] font-medium text-ink-secondary">
                          Categoria
                        </label>
                        <select
                          value={item.category}
                          onChange={(e) => updateItem(item.id, { category: e.target.value })}
                          className="h-10 w-full rounded-lg border border-subtle bg-surface px-2.5 text-base text-ink focus:border-crimson sm:text-xs"
                        >
                          {categories.map((cat) => (
                            <option key={cat} value={cat}>
                              {cat}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div>
                      <label className="mb-1 block text-[11px] font-medium text-ink-secondary">
                        Descrição
                      </label>
                      <textarea
                        rows={2}
                        value={item.description}
                        onChange={(e) => updateItem(item.id, { description: e.target.value })}
                        placeholder="Ingredientes, tempo de atendimento ou diferenciais…"
                        className="w-full rounded-lg border border-subtle bg-surface px-3 py-2 text-base text-ink focus:border-crimson sm:text-xs"
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                      <div>
                        <label className="mb-1 block text-[11px] font-medium text-ink-secondary">
                          Preço (R$)
                        </label>
                        <input
                          type="number"
                          step="0.5"
                          min={0}
                          value={item.priceValue}
                          onChange={(e) => {
                            const val = Math.max(0, Number(e.target.value) || 0);
                            updateItem(item.id, {
                              priceValue: val,
                              priceLabel: formatCurrencyBRL(val),
                            });
                          }}
                          className="h-10 w-full rounded-lg border border-subtle bg-surface px-3 font-mono text-base text-ink focus:border-crimson sm:text-xs"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-[11px] font-medium text-ink-secondary">
                          Texto do preço
                        </label>
                        <input
                          type="text"
                          value={item.priceLabel}
                          onChange={(e) => updateItem(item.id, { priceLabel: e.target.value })}
                          placeholder="R$ 58,90"
                          className="h-10 w-full rounded-lg border border-subtle bg-surface px-3 font-mono text-base text-ink focus:border-crimson sm:text-xs"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-[11px] font-medium text-ink-secondary">
                          Selo (opcional)
                        </label>
                        <input
                          type="text"
                          value={item.badge || ""}
                          onChange={(e) =>
                            updateItem(item.id, { badge: e.target.value.trim() || undefined })
                          }
                          placeholder="Ex: MAIS PEDIDA"
                          className="h-10 w-full rounded-lg border border-subtle bg-surface px-3 text-base text-ink focus:border-crimson sm:text-xs"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-[11px] font-medium text-ink-secondary">
                          Duração (opcional)
                        </label>
                        <input
                          type="text"
                          value={item.durationLabel || ""}
                          onChange={(e) =>
                            updateItem(item.id, {
                              durationLabel: e.target.value.trim() || undefined,
                            })
                          }
                          placeholder="Ex: 35 min"
                          className="h-10 w-full rounded-lg border border-subtle bg-surface px-3 text-base text-ink focus:border-crimson sm:text-xs"
                        />
                      </div>
                    </div>

                    {/* Foto do Item (Upload compatível com Desktop, iPhone e Android + URL segura) */}
                    <div className="space-y-2 rounded-xl border border-subtle bg-surface p-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-[11px] font-semibold text-ink">
                          Foto do item (opcional)
                        </span>
                        <div className="flex items-center gap-1.5">
                          <input
                            ref={(el) => {
                              fileInputRefs.current[item.id] = el;
                            }}
                            type="file"
                            accept="image/png,image/jpeg,image/webp,image/*"
                            className="sr-only"
                            onChange={(e) => {
                              const file = e.target.files?.[0];
                              e.target.value = "";
                              void handleUploadPhoto(item.id, file);
                            }}
                          />
                          <button
                            type="button"
                            disabled={uploadingItemId === item.id}
                            onClick={() => fileInputRefs.current[item.id]?.click()}
                            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-subtle bg-canvas px-2.5 text-xs font-medium text-ink hover:border-crimson/50 disabled:opacity-50"
                          >
                            <ImagePlus className="h-3.5 w-3.5 text-crimson" />
                            {uploadingItemId === item.id ? "Otimizando…" : "Enviar foto"}
                          </button>
                          {item.imageUrl && (
                            <button
                              type="button"
                              onClick={() => updateItem(item.id, { imageUrl: null })}
                              className="inline-flex h-8 items-center gap-1 rounded-lg border border-danger-brand/40 bg-danger-brand/10 px-2 text-xs text-danger-brand"
                            >
                              <X className="h-3.5 w-3.5" />
                              Remover
                            </button>
                          )}
                        </div>
                      </div>

                      <input
                        type="url"
                        value={
                          item.imageUrl && !item.imageUrl.startsWith("data:")
                            ? item.imageUrl
                            : ""
                        }
                        onChange={(e) => {
                          const raw = e.target.value.trim();
                          if (!raw) {
                            updateItem(item.id, { imageUrl: null });
                          } else if (isSafePreviewImageUrl(raw)) {
                            updateItem(item.id, { imageUrl: raw });
                          }
                        }}
                        placeholder="Ou cole uma URL https:// de imagem…"
                        className="h-9 w-full rounded-lg border border-subtle bg-canvas px-3 text-base text-ink placeholder:text-ink-muted focus:border-crimson sm:text-xs"
                      />
                    </div>

                    {/* Variações (Tamanhos, Bordas, Combos de corte/barba) */}
                    <div className="space-y-2 rounded-xl border border-subtle bg-surface p-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-semibold text-ink">
                          Variações ({item.variations?.length ?? 0})
                        </span>
                        <button
                          type="button"
                          onClick={() => handleAddVariation(item)}
                          className="inline-flex h-7 items-center gap-1 rounded-lg border border-subtle bg-canvas px-2.5 text-[11px] font-semibold text-ink hover:border-crimson/50"
                        >
                          <Plus className="h-3 w-3 text-crimson" />
                          Adicionar variação
                        </button>
                      </div>

                      {(item.variations?.length ?? 0) === 0 ? (
                        <p className="text-[11px] text-ink-muted">
                          Ex.: Broto / Grande / Família, Borda Recheada, ou Corte + Barba.
                        </p>
                      ) : (
                        <div className="space-y-2">
                          {(item.variations ?? []).map((v) => (
                            <div
                              key={v.id}
                              className="grid grid-cols-1 gap-2 rounded-lg border border-subtle bg-canvas p-2 sm:grid-cols-12"
                            >
                              <input
                                type="text"
                                value={v.name}
                                onChange={(e) =>
                                  handleUpdateVariation(item, v.id, { name: e.target.value })
                                }
                                placeholder="Nome da variação"
                                aria-label="Nome da variação"
                                className="h-8 rounded-md border border-subtle bg-surface px-2 text-base text-ink sm:col-span-5 sm:text-xs"
                              />
                              <input
                                type="number"
                                step="1"
                                value={v.priceDelta ?? 0}
                                onChange={(e) =>
                                  handleUpdateVariation(item, v.id, {
                                    priceDelta: Number(e.target.value) || 0,
                                  })
                                }
                                placeholder="Diferença R$"
                                aria-label="Diferença de preço da variação"
                                title="Diferença em R$ sobre o preço base (pode ser 0, positivo ou negativo)"
                                className="h-8 rounded-md border border-subtle bg-surface px-2 font-mono text-base text-ink sm:col-span-3 sm:text-xs"
                              />
                              <input
                                type="text"
                                value={v.priceLabel || ""}
                                onChange={(e) =>
                                  handleUpdateVariation(item, v.id, { priceLabel: e.target.value })
                                }
                                placeholder="Ex: R$ 76,90"
                                aria-label="Rótulo do preço da variação"
                                className="h-8 rounded-md border border-subtle bg-surface px-2 font-mono text-base text-ink sm:col-span-3 sm:text-xs"
                              />
                              <button
                                type="button"
                                onClick={() => handleRemoveVariation(item, v.id)}
                                aria-label={`Remover variação ${v.name}`}
                                className="flex h-8 items-center justify-center rounded-md border border-subtle text-ink-secondary hover:border-danger-brand/40 hover:text-danger-brand sm:col-span-1"
                              >
                                <X className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Ações do rodapé do item */}
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      {item.isExample ? (
                        <button
                          type="button"
                          onClick={() => updateItem(item.id, { isExample: false })}
                          className="inline-flex h-8 items-center gap-1 rounded-lg border border-emerald-brand/40 bg-emerald-brand/10 px-2.5 text-xs font-semibold text-emerald-brand"
                        >
                          <Check className="h-3.5 w-3.5" />
                          Marcar item como revisado
                        </button>
                      ) : (
                        <span className="text-[11px] text-emerald-brand">
                          Item editado / confirmado
                        </span>
                      )}

                      {confirmingDelete ? (
                        <div className="flex items-center gap-1.5">
                          <span className="text-[11px] text-danger-brand">Excluir item?</span>
                          <button
                            type="button"
                            onClick={() => handleRemoveItem(item.id)}
                            className="h-8 rounded-lg bg-danger-brand px-3 text-xs font-semibold text-white"
                          >
                            Confirmar
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmRemoveItemId(null)}
                            className="h-8 rounded-lg border border-subtle px-2.5 text-xs text-ink-secondary"
                          >
                            Cancelar
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmRemoveItemId(item.id)}
                          className="inline-flex h-8 items-center gap-1 rounded-lg border border-danger-brand/35 bg-danger-brand/10 px-3 text-xs font-medium text-danger-brand hover:bg-danger-brand/20"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Excluir item
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
