"use client";

import React, { useMemo, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Bike,
  Calendar,
  Check,
  CheckCircle2,
  ChefHat,
  Clock,
  CreditCard,
  Edit3,
  ExternalLink,
  Flame,
  Info,
  LayoutGrid,
  MapPin,
  MessageCircle,
  Minus,
  Monitor,
  Package,
  Plus,
  Receipt,
  Scissors,
  Search,
  ShoppingBag,
  Smartphone,
  Sparkles,
  Store,
} from "lucide-react";
import { buildWhatsAppUrl, formatBRL } from "@/lib/constants";
import {
  formatCurrencyBRL,
  isLightHex,
  sanitizePreviewImageUrl,
  type SketchBlueprint,
  type SketchCatalogItem,
  type SketchItemVariation,
  type SketchLayoutVariant,
} from "@/lib/sketch-blueprint";

export type SketchScreenId =
  | "home"
  | "builder"
  | "cart"
  | "checkout"
  | "tracking"
  | "owner";

const SCREEN_TABS: Array<{ id: SketchScreenId; label: string; simulated?: boolean }> = [
  { id: "home", label: "1. Vitrine" },
  { id: "builder", label: "2. Montar", simulated: true },
  { id: "cart", label: "3. Carrinho", simulated: true },
  { id: "checkout", label: "4. Finalizar", simulated: true },
  { id: "tracking", label: "5. Acompanhar", simulated: true },
  { id: "owner", label: "6. Painel Loja", simulated: true },
];

type PaletteTokens = {
  pageBg: string;
  cardBg: string;
  mutedBg: string;
  textMain: string;
  textMuted: string;
  borderColor: string;
  primary: string;
  primaryText: string;
  secondary: string;
  secondaryText: string;
  darkPillBg: string;
  darkPillText: string;
  successBg: string;
  successText: string;
};

function derivePalette(bp: SketchBlueprint): PaletteTokens {
  const primary = bp.theme.primaryColor;
  const secondary = bp.theme.secondaryColor;
  const primaryText = isLightHex(primary) ? "#111114" : "#FFFFFF";
  const secondaryText = isLightHex(secondary) ? "#111114" : "#FFFFFF";
  const successBg = "#059669";
  const successText = "#FFFFFF";

  if (bp.theme.mode === "dark") {
    return {
      pageBg: "#0C0C10",
      cardBg: "#16161D",
      mutedBg: "#1F1F28",
      textMain: "#F8FAFC",
      textMuted: "#A1A1AA",
      borderColor: "#2A2A35",
      primary,
      primaryText,
      secondary,
      secondaryText,
      darkPillBg: primary,
      darkPillText: primaryText,
      successBg,
      successText,
    };
  }

  if (bp.theme.mode === "clean") {
    return {
      pageBg: "#F8FAFC",
      cardBg: "#FFFFFF",
      mutedBg: "#F1F5F9",
      textMain: "#0F172A",
      textMuted: "#64748B",
      borderColor: "#E2E8F0",
      primary,
      primaryText,
      secondary,
      secondaryText,
      darkPillBg: "#0F172A",
      darkPillText: "#FFFFFF",
      successBg,
      successText,
    };
  }

  return {
    pageBg: "#FFFDF5",
    cardBg: "#FFFFFF",
    mutedBg: "#F7F4EA",
    textMain: "#141416",
    textMuted: "#66666E",
    borderColor: "#ECE6D4",
    primary,
    primaryText,
    secondary,
    secondaryText,
    darkPillBg: "#141416",
    darkPillText: "#FFFFFF",
    successBg,
    successText,
  };
}

function resolveLayoutVariant(bp: SketchBlueprint): SketchLayoutVariant {
  if (bp.meta?.layoutVariant) return bp.meta.layoutVariant;
  if (bp.demandType === "DELIVERY") return "padrao_delivery";
  if (bp.demandType === "AGENDAMENTO") return "padrao_agendamento";
  if (bp.demandType === "INSTITUCIONAL") return "padrao_institucional";
  return "padrao_catalogo";
}

function getEffectiveItemPrice(
  item: SketchCatalogItem,
  selectedVar?: SketchItemVariation | null
): { label: string; value: number } {
  if (!selectedVar) {
    return {
      label: item.priceLabel || formatCurrencyBRL(item.priceValue),
      value: item.priceValue,
    };
  }
  const value = Math.max(0, item.priceValue + (selectedVar.priceDelta ?? 0));
  const label = selectedVar.priceLabel?.trim() || formatCurrencyBRL(value);
  return { label, value };
}

function ItemVisual({
  item,
  palette,
  variant,
  size = "square",
}: {
  item: SketchCatalogItem;
  palette: PaletteTokens;
  variant: SketchLayoutVariant;
  size?: "square" | "wide" | "tall";
}) {
  const safeImg = sanitizePreviewImageUrl(item.imageUrl);
  const isBarber = variant.startsWith("barbearia_");
  const isPizza = variant.startsWith("pizzaria_");

  const sizeClass =
    size === "wide"
      ? "h-32 w-full rounded-xl"
      : size === "tall"
        ? "h-24 w-full rounded-xl"
        : "h-14 w-14 shrink-0 rounded-xl";

  if (safeImg) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={safeImg}
        alt={item.name}
        className={`${sizeClass} object-cover`}
        style={{ backgroundColor: palette.mutedBg }}
      />
    );
  }

  return (
    <div
      className={`${sizeClass} flex flex-col items-center justify-center gap-1`}
      style={{
        backgroundColor: palette.mutedBg,
        color: palette.secondary,
      }}
    >
      {isBarber ? (
        <Scissors className="h-5 w-5 opacity-80" />
      ) : isPizza ? (
        <Flame className="h-5 w-5 opacity-80" />
      ) : (
        <Package className="h-5 w-5 opacity-80" />
      )}
      {size !== "square" && (
        <span className="text-[10px] font-medium opacity-70">Sem foto cadastrada</span>
      )}
    </div>
  );
}

type InteractiveState = {
  selectedUnit: string;
  setSelectedUnit: (v: string) => void;
  selectedCategory: string;
  setSelectedCategory: (v: string) => void;
  menuSearch: string;
  setMenuSearch: (v: string) => void;
  selectedVariations: Record<string, string>;
  setSelectedVariations: React.Dispatch<React.SetStateAction<Record<string, string>>>;
  quantities: number[];
  setQuantities: React.Dispatch<React.SetStateAction<number[]>>;
  boxCount: number;
  setBoxCount: React.Dispatch<React.SetStateAction<number>>;
  deliveryMode: number;
  setDeliveryMode: (v: number) => void;
  selectedDayIdx: number;
  setSelectedDayIdx: (v: number) => void;
  selectedTimeIdx: number;
  setSelectedTimeIdx: (v: number) => void;
  selectedPayIdx: number;
  setSelectedPayIdx: (v: number) => void;
  checkedOrderItems: Record<string, boolean>;
  setCheckedOrderItems: React.Dispatch<React.SetStateAction<Record<string, boolean>>>;
  acceptedOrders: Record<string, boolean>;
  setAcceptedOrders: React.Dispatch<React.SetStateAction<Record<string, boolean>>>;
  pickedCartItems: Array<{ id: string; name: string; variation?: string; price: number; qty: number }>;
  addToDemoCart: (item: SketchCatalogItem, variation?: SketchItemVariation | null) => void;
};

function useShowcaseState(bp: SketchBlueprint): InteractiveState {
  const [selectedUnit, setSelectedUnit] = useState(bp.units?.[0] || "");
  const [selectedCategory, setSelectedCategory] = useState("ALL");
  const [menuSearch, setMenuSearch] = useState("");
  const [selectedVariations, setSelectedVariations] = useState<Record<string, string>>({});
  const [quantities, setQuantities] = useState<number[]>(() =>
    bp.builder.options.map((o) => o.defaultQty)
  );
  const [boxCount, setBoxCount] = useState(1);
  const [deliveryMode, setDeliveryMode] = useState(0);
  const [selectedDayIdx, setSelectedDayIdx] = useState(
    Math.min(1, Math.max(0, bp.checkout.days.length - 1))
  );
  const [selectedTimeIdx, setSelectedTimeIdx] = useState(
    Math.min(2, Math.max(0, bp.checkout.timeSlots.length - 1))
  );
  const [selectedPayIdx, setSelectedPayIdx] = useState(0);
  const [checkedOrderItems, setCheckedOrderItems] = useState<Record<string, boolean>>({});
  const [acceptedOrders, setAcceptedOrders] = useState<Record<string, boolean>>({});
  const [pickedCartItems, setPickedCartItems] = useState<
    Array<{ id: string; name: string; variation?: string; price: number; qty: number }>
  >([]);

  React.useEffect(() => {
    setSelectedUnit(bp.units?.[0] || "");
    setSelectedCategory("ALL");
    setQuantities(bp.builder.options.map((o) => o.defaultQty));
    setSelectedDayIdx(Math.min(1, Math.max(0, bp.checkout.days.length - 1)));
    setSelectedTimeIdx(Math.min(2, Math.max(0, bp.checkout.timeSlots.length - 1)));
  }, [bp.businessName, bp.demandType, bp.builder.options.length, bp.checkout.days.length, bp.checkout.timeSlots.length, bp.units]);

  const addToDemoCart = (item: SketchCatalogItem, variation?: SketchItemVariation | null) => {
    const eff = getEffectiveItemPrice(item, variation);
    const key = `${item.id}::${variation?.id || "base"}`;
    setPickedCartItems((prev) => {
      const existing = prev.find((p) => p.id === key);
      if (existing) {
        return prev.map((p) => (p.id === key ? { ...p, qty: p.qty + 1 } : p));
      }
      return [
        ...prev,
        { id: key, name: item.name, variation: variation?.name, price: eff.value, qty: 1 },
      ];
    });
  };

  return {
    selectedUnit,
    setSelectedUnit,
    selectedCategory,
    setSelectedCategory,
    menuSearch,
    setMenuSearch,
    selectedVariations,
    setSelectedVariations,
    quantities,
    setQuantities,
    boxCount,
    setBoxCount,
    deliveryMode,
    setDeliveryMode,
    selectedDayIdx,
    setSelectedDayIdx,
    selectedTimeIdx,
    setSelectedTimeIdx,
    selectedPayIdx,
    setSelectedPayIdx,
    checkedOrderItems,
    setCheckedOrderItems,
    acceptedOrders,
    setAcceptedOrders,
    pickedCartItems,
    addToDemoCart,
  };
}

function CatalogCardByComposition({
  item,
  palette,
  variant,
  selectedVariationId,
  onSelectVariation,
  onPrimaryAction,
  editorMode,
  isSelected,
  onEditItem,
}: {
  item: SketchCatalogItem;
  palette: PaletteTokens;
  variant: SketchLayoutVariant;
  selectedVariationId?: string;
  onSelectVariation: (varId: string) => void;
  onPrimaryAction: (variation?: SketchItemVariation | null) => void;
  editorMode?: boolean;
  isSelected?: boolean;
  onEditItem?: (itemId: string) => void;
}) {
  const variations = item.variations ?? [];
  const activeVar =
    variations.find((v) => v.id === selectedVariationId) ?? variations[0] ?? null;
  const effectivePrice = getEffectiveItemPrice(item, activeVar);

  const variationChips =
    variations.length > 0 ? (
      <div className="mt-2 flex flex-wrap gap-1">
        {variations.map((v) => {
          const active = activeVar?.id === v.id;
          return (
            <button
              key={v.id}
              type="button"
              onClick={() => onSelectVariation(v.id)}
              className="rounded-md border px-2 py-0.5 text-[10px] font-semibold transition-colors"
              style={
                active
                  ? {
                      backgroundColor: palette.primary,
                      color: palette.primaryText,
                      borderColor: palette.primary,
                    }
                  : {
                      backgroundColor: palette.mutedBg,
                      color: palette.textMain,
                      borderColor: palette.borderColor,
                    }
              }
            >
              {v.name}
            </button>
          );
        })}
      </div>
    ) : null;

  const examplePill = item.isExample ? (
    <span
      className="rounded px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide"
      style={{
        backgroundColor: "rgba(217, 119, 6, 0.16)",
        color: palette.pageBg === "#0C0C10" ? "#FBBF24" : "#B45309",
      }}
    >
      Exemplo
    </span>
  ) : null;

  const editButton =
    editorMode && onEditItem ? (
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onEditItem(item.id);
        }}
        className="inline-flex h-6 items-center gap-1 rounded-md border px-1.5 text-[10px] font-semibold"
        style={{
          borderColor: palette.borderColor,
          backgroundColor: palette.mutedBg,
          color: palette.textMain,
        }}
      >
        <Edit3 className="h-2.5 w-2.5" />
        Editar
      </button>
    ) : null;

  // COMPOSIÇÃO 1 (Pizzaria Editorial) & COMPOSIÇÃO 6 (Barbearia Studio Lookbook): foto larga no topo + leitura editorial
  if (variant === "pizzaria_editorial" || variant === "barbearia_studio") {
    return (
      <article
        className="overflow-hidden rounded-2xl border transition-all"
        style={{
          backgroundColor: palette.cardBg,
          borderColor: isSelected ? palette.primary : palette.borderColor,
          boxShadow: isSelected ? `0 0 0 2px ${palette.primary}44` : undefined,
        }}
      >
        <div className="relative">
          <ItemVisual item={item} palette={palette} variant={variant} size="wide" />
          <div className="absolute left-2.5 top-2.5 flex flex-wrap gap-1">
            {item.badge && (
              <span
                className="rounded-full px-2 py-0.5 text-[9px] font-extrabold uppercase tracking-wide"
                style={{
                  backgroundColor: palette.primary,
                  color: palette.primaryText,
                }}
              >
                {item.badge}
              </span>
            )}
            {examplePill}
          </div>
          {item.durationLabel && (
            <span
              className="absolute bottom-2 right-2 rounded-full px-2 py-0.5 font-mono text-[10px] font-bold"
              style={{
                backgroundColor: palette.darkPillBg,
                color: palette.darkPillText,
              }}
            >
              {item.durationLabel}
            </span>
          )}
        </div>
        <div className="p-3.5">
          <div className="flex items-start justify-between gap-2">
            <h4 className="text-xs font-extrabold leading-snug">{item.name}</h4>
            {editButton}
          </div>
          <p className="mt-1 text-[11px] leading-relaxed" style={{ color: palette.textMuted }}>
            {item.description}
          </p>
          {variationChips}
          <div
            className="mt-3 flex items-center justify-between gap-2 border-t pt-2.5"
            style={{ borderColor: palette.borderColor }}
          >
            <div>
              <div className="text-[9px] uppercase tracking-wide opacity-65">Valor</div>
              <span className="font-mono text-sm font-black tabular-nums">
                {effectivePrice.label}
              </span>
            </div>
            <button
              type="button"
              onClick={() => onPrimaryAction(activeVar)}
              className="inline-flex h-8 items-center rounded-xl px-3.5 text-[11px] font-bold"
              style={{
                backgroundColor: palette.secondary,
                color: palette.secondaryText,
              }}
            >
              {item.actionLabel}
            </button>
          </div>
        </div>
      </article>
    );
  }

  // COMPOSIÇÃO 3 (Pizzaria Noturna Premium): cartão escuro em grade com destaque visual
  if (variant === "pizzaria_noite") {
    return (
      <article
        className="flex flex-col justify-between overflow-hidden rounded-2xl border p-3"
        style={{
          backgroundColor: palette.cardBg,
          borderColor: isSelected ? palette.primary : palette.borderColor,
        }}
      >
        <div>
          <ItemVisual item={item} palette={palette} variant={variant} size="tall" />
          <div className="mt-2 flex flex-wrap items-center justify-between gap-1">
            <div className="flex flex-wrap gap-1">
              {item.badge && (
                <span
                  className="rounded px-1.5 py-0.5 text-[9px] font-extrabold"
                  style={{ backgroundColor: palette.primary, color: palette.primaryText }}
                >
                  {item.badge}
                </span>
              )}
              {examplePill}
            </div>
            {editButton}
          </div>
          <h4 className="mt-1.5 text-xs font-extrabold leading-snug">{item.name}</h4>
          <p className="mt-1 line-clamp-2 text-[10px] leading-snug" style={{ color: palette.textMuted }}>
            {item.description}
          </p>
          {variationChips}
        </div>
        <div className="mt-2.5 flex items-center justify-between gap-2 pt-2">
          <span
            className="font-mono text-xs font-black tabular-nums"
            style={{ color: palette.primary }}
          >
            {effectivePrice.label}
          </span>
          <button
            type="button"
            onClick={() => onPrimaryAction(activeVar)}
            className="inline-flex h-7 items-center rounded-lg px-2.5 text-[10px] font-bold"
            style={{
              backgroundColor: palette.secondary,
              color: palette.secondaryText,
            }}
          >
            {item.actionLabel}
          </button>
        </div>
      </article>
    );
  }

  // COMPOSIÇÃO 4 (Barbearia Clube Clássico Dark): formato menu clássico com linha + duração + preço
  if (variant === "barbearia_clube") {
    return (
      <article
        className="rounded-xl border p-3.5"
        style={{
          backgroundColor: palette.cardBg,
          borderColor: isSelected ? palette.primary : palette.borderColor,
          borderLeftWidth: "3px",
          borderLeftColor: palette.primary,
        }}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <h4 className="text-xs font-extrabold tracking-tight">{item.name}</h4>
              {item.durationLabel && (
                <span
                  className="inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 font-mono text-[10px]"
                  style={{ backgroundColor: palette.mutedBg, color: palette.textMuted }}
                >
                  <Clock className="h-2.5 w-2.5" />
                  {item.durationLabel}
                </span>
              )}
              {examplePill}
            </div>
            <p className="mt-1 text-[11px] leading-snug" style={{ color: palette.textMuted }}>
              {item.description}
            </p>
          </div>
          <div className="flex shrink-0 flex-col items-end gap-1">
            <span
              className="font-mono text-xs font-black tabular-nums"
              style={{ color: palette.primary }}
            >
              {effectivePrice.label}
            </span>
            {editButton}
          </div>
        </div>
        {variationChips}
        <div className="mt-2.5 flex items-center justify-between gap-2">
          <span className="text-[10px]" style={{ color: palette.textMuted }}>
            {item.badge || item.category}
          </span>
          <button
            type="button"
            onClick={() => onPrimaryAction(activeVar)}
            className="inline-flex h-7 items-center rounded-lg px-3 text-[10px] font-bold"
            style={{
              backgroundColor: palette.primary,
              color: palette.primaryText,
            }}
          >
            {item.actionLabel}
          </button>
        </div>
      </article>
    );
  }

  // COMPOSIÇÃO 5 (Barbearia Agenda Expressa Clean): minimalista e direto ao agendamento
  if (variant === "barbearia_agenda") {
    return (
      <article
        className="flex items-center justify-between gap-3 rounded-xl border p-3"
        style={{
          backgroundColor: palette.cardBg,
          borderColor: isSelected ? palette.secondary : palette.borderColor,
        }}
      >
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <h4 className="text-xs font-bold leading-snug">{item.name}</h4>
            {item.durationLabel && (
              <span
                className="rounded-full px-2 py-0.5 font-mono text-[10px] font-semibold"
                style={{ backgroundColor: palette.mutedBg, color: palette.textMuted }}
              >
                {item.durationLabel}
              </span>
            )}
            {examplePill}
            {editButton}
          </div>
          <p className="mt-0.5 text-[11px] leading-snug" style={{ color: palette.textMuted }}>
            {item.description}
          </p>
          {variationChips}
          <div className="mt-2 font-mono text-xs font-extrabold tabular-nums">
            {effectivePrice.label}
          </div>
        </div>
        <button
          type="button"
          onClick={() => onPrimaryAction(activeVar)}
          className="inline-flex h-9 shrink-0 items-center rounded-xl px-3 text-[11px] font-bold"
          style={{
            backgroundColor: palette.secondary,
            color: palette.secondaryText,
          }}
        >
          Reservar
        </button>
      </article>
    );
  }

  // COMPOSIÇÃO 2 (Pizzaria Balcão Rápido) & Padrão Delivery/Catálogo: lista densa estilo app com miniatura à direita
  return (
    <article
      className="rounded-2xl border p-3"
      style={{
        backgroundColor: palette.cardBg,
        borderColor: isSelected ? palette.primary : palette.borderColor,
      }}
    >
      <div className="mb-1.5 flex flex-wrap items-center justify-between gap-1">
        <div className="flex flex-wrap items-center gap-1">
          {item.badge && (
            <span
              className="inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-extrabold"
              style={{
                backgroundColor: palette.primary,
                color: palette.primaryText,
              }}
            >
              {item.badge}
            </span>
          )}
          {examplePill}
        </div>
        {editButton}
      </div>
      <div className="flex items-start justify-between gap-2.5">
        <div className="min-w-0 flex-1">
          <div className="text-xs font-extrabold leading-snug">{item.name}</div>
          <p className="mt-0.5 text-[11px] leading-snug" style={{ color: palette.textMuted }}>
            {item.description}
          </p>
        </div>
        <ItemVisual item={item} palette={palette} variant={variant} size="square" />
      </div>
      {variationChips}
      <div className="mt-2.5 flex items-center justify-between gap-2">
        <span className="font-mono text-xs font-extrabold tabular-nums">
          {effectivePrice.label}
        </span>
        <button
          type="button"
          onClick={() => onPrimaryAction(activeVar)}
          className="inline-flex h-7 items-center rounded-full px-3 text-[10px] font-bold"
          style={{
            backgroundColor: palette.secondary,
            color: palette.secondaryText,
          }}
        >
          {item.actionLabel}
        </button>
      </div>
    </article>
  );
}

type ScreenViewProps = {
  bp: SketchBlueprint;
  palette: PaletteTokens;
  screen: SketchScreenId;
  state: InteractiveState;
  onNavigate?: (next: SketchScreenId) => void;
  interactive?: boolean;
  editorMode?: boolean;
  selectedItemId?: string | null;
  onEditItem?: (itemId: string) => void;
  onEditSection?: (section: "identity" | "hero" | "catalog" | "checkout") => void;
};

function PhoneScreenContent({
  bp,
  palette,
  screen,
  state,
  onNavigate,
  interactive = true,
  editorMode = false,
  selectedItemId,
  onEditItem,
  onEditSection,
}: ScreenViewProps) {
  const variant = resolveLayoutVariant(bp);
  const go = (next: SketchScreenId) => {
    if (interactive && onNavigate) onNavigate(next);
  };

  const totalBuilderUnits = useMemo(
    () => state.quantities.reduce((acc, q) => acc + q, 0),
    [state.quantities]
  );

  const pickedSubtotal = state.pickedCartItems.reduce(
    (sum, item) => sum + item.price * item.qty,
    0
  );
  const subtotal =
    pickedSubtotal > 0 ? pickedSubtotal : bp.builder.summaryPriceValue * state.boxCount;
  const fee = state.deliveryMode === 0 ? bp.checkout.feeValue : 0;
  const grandTotal = subtotal + fee;
  const cartBadgeCount =
    state.pickedCartItems.reduce((sum, i) => sum + i.qty, 0) || state.boxCount;

  const visibleCatalog = useMemo(() => {
    const q = state.menuSearch.trim().toLowerCase();
    return bp.catalogItems.filter((item) => {
      const catOk =
        state.selectedCategory === "ALL" ||
        item.category.toLowerCase() === state.selectedCategory.toLowerCase();
      const searchOk =
        !q ||
        item.name.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q);
      return catOk && searchOk;
    });
  }, [bp.catalogItems, state.menuSearch, state.selectedCategory]);

  const featuredCombos = useMemo(
    () => bp.catalogItems.filter((i) => i.badge || /combo|kit/i.test(i.category + " " + i.name)),
    [bp.catalogItems]
  );

  const waLink = buildWhatsAppUrl(
    bp.phone,
    `Olá ${bp.businessName}! Vi a prévia do seu site/app e gostaria de falar com vocês.`
  );

  const initials = bp.businessName
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() || "")
    .join("");

  return (
    <div
      className="flex h-full flex-col overflow-hidden text-left"
      style={{ backgroundColor: palette.pageBg, color: palette.textMain }}
    >
      {/* HEADER DO APP */}
      <div
        className="shrink-0 px-4 pb-3 pt-3.5"
        style={
          variant === "barbearia_agenda" || variant === "pizzaria_noite"
            ? {
                backgroundColor: palette.cardBg,
                color: palette.textMain,
                borderBottom: `1px solid ${palette.borderColor}`,
              }
            : { backgroundColor: palette.primary, color: palette.primaryText }
        }
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2.5">
            {screen === "home" ? (
              <div
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-xs font-extrabold"
                style={
                  variant === "barbearia_agenda" || variant === "pizzaria_noite"
                    ? { backgroundColor: palette.primary, color: palette.primaryText }
                    : { backgroundColor: palette.cardBg, color: palette.textMain }
                }
              >
                {initials || "WS"}
              </div>
            ) : (
              <button
                type="button"
                onClick={() => go("home")}
                aria-label="Voltar ao início"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full"
                style={{
                  backgroundColor: palette.cardBg,
                  color: palette.textMain,
                }}
              >
                <ArrowLeft className="h-4 w-4" />
              </button>
            )}

            <div className="min-w-0">
              <div className="truncate text-xs font-extrabold tracking-tight">
                {screen === "home"
                  ? bp.businessName
                  : screen === "builder"
                    ? bp.builder.title
                    : screen === "cart"
                      ? bp.cart.title
                      : screen === "checkout"
                        ? bp.checkout.title
                        : screen === "tracking"
                          ? "ACOMPANHAMENTO (DEMO)"
                          : bp.ownerPanel.title}
              </div>
              <div className="flex items-center gap-1 truncate text-[10px] opacity-85">
                <MapPin className="h-3 w-3 shrink-0" />
                <span className="truncate">
                  {bp.neighborhood ? `${bp.neighborhood} • ` : ""}
                  {bp.city}
                </span>
              </div>
            </div>
          </div>

          {screen === "home" ? (
            <button
              type="button"
              onClick={() => go("cart")}
              className="inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-[10px] font-bold"
              style={{
                backgroundColor: palette.darkPillBg,
                color: palette.darkPillText,
              }}
            >
              <ShoppingBag className="h-3 w-3" />
              <span>{cartBadgeCount}</span>
            </button>
          ) : (
            <span
              className="rounded-full px-2 py-0.5 text-[9px] font-bold uppercase"
              style={{
                backgroundColor: palette.darkPillBg,
                color: palette.darkPillText,
              }}
            >
              Demo
            </span>
          )}
        </div>

        {/* Expediente visível no topo */}
        {screen === "home" && bp.meta?.businessHours && (
          <div className="mt-2 flex items-center justify-between gap-2 text-[10px] opacity-90">
            <span className="flex items-center gap-1 truncate">
              <Clock className="h-3 w-3 shrink-0" />
              <span className="truncate">{bp.meta.businessHours}</span>
            </span>
            <span className="shrink-0 font-bold">{bp.statusLabel}</span>
          </div>
        )}

        {/* Seletor de unidade na Home (se houver e não for clean minimalista) */}
        {screen === "home" && bp.units && bp.units.length > 1 && variant !== "barbearia_agenda" && (
          <div
            className="mt-2.5 grid grid-cols-2 gap-1 rounded-full p-1"
            style={{ backgroundColor: "rgba(0,0,0,0.12)" }}
          >
            {bp.units.slice(0, 2).map((u) => {
              const active = state.selectedUnit === u;
              return (
                <button
                  key={u}
                  type="button"
                  onClick={() => state.setSelectedUnit(u)}
                  className="flex h-7 items-center justify-center gap-1 rounded-full text-[10px] font-bold transition-colors"
                  style={
                    active
                      ? { backgroundColor: palette.darkPillBg, color: palette.darkPillText }
                      : { color: variant === "pizzaria_noite" ? palette.textMain : palette.primaryText }
                  }
                >
                  {active && <Check className="h-3 w-3" />}
                  <span className="truncate">{u}</span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* CONTEÚDO ROLÁVEL DA TELA */}
      <div className="flex-1 space-y-3 overflow-y-auto p-3.5">
        {/* TELA 1: VITRINE / CARDÁPIO */}
        {screen === "home" && (
          <>
            {/* HERO ADAPTADO À COMPOSIÇÃO VISUAL */}
            {variant === "barbearia_agenda" ? (
              <div
                className="rounded-2xl border p-3.5"
                style={{ backgroundColor: palette.cardBg, borderColor: palette.borderColor }}
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className="rounded-full px-2 py-0.5 text-[10px] font-bold"
                    style={{ backgroundColor: palette.mutedBg, color: palette.secondary }}
                  >
                    {bp.hero.badge}
                  </span>
                  {editorMode && onEditSection && (
                    <button
                      type="button"
                      onClick={() => onEditSection("hero")}
                      className="text-[10px] font-semibold underline opacity-75"
                    >
                      Editar capa
                    </button>
                  )}
                </div>
                <h3 className="mt-2 text-base font-black leading-tight">
                  {bp.hero.headline}{" "}
                  <span style={{ color: palette.secondary }}>{bp.hero.highlight}</span>
                </h3>
                <p className="mt-1 text-[11px]" style={{ color: palette.textMuted }}>
                  {bp.hero.subtitle}
                </p>
                {/* Faixa de horários expressos exclusiva desta composição */}
                <div className="mt-3">
                  <div className="mb-1.5 text-[10px] font-bold uppercase tracking-wide opacity-70">
                    Próximos horários (simulação)
                  </div>
                  <div className="flex gap-1.5 overflow-x-auto pb-0.5">
                    {bp.checkout.timeSlots.slice(0, 5).map((slot, idx) => (
                      <button
                        key={slot}
                        type="button"
                        onClick={() => {
                          state.setSelectedTimeIdx(idx);
                          go("checkout");
                        }}
                        className="h-7 shrink-0 rounded-lg border px-2.5 font-mono text-[10px] font-bold"
                        style={{
                          borderColor: palette.secondary,
                          color: palette.secondary,
                          backgroundColor: palette.mutedBg,
                        }}
                      >
                        {slot}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            ) : variant === "pizzaria_noite" || variant === "barbearia_studio" ? (
              <div
                className="relative overflow-hidden rounded-2xl border p-4"
                style={{
                  backgroundColor: palette.cardBg,
                  borderColor: `${palette.primary}66`,
                  borderLeftWidth: variant === "barbearia_studio" ? "4px" : "1px",
                  borderLeftColor: palette.primary,
                }}
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-bold"
                    style={{ backgroundColor: palette.primary, color: palette.primaryText }}
                  >
                    <Sparkles className="h-2.5 w-2.5" />
                    {bp.hero.badge}
                  </span>
                  <span className="font-mono text-[10px] font-bold" style={{ color: palette.primary }}>
                    {bp.etaBadge}
                  </span>
                </div>
                <h3 className="mt-3 text-xl font-black uppercase leading-none tracking-tight">
                  {bp.hero.headline}{" "}
                  <span style={{ color: palette.primary }}>{bp.hero.highlight}</span>
                </h3>
                <p className="mt-1.5 text-[11px] leading-snug" style={{ color: palette.textMuted }}>
                  {bp.hero.subtitle}
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => go("builder")}
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg px-3.5 text-[11px] font-bold"
                    style={{ backgroundColor: palette.primary, color: palette.primaryText }}
                  >
                    {bp.hero.ctaLabel}
                    <ArrowRight className="h-3 w-3" />
                  </button>
                  <a
                    href={waLink}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex h-8 items-center gap-1 rounded-lg border px-3 text-[11px] font-bold"
                    style={{ borderColor: palette.borderColor, color: palette.textMain }}
                  >
                    <MessageCircle className="h-3 w-3" style={{ color: palette.successBg }} />
                    WhatsApp real
                  </a>
                </div>
              </div>
            ) : (
              <div
                className="rounded-2xl p-4"
                style={{
                  backgroundColor: palette.primary,
                  color: palette.primaryText,
                }}
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-bold"
                    style={{
                      backgroundColor: palette.secondary,
                      color: palette.secondaryText,
                    }}
                  >
                    <Sparkles className="h-2.5 w-2.5" />
                    {bp.hero.badge}
                  </span>
                  <span className="text-[10px] font-bold opacity-85">{bp.etaBadge}</span>
                </div>

                <h3 className="mt-2.5 text-lg font-black uppercase leading-tight tracking-tight">
                  {bp.hero.headline}{" "}
                  <span
                    style={{
                      color: bp.theme.mode === "dark" ? palette.primaryText : palette.secondary,
                    }}
                  >
                    {bp.hero.highlight}
                  </span>
                </h3>
                <p className="mt-1 text-[11px] leading-snug opacity-90">{bp.hero.subtitle}</p>

                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => go("builder")}
                    className="inline-flex h-8 items-center gap-1.5 rounded-full px-3.5 text-[11px] font-bold"
                    style={{
                      backgroundColor: palette.darkPillBg,
                      color: palette.darkPillText,
                    }}
                  >
                    {bp.hero.ctaLabel}
                    <ArrowRight className="h-3 w-3" />
                  </button>
                  {editorMode && onEditSection && (
                    <button
                      type="button"
                      onClick={() => onEditSection("hero")}
                      className="inline-flex h-8 items-center gap-1 rounded-full px-2.5 text-[10px] font-bold underline"
                    >
                      Editar capa
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* FAIXA DE COMBOS EXCLUSIVA PARA BALCÃO RÁPIDO (pizzaria_expresso) */}
            {variant === "pizzaria_expresso" && featuredCombos.length > 0 && (
              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <span className="text-[10px] font-extrabold uppercase tracking-wide" style={{ color: palette.secondary }}>
                    Destaques & Combos rápidos
                  </span>
                </div>
                <div className="flex gap-2 overflow-x-auto pb-1">
                  {featuredCombos.slice(0, 4).map((combo) => (
                    <button
                      key={combo.id}
                      type="button"
                      onClick={() => {
                        state.addToDemoCart(combo, combo.variations?.[0]);
                        go("cart");
                      }}
                      className="w-44 shrink-0 rounded-xl border p-2.5 text-left"
                      style={{
                        backgroundColor: palette.cardBg,
                        borderColor: palette.borderColor,
                      }}
                    >
                      <div className="truncate text-[11px] font-extrabold">{combo.name}</div>
                      <div className="mt-1 font-mono text-xs font-black" style={{ color: palette.secondary }}>
                        {combo.priceLabel}
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* BUSCA RÁPIDA FUNCIONAL NO CARDÁPIO */}
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2"
                style={{ color: palette.textMuted }}
              />
              <input
                type="search"
                value={state.menuSearch}
                onChange={(e) => state.setMenuSearch(e.target.value)}
                placeholder="Filtrar itens do catálogo…"
                aria-label="Filtrar itens da prévia"
                className="h-8 w-full rounded-xl border pl-8 pr-3 text-[11px]"
                style={{
                  backgroundColor: palette.cardBg,
                  borderColor: palette.borderColor,
                  color: palette.textMain,
                }}
              />
            </div>

            {/* PILLS DE CATEGORIAS */}
            <div className="flex gap-1.5 overflow-x-auto pb-0.5">
              <button
                type="button"
                onClick={() => state.setSelectedCategory("ALL")}
                className="h-7 shrink-0 rounded-full border px-3 text-[10px] font-bold transition-colors"
                style={
                  state.selectedCategory === "ALL"
                    ? {
                        backgroundColor: palette.darkPillBg,
                        color: palette.darkPillText,
                        borderColor: palette.darkPillBg,
                      }
                    : {
                        backgroundColor: palette.cardBg,
                        color: palette.textMain,
                        borderColor: palette.borderColor,
                      }
                }
              >
                Todos ({bp.catalogItems.length})
              </button>
              {bp.categories.map((cat) => {
                const active = state.selectedCategory === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => state.setSelectedCategory(cat)}
                    className="h-7 shrink-0 rounded-full border px-3 text-[10px] font-bold transition-colors"
                    style={
                      active
                        ? {
                            backgroundColor: palette.darkPillBg,
                            color: palette.darkPillText,
                            borderColor: palette.darkPillBg,
                          }
                        : {
                            backgroundColor: palette.cardBg,
                            color: palette.textMain,
                            borderColor: palette.borderColor,
                          }
                    }
                  >
                    {cat}
                  </button>
                );
              })}
            </div>

            {/* CABEÇALHO DA SEÇÃO */}
            <div className="flex items-center justify-between pt-0.5">
              <div>
                <div className="text-[10px] font-bold" style={{ color: palette.secondary }}>
                  {bp.catalogSectionEyebrow}
                </div>
                <div className="text-sm font-black tracking-tight">
                  {state.selectedCategory === "ALL" ? "Catálogo completo" : state.selectedCategory}
                </div>
              </div>
              {editorMode && onEditSection && (
                <button
                  type="button"
                  onClick={() => onEditSection("catalog")}
                  className="text-[10px] font-semibold underline"
                  style={{ color: palette.secondary }}
                >
                  Editar itens
                </button>
              )}
            </div>

            {/* GRADE / LISTA DE PRODUTOS OU SERVIÇOS */}
            {visibleCatalog.length === 0 ? (
              <div
                className="rounded-xl border p-4 text-center text-[11px]"
                style={{
                  backgroundColor: palette.cardBg,
                  borderColor: palette.borderColor,
                  color: palette.textMuted,
                }}
              >
                Nenhum item encontrado neste filtro.
              </div>
            ) : (
              <div
                className={
                  variant === "pizzaria_noite"
                    ? "grid grid-cols-2 gap-2"
                    : "space-y-2.5"
                }
              >
                {visibleCatalog.map((item) => (
                  <CatalogCardByComposition
                    key={item.id}
                    item={item}
                    palette={palette}
                    variant={variant}
                    selectedVariationId={state.selectedVariations[item.id]}
                    onSelectVariation={(vid) =>
                      state.setSelectedVariations((prev) => ({ ...prev, [item.id]: vid }))
                    }
                    onPrimaryAction={(chosenVar) => {
                      state.addToDemoCart(item, chosenVar);
                      go("cart");
                    }}
                    editorMode={editorMode}
                    isSelected={selectedItemId === item.id}
                    onEditItem={onEditItem}
                  />
                ))}
              </div>
            )}

            {/* AÇÃO REAL DE WHATSAPP + CARRINHO DEMONSTRATIVO */}
            <div className="space-y-2 pt-1">
              <a
                href={waLink}
                target="_blank"
                rel="noopener noreferrer"
                className="flex w-full items-center justify-between rounded-2xl px-3.5 py-2.5"
                style={{
                  backgroundColor: palette.successBg,
                  color: palette.successText,
                }}
              >
                <div className="flex items-center gap-2">
                  <MessageCircle className="h-4 w-4 shrink-0" />
                  <div>
                    <div className="text-[11px] font-bold">Chamar no WhatsApp (ação real)</div>
                    <div className="text-[9px] opacity-90">{bp.businessName}</div>
                  </div>
                </div>
                <ExternalLink className="h-3.5 w-3.5 shrink-0" />
              </a>

              <button
                type="button"
                onClick={() => go("cart")}
                className="flex w-full items-center justify-between rounded-2xl px-3.5 py-2.5"
                style={{
                  backgroundColor: palette.darkPillBg,
                  color: palette.darkPillText,
                }}
              >
                <div className="flex items-center gap-2.5">
                  <span
                    className="flex h-7 w-7 items-center justify-center rounded-lg"
                    style={{
                      backgroundColor: palette.primary,
                      color: palette.primaryText,
                    }}
                  >
                    <ShoppingBag className="h-3.5 w-3.5" />
                  </span>
                  <div className="text-left">
                    <div className="text-[11px] font-bold">Ver resumo (demonstração)</div>
                    <div className="text-[10px] opacity-80">
                      {cartBadgeCount} item(ns) • {formatBRL(subtotal)}
                    </div>
                  </div>
                </div>
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </>
        )}

        {/* TELA 2: CONFIGURADOR / MONTE SEU PEDIDO */}
        {screen === "builder" && (
          <>
            <div
              className="rounded-xl border px-3 py-2 text-[10px] font-semibold"
              style={{
                backgroundColor: palette.mutedBg,
                borderColor: palette.borderColor,
                color: palette.textMuted,
              }}
            >
              Demonstração interativa: escolhas aqui ilustram o fluxo e não enviam pedido real.
            </div>
            <div
              className="rounded-2xl border p-3.5"
              style={{ backgroundColor: palette.cardBg, borderColor: palette.borderColor }}
            >
              <div className="text-[10px] font-bold" style={{ color: palette.secondary }}>
                {bp.builder.eyebrow}
              </div>
              <div className="mt-0.5 text-sm font-black">{bp.builder.title}</div>
              <p className="mt-1 text-[11px]" style={{ color: palette.textMuted }}>
                {bp.builder.subtitle}
              </p>
              <div className="mt-2 font-mono text-sm font-black tabular-nums">
                {bp.builder.summaryPriceLabel}
              </div>
            </div>

            <div
              className="rounded-2xl border p-3.5"
              style={{ backgroundColor: palette.cardBg, borderColor: palette.borderColor }}
            >
              <div className="mb-2.5 flex items-center justify-between gap-2">
                <span className="text-xs font-extrabold">Escolha as opções</span>
                <span
                  className="rounded-full px-2.5 py-0.5 font-mono text-[10px] font-bold tabular-nums"
                  style={{ backgroundColor: palette.primary, color: palette.primaryText }}
                >
                  {bp.builder.targetTotal > 0
                    ? `${totalBuilderUnits} de ${bp.builder.targetTotal}`
                    : `${totalBuilderUnits} ${bp.builder.unitLabel}`}
                </span>
              </div>

              <div className="divide-y" style={{ borderColor: palette.borderColor }}>
                {bp.builder.options.map((opt, idx) => (
                  <div
                    key={opt.name}
                    className="flex items-center justify-between gap-2 py-2.5 first:pt-0 last:pb-0"
                    style={{ borderColor: palette.borderColor }}
                  >
                    <div className="min-w-0">
                      <div className="truncate text-xs font-bold">{opt.name}</div>
                      <div className="truncate text-[10px]" style={{ color: palette.textMuted }}>
                        {opt.detail}
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <button
                        type="button"
                        aria-label={`Diminuir ${opt.name}`}
                        onClick={() =>
                          state.setQuantities((prev) =>
                            prev.map((q, i) => (i === idx ? Math.max(0, q - opt.step) : q))
                          )
                        }
                        className="flex h-7 w-7 items-center justify-center rounded-full border"
                        style={{
                          backgroundColor: palette.mutedBg,
                          borderColor: palette.borderColor,
                        }}
                      >
                        <Minus className="h-3 w-3" />
                      </button>
                      <span className="w-6 text-center font-mono text-xs font-bold tabular-nums">
                        {state.quantities[idx] ?? 0}
                      </span>
                      <button
                        type="button"
                        aria-label={`Aumentar ${opt.name}`}
                        onClick={() =>
                          state.setQuantities((prev) =>
                            prev.map((q, i) => (i === idx ? q + opt.step : q))
                          )
                        }
                        className="flex h-7 w-7 items-center justify-center rounded-full"
                        style={{ backgroundColor: palette.primary, color: palette.primaryText }}
                      >
                        <Plus className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {bp.builder.bonusItem && (
              <div
                className="flex items-center justify-between rounded-xl border px-3 py-2.5 text-[11px] font-semibold"
                style={{ backgroundColor: palette.cardBg, borderColor: palette.borderColor }}
              >
                <span className="flex items-center gap-1.5">
                  <Check className="h-3.5 w-3.5" style={{ color: palette.secondary }} />
                  {bp.builder.bonusItem}
                </span>
              </div>
            )}

            <button
              type="button"
              onClick={() => go("cart")}
              className="flex h-11 w-full items-center justify-between rounded-2xl px-4 text-xs font-bold"
              style={{ backgroundColor: palette.secondary, color: palette.secondaryText }}
            >
              <span className="flex items-center gap-2">
                <ShoppingBag className="h-4 w-4" />
                {bp.builder.ctaLabel}
              </span>
              <span className="font-mono tabular-nums">{bp.builder.summaryPriceLabel}</span>
            </button>
          </>
        )}

        {/* TELA 3: CARRINHO / RESUMO */}
        {screen === "cart" && (
          <>
            <div
              className="rounded-xl border px-3 py-2 text-[10px] font-semibold"
              style={{
                backgroundColor: palette.mutedBg,
                borderColor: palette.borderColor,
                color: palette.textMuted,
              }}
            >
              Carrinho demonstrativo — nenhuma cobrança é realizada nesta prévia.
            </div>
            <div
              className="rounded-2xl border p-3.5"
              style={{ backgroundColor: palette.cardBg, borderColor: palette.borderColor }}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-extrabold">
                  {state.pickedCartItems.length > 0 ? "Itens escolhidos na prévia" : bp.builder.title}
                </span>
                <button
                  type="button"
                  onClick={() => go("home")}
                  className="text-[11px] font-bold"
                  style={{ color: palette.secondary }}
                >
                  + Itens
                </button>
              </div>

              <div className="mt-2.5 space-y-1.5 text-[11px]">
                {state.pickedCartItems.length > 0
                  ? state.pickedCartItems.map((it) => (
                      <div key={it.id} className="flex items-center justify-between gap-2">
                        <span className="truncate">
                          {it.qty}x {it.name}
                          {it.variation ? ` (${it.variation})` : ""}
                        </span>
                        <span className="font-mono font-bold tabular-nums">
                          {formatBRL(it.price * it.qty)}
                        </span>
                      </div>
                    ))
                  : bp.builder.options
                      .map((o, idx) => ({ ...o, qty: state.quantities[idx] ?? 0 }))
                      .filter((o) => o.qty > 0)
                      .map((o) => (
                        <div key={o.name} className="flex items-center justify-between">
                          <span>{o.name}</span>
                          <span className="font-mono font-bold tabular-nums">
                            {o.qty} {bp.builder.unitLabel}
                          </span>
                        </div>
                      ))}
              </div>

              {state.pickedCartItems.length === 0 && (
                <div
                  className="mt-3 flex items-center justify-between border-t pt-3"
                  style={{ borderColor: palette.borderColor }}
                >
                  <span className="text-xs font-bold">Quantidade</span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => state.setBoxCount((c) => Math.max(1, c - 1))}
                      className="flex h-7 w-7 items-center justify-center rounded-full border"
                      style={{ borderColor: palette.borderColor }}
                    >
                      <Minus className="h-3 w-3" />
                    </button>
                    <span className="font-mono text-xs font-bold tabular-nums">
                      {state.boxCount}
                    </span>
                    <button
                      type="button"
                      onClick={() => state.setBoxCount((c) => c + 1)}
                      className="flex h-7 w-7 items-center justify-center rounded-full"
                      style={{ backgroundColor: palette.primary, color: palette.primaryText }}
                    >
                      <Plus className="h-3 w-3" />
                    </button>
                  </div>
                </div>
              )}
            </div>

            <div
              className="flex items-center justify-between rounded-2xl border p-3.5"
              style={{ backgroundColor: palette.cardBg, borderColor: palette.borderColor }}
            >
              <div>
                <div className="text-xs font-bold">{bp.cart.upsellTitle}</div>
                <div className="text-[10px]" style={{ color: palette.textMuted }}>
                  {bp.cart.upsellSubtitle}
                </div>
              </div>
              <ArrowRight className="h-4 w-4 shrink-0 opacity-60" />
            </div>

            <button
              type="button"
              onClick={() => go("checkout")}
              className="flex h-12 w-full items-center justify-between rounded-2xl px-4 text-xs font-bold"
              style={{ backgroundColor: palette.darkPillBg, color: palette.darkPillText }}
            >
              <div>
                <div className="text-left font-bold">{bp.cart.ctaLabel}</div>
                <div className="text-left text-[10px] opacity-80 tabular-nums">
                  Subtotal demonstrativo: {formatBRL(subtotal)}
                </div>
              </div>
              <ArrowRight className="h-4 w-4" />
            </button>
          </>
        )}

        {/* TELA 4: AGENDAR / FINALIZAR */}
        {screen === "checkout" && (
          <>
            <div
              className="rounded-xl border px-3 py-2 text-[10px] font-semibold"
              style={{
                backgroundColor: palette.mutedBg,
                borderColor: palette.borderColor,
                color: palette.textMuted,
              }}
            >
              Etapa simulada: ilustra escolha de data, entrega e pagamento.
            </div>
            <div
              className="rounded-2xl border p-3.5"
              style={{ backgroundColor: palette.cardBg, borderColor: palette.borderColor }}
            >
              <div className="mb-2 text-xs font-extrabold">Como deseja prosseguir?</div>
              <div className="grid grid-cols-2 gap-2">
                {bp.checkout.modeOptions.map((label, idx) => {
                  const active = state.deliveryMode === idx;
                  return (
                    <button
                      key={label}
                      type="button"
                      onClick={() => state.setDeliveryMode(idx)}
                      className="flex h-10 items-center justify-center gap-1.5 rounded-xl border text-xs font-bold"
                      style={
                        active
                          ? {
                              backgroundColor: palette.primary,
                              color: palette.primaryText,
                              borderColor: palette.primary,
                            }
                          : {
                              backgroundColor: palette.mutedBg,
                              color: palette.textMain,
                              borderColor: palette.borderColor,
                            }
                      }
                    >
                      {idx === 0 ? <Bike className="h-3.5 w-3.5" /> : <Store className="h-3.5 w-3.5" />}
                      {label}
                    </button>
                  );
                })}
              </div>
              <div
                className="mt-2.5 flex items-center gap-2 rounded-xl px-3 py-2 text-[11px]"
                style={{ backgroundColor: palette.mutedBg }}
              >
                <MapPin className="h-3.5 w-3.5 shrink-0 opacity-70" />
                <span className="truncate">{bp.checkout.addressPlaceholder}</span>
              </div>
            </div>

            <div
              className="rounded-2xl border p-3.5"
              style={{ backgroundColor: palette.cardBg, borderColor: palette.borderColor }}
            >
              <div className="mb-2 flex items-center justify-between">
                <span className="text-xs font-extrabold">Escolha o dia e horário</span>
                <Calendar className="h-3.5 w-3.5 opacity-60" />
              </div>

              <div className="grid grid-cols-4 gap-1.5">
                {bp.checkout.days.slice(0, 4).map((d, idx) => {
                  const active = state.selectedDayIdx === idx;
                  return (
                    <button
                      key={`${d.weekday}-${d.day}`}
                      type="button"
                      onClick={() => state.setSelectedDayIdx(idx)}
                      className="rounded-xl py-2 text-center"
                      style={
                        active
                          ? { backgroundColor: palette.darkPillBg, color: palette.darkPillText }
                          : { backgroundColor: palette.mutedBg }
                      }
                    >
                      <div className="text-[9px] opacity-80">{d.weekday}</div>
                      <div className="font-mono text-xs font-black">{d.day}</div>
                    </button>
                  );
                })}
              </div>

              <div className="mt-2.5 grid grid-cols-3 gap-1.5">
                {bp.checkout.timeSlots.slice(0, 6).map((slot, idx) => {
                  const active = state.selectedTimeIdx === idx;
                  return (
                    <button
                      key={slot}
                      type="button"
                      onClick={() => state.setSelectedTimeIdx(idx)}
                      className="h-8 rounded-lg font-mono text-[11px] font-bold"
                      style={
                        active
                          ? { backgroundColor: palette.primary, color: palette.primaryText }
                          : { backgroundColor: palette.mutedBg }
                      }
                    >
                      {slot}
                    </button>
                  );
                })}
              </div>
            </div>

            <div
              className="rounded-2xl border p-3.5"
              style={{ backgroundColor: palette.cardBg, borderColor: palette.borderColor }}
            >
              <div className="mb-2 text-xs font-extrabold">Forma de pagamento</div>
              <div className="space-y-1.5">
                {bp.checkout.paymentMethods.map((pm, idx) => {
                  const active = state.selectedPayIdx === idx;
                  return (
                    <button
                      key={pm.name}
                      type="button"
                      onClick={() => state.setSelectedPayIdx(idx)}
                      className="flex w-full items-center justify-between rounded-xl border px-3 py-2 text-left"
                      style={
                        active
                          ? { borderColor: palette.primary, backgroundColor: palette.mutedBg }
                          : { borderColor: palette.borderColor }
                      }
                    >
                      <div>
                        <div className="flex items-center gap-1.5 text-xs font-bold">
                          <CreditCard className="h-3.5 w-3.5 opacity-75" />
                          {pm.name}
                        </div>
                        <div className="text-[10px]" style={{ color: palette.textMuted }}>
                          {pm.detail}
                        </div>
                      </div>
                      {active && (
                        <CheckCircle2 className="h-4 w-4 shrink-0" style={{ color: palette.secondary }} />
                      )}
                    </button>
                  );
                })}
              </div>

              <div
                className="mt-3 space-y-1 border-t pt-2.5 text-xs"
                style={{ borderColor: palette.borderColor }}
              >
                <div className="flex justify-between opacity-75">
                  <span>Subtotal</span>
                  <span className="font-mono tabular-nums">{formatBRL(subtotal)}</span>
                </div>
                <div className="flex justify-between opacity-75">
                  <span>{bp.checkout.feeLabel}</span>
                  <span className="font-mono tabular-nums">
                    {fee === 0 ? "Grátis" : formatBRL(fee)}
                  </span>
                </div>
                <div className="flex justify-between font-black">
                  <span>Total (estimativa)</span>
                  <span className="font-mono tabular-nums">{formatBRL(grandTotal)}</span>
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => go("tracking")}
              className="flex h-11 w-full items-center justify-center gap-2 rounded-2xl text-xs font-bold"
              style={{ backgroundColor: palette.secondary, color: palette.secondaryText }}
            >
              <Check className="h-4 w-4" />
              {bp.checkout.ctaLabel} ({formatBRL(grandTotal)})
            </button>
          </>
        )}

        {/* TELA 5: ACOMPANHAR EM TEMPO REAL (SIMULADO) */}
        {screen === "tracking" && (
          <>
            <div
              className="rounded-xl border px-3 py-2 text-[10px] font-bold uppercase tracking-wide"
              style={{
                backgroundColor: "rgba(217, 119, 6, 0.14)",
                borderColor: "rgba(217, 119, 6, 0.35)",
                color: palette.pageBg === "#0C0C10" ? "#FBBF24" : "#92400E",
              }}
            >
              Simulação ilustrativa • Dados de exemplo
            </div>
            <div
              className="flex items-center justify-between rounded-2xl p-4"
              style={{ backgroundColor: palette.darkPillBg, color: palette.darkPillText }}
            >
              <div>
                <div className="text-[10px] font-bold opacity-75">{bp.tracking.etaTitle}</div>
                <div className="mt-0.5 font-mono text-2xl font-black">{bp.tracking.etaValue}</div>
                <div className="mt-1 text-[11px] opacity-85">{bp.tracking.statusHeadline}</div>
              </div>
              <Clock className="h-8 w-8 opacity-80" />
            </div>

            <div
              className="rounded-2xl border p-4"
              style={{ backgroundColor: palette.cardBg, borderColor: palette.borderColor }}
            >
              <div className="mb-3 text-xs font-extrabold">Etapas ({bp.tracking.orderCode})</div>
              <div className="space-y-3.5">
                {bp.tracking.steps.map((st, idx) => (
                  <div key={st.title} className="flex items-start gap-3">
                    <span
                      className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[10px] font-bold"
                      style={
                        st.state === "done"
                          ? { backgroundColor: palette.darkPillBg, color: palette.darkPillText }
                          : st.state === "current"
                            ? { backgroundColor: palette.secondary, color: palette.secondaryText }
                            : { backgroundColor: palette.mutedBg, color: palette.textMuted }
                      }
                    >
                      {st.state === "done" ? <Check className="h-3.5 w-3.5" /> : idx + 1}
                    </span>
                    <div>
                      <div
                        className="text-xs font-bold"
                        style={{
                          color:
                            st.state === "current"
                              ? palette.secondary
                              : st.state === "pending"
                                ? palette.textMuted
                                : palette.textMain,
                        }}
                      >
                        {st.title}
                      </div>
                      <div className="text-[10px]" style={{ color: palette.textMuted }}>
                        {st.subtitle}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <a
              href={waLink}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center justify-between rounded-2xl p-3.5"
              style={{ backgroundColor: palette.successBg, color: palette.successText }}
            >
              <div className="flex items-center gap-2.5">
                <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-white/15">
                  <MessageCircle className="h-4 w-4" />
                </span>
                <div>
                  <div className="text-xs font-bold">{bp.tracking.contactTitle}</div>
                  <div className="text-[10px] opacity-90">{bp.tracking.contactSubtitle}</div>
                </div>
              </div>
              <ArrowRight className="h-4 w-4" />
            </a>
          </>
        )}

        {/* TELA 6: PAINEL DA LOJA (SIMULADO) */}
        {screen === "owner" && (
          <>
            <div
              className="rounded-xl border px-3 py-2 text-[10px] font-bold uppercase tracking-wide"
              style={{
                backgroundColor: "rgba(217, 119, 6, 0.14)",
                borderColor: "rgba(217, 119, 6, 0.35)",
                color: palette.pageBg === "#0C0C10" ? "#FBBF24" : "#92400E",
              }}
            >
              Demonstração do painel • Pedidos fictícios de exemplo
            </div>
            <div
              className="rounded-2xl p-3.5"
              style={{ backgroundColor: palette.darkPillBg, color: palette.darkPillText }}
            >
              <div className="text-[10px] font-bold opacity-75">{bp.ownerPanel.eyebrow}</div>
              <div className="mt-2 grid grid-cols-3 gap-2">
                {bp.ownerPanel.metrics.map((m, idx) => (
                  <div
                    key={m.label}
                    className="rounded-xl p-2.5"
                    style={
                      idx === 0
                        ? { backgroundColor: palette.primary, color: palette.primaryText }
                        : { backgroundColor: "rgba(255,255,255,0.08)" }
                    }
                  >
                    <div className="font-mono text-lg font-black tabular-nums">{m.count}</div>
                    <div className="text-[10px] font-semibold opacity-90">{m.label}</div>
                  </div>
                ))}
              </div>
            </div>

            <div className="space-y-3">
              {bp.ownerPanel.orders.map((ord) => {
                const isAccepted = Boolean(state.acceptedOrders[ord.code]);
                return (
                  <div
                    key={ord.code}
                    className="rounded-2xl border p-3.5"
                    style={{ backgroundColor: palette.cardBg, borderColor: palette.borderColor }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-black">{ord.code}</span>
                      <span
                        className="rounded-full px-2.5 py-0.5 text-[10px] font-extrabold"
                        style={{
                          backgroundColor: isAccepted ? palette.successBg : palette.primary,
                          color: isAccepted ? palette.successText : palette.primaryText,
                        }}
                      >
                        {isAccepted ? "SIMULADO: EM PREPARO" : ord.tag}
                      </span>
                    </div>

                    <div className="mt-1.5 text-xs font-bold">{ord.customerName}</div>
                    <div className="text-[10px]" style={{ color: palette.textMuted }}>
                      {ord.addressLine} • {ord.timeInfo}
                    </div>

                    <div
                      className="mt-2.5 space-y-1.5 border-t pt-2.5"
                      style={{ borderColor: palette.borderColor }}
                    >
                      {ord.items.map((it) => {
                        const key = `${ord.code}-${it.name}`;
                        const done = Boolean(state.checkedOrderItems[key]);
                        return (
                          <button
                            key={it.name}
                            type="button"
                            onClick={() =>
                              state.setCheckedOrderItems((prev) => ({
                                ...prev,
                                [key]: !prev[key],
                              }))
                            }
                            className="flex w-full items-center justify-between gap-2 text-left text-[11px]"
                          >
                            <span className="flex items-center gap-2">
                              <span
                                className="rounded px-1.5 py-0.5 font-mono text-[10px] font-bold"
                                style={{ backgroundColor: palette.mutedBg }}
                              >
                                {it.qty}
                              </span>
                              <span className={done ? "line-through opacity-55" : ""}>
                                {it.name}
                              </span>
                            </span>
                            <span
                              className="flex h-4 w-4 items-center justify-center rounded border"
                              style={
                                done
                                  ? {
                                      backgroundColor: palette.primary,
                                      borderColor: palette.primary,
                                      color: palette.primaryText,
                                    }
                                  : { borderColor: palette.borderColor }
                              }
                            >
                              {done && <Check className="h-3 w-3" />}
                            </span>
                          </button>
                        );
                      })}
                    </div>

                    {ord.note && (
                      <div
                        className="mt-2.5 rounded-lg px-2.5 py-1.5 text-[10px]"
                        style={{ backgroundColor: palette.mutedBg }}
                      >
                        {ord.note}
                      </div>
                    )}

                    <div className="mt-3 flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-black tabular-nums">
                        {ord.totalLabel}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          state.setAcceptedOrders((prev) => ({
                            ...prev,
                            [ord.code]: !prev[ord.code],
                          }))
                        }
                        className="inline-flex h-8 items-center gap-1.5 rounded-xl px-3 text-[11px] font-bold"
                        style={{
                          backgroundColor: isAccepted ? palette.successBg : palette.primary,
                          color: isAccepted ? palette.successText : palette.primaryText,
                        }}
                      >
                        <Check className="h-3.5 w-3.5" />
                        {isAccepted ? "Simulado" : ord.primaryAction}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>

      {/* BARRA INFERIOR DO APP */}
      <div
        className="grid shrink-0 grid-cols-4 border-t px-2 py-2 text-[9px] font-bold"
        style={{ backgroundColor: palette.cardBg, borderColor: palette.borderColor }}
      >
        {(
          [
            { id: "home", label: "Início", icon: Store },
            { id: "builder", label: "Montar", icon: Package },
            { id: "tracking", label: "Demo Status", icon: Receipt },
            { id: "owner", label: "Demo Loja", icon: ChefHat },
          ] as const
        ).map((nav) => {
          const Icon = nav.icon;
          const active = screen === nav.id;
          return (
            <button
              key={nav.id}
              type="button"
              onClick={() => go(nav.id)}
              className="flex flex-col items-center justify-center gap-0.5 rounded-lg py-1"
              style={active ? { color: palette.secondary } : { color: palette.textMuted }}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{nav.label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

/**
 * Prévia Desktop genuína (layout web completo com cabeçalho, hero largo, grade de catálogo e painel lateral de resumo).
 */
function DesktopWebPreview({
  bp,
  palette,
  state,
  onOpenMobileScreen,
  editorMode,
  selectedItemId,
  onEditItem,
  onEditSection,
}: {
  bp: SketchBlueprint;
  palette: PaletteTokens;
  state: InteractiveState;
  onOpenMobileScreen: (s: SketchScreenId) => void;
  editorMode?: boolean;
  selectedItemId?: string | null;
  onEditItem?: (itemId: string) => void;
  onEditSection?: (section: "identity" | "hero" | "catalog" | "checkout") => void;
}) {
  const variant = resolveLayoutVariant(bp);
  const waLink = buildWhatsAppUrl(
    bp.phone,
    `Olá ${bp.businessName}! Vi a prévia do seu site e gostaria de falar com vocês.`
  );

  const visibleCatalog = useMemo(() => {
    const q = state.menuSearch.trim().toLowerCase();
    return bp.catalogItems.filter((item) => {
      const catOk =
        state.selectedCategory === "ALL" ||
        item.category.toLowerCase() === state.selectedCategory.toLowerCase();
      const searchOk =
        !q ||
        item.name.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q);
      return catOk && searchOk;
    });
  }, [bp.catalogItems, state.menuSearch, state.selectedCategory]);

  const pickedSubtotal = state.pickedCartItems.reduce(
    (sum, item) => sum + item.price * item.qty,
    0
  );
  const subtotal = pickedSubtotal > 0 ? pickedSubtotal : bp.builder.summaryPriceValue;

  return (
    <div
      className="overflow-hidden rounded-2xl border border-subtle shadow-sm"
      style={{ backgroundColor: palette.pageBg, color: palette.textMain }}
    >
      {/* Barra de janela do navegador */}
      <div
        className="flex items-center justify-between gap-3 border-b px-4 py-2 text-[11px]"
        style={{ backgroundColor: palette.cardBg, borderColor: palette.borderColor }}
      >
        <div className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-rose-500/70" />
          <span className="h-2.5 w-2.5 rounded-full bg-amber-500/70" />
          <span className="h-2.5 w-2.5 rounded-full bg-emerald-500/70" />
          <span
            className="ml-2 truncate rounded-md px-2.5 py-0.5 font-mono text-[10px]"
            style={{ backgroundColor: palette.mutedBg, color: palette.textMuted }}
          >
            previa-desktop • {bp.businessName.toLowerCase().replace(/\s+/g, "-")}.com.br
          </span>
        </div>
        <span className="hidden text-[10px] font-semibold sm:inline" style={{ color: palette.textMuted }}>
          Prévia Desktop • Demonstração interativa
        </span>
      </div>

      {/* Header do site desktop */}
      <header
        className="flex flex-wrap items-center justify-between gap-4 border-b px-6 py-4"
        style={{
          backgroundColor:
            variant === "barbearia_agenda" || variant === "pizzaria_noite"
              ? palette.cardBg
              : palette.primary,
          color:
            variant === "barbearia_agenda" || variant === "pizzaria_noite"
              ? palette.textMain
              : palette.primaryText,
          borderColor: palette.borderColor,
        }}
      >
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="text-base font-black tracking-tight">{bp.businessName}</span>
            <span
              className="rounded-full px-2 py-0.5 text-[10px] font-bold"
              style={{ backgroundColor: palette.darkPillBg, color: palette.darkPillText }}
            >
              {bp.statusLabel}
            </span>
          </div>
          <div className="mt-0.5 flex flex-wrap items-center gap-3 text-xs opacity-85">
            <span className="inline-flex items-center gap-1">
              <MapPin className="h-3.5 w-3.5" />
              {bp.neighborhood ? `${bp.neighborhood} • ` : ""}
              {bp.city}
            </span>
            {bp.meta?.businessHours && (
              <span className="inline-flex items-center gap-1">
                <Clock className="h-3.5 w-3.5" />
                {bp.meta.businessHours}
              </span>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2">
          {editorMode && onEditSection && (
            <button
              type="button"
              onClick={() => onEditSection("identity")}
              className="inline-flex h-9 items-center gap-1 rounded-xl border px-3 text-xs font-semibold"
              style={{
                backgroundColor: palette.cardBg,
                color: palette.textMain,
                borderColor: palette.borderColor,
              }}
            >
              <Edit3 className="h-3.5 w-3.5" />
              Editar cabeçalho
            </button>
          )}
          <a
            href={waLink}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-9 items-center gap-1.5 rounded-xl px-4 text-xs font-bold"
            style={{ backgroundColor: palette.successBg, color: palette.successText }}
          >
            <MessageCircle className="h-4 w-4" />
            WhatsApp real
          </a>
        </div>
      </header>

      {/* Corpo Desktop: Coluna Principal + Resumo Lateral */}
      <div className="grid grid-cols-1 gap-6 p-6 lg:grid-cols-12">
        <div className="space-y-5 lg:col-span-8">
          {/* Hero Desktop */}
          <div
            className="rounded-2xl border p-6"
            style={
              variant === "barbearia_agenda" ||
              variant === "pizzaria_noite" ||
              variant === "barbearia_studio"
                ? {
                    backgroundColor: palette.cardBg,
                    borderColor: `${palette.primary}55`,
                    borderLeftWidth: variant === "barbearia_studio" ? "5px" : "1px",
                    borderLeftColor: palette.primary,
                  }
                : {
                    backgroundColor: palette.primary,
                    color: palette.primaryText,
                    borderColor: "transparent",
                  }
            }
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span
                className="inline-flex items-center gap-1 rounded-full px-3 py-1 text-[11px] font-bold"
                style={{ backgroundColor: palette.secondary, color: palette.secondaryText }}
              >
                <Sparkles className="h-3 w-3" />
                {bp.hero.badge}
              </span>
              <span className="font-mono text-xs font-bold opacity-85">{bp.etaBadge}</span>
            </div>
            <h2 className="mt-3 text-2xl font-black uppercase tracking-tight">
              {bp.hero.headline}{" "}
              <span
                style={{
                  color:
                    variant === "pizzaria_noite" || variant === "barbearia_studio"
                      ? palette.primary
                      : variant === "barbearia_agenda"
                        ? palette.secondary
                        : bp.theme.mode === "dark"
                          ? palette.primaryText
                          : palette.secondary,
                }}
              >
                {bp.hero.highlight}
              </span>
            </h2>
            <p className="mt-2 max-w-2xl text-sm opacity-90">{bp.hero.subtitle}</p>
            {variant === "barbearia_agenda" && (
              <div className="mt-4 flex flex-wrap items-center gap-2">
                <span className="text-xs font-bold opacity-75">Próximos horários (demo):</span>
                {bp.checkout.timeSlots.slice(0, 6).map((slot, idx) => (
                  <button
                    key={slot}
                    type="button"
                    onClick={() => {
                      state.setSelectedTimeIdx(idx);
                      onOpenMobileScreen("checkout");
                    }}
                    className="h-8 rounded-lg border px-3 font-mono text-xs font-bold"
                    style={{
                      borderColor: palette.secondary,
                      color: palette.secondary,
                      backgroundColor: palette.mutedBg,
                    }}
                  >
                    {slot}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Barra de Categorias + Busca */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => state.setSelectedCategory("ALL")}
                className="h-8 rounded-full border px-3.5 text-xs font-bold"
                style={
                  state.selectedCategory === "ALL"
                    ? {
                        backgroundColor: palette.darkPillBg,
                        color: palette.darkPillText,
                        borderColor: palette.darkPillBg,
                      }
                    : {
                        backgroundColor: palette.cardBg,
                        color: palette.textMain,
                        borderColor: palette.borderColor,
                      }
                }
              >
                Todos ({bp.catalogItems.length})
              </button>
              {bp.categories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => state.setSelectedCategory(cat)}
                  className="h-8 rounded-full border px-3.5 text-xs font-bold"
                  style={
                    state.selectedCategory === cat
                      ? {
                          backgroundColor: palette.darkPillBg,
                          color: palette.darkPillText,
                          borderColor: palette.darkPillBg,
                        }
                      : {
                          backgroundColor: palette.cardBg,
                          color: palette.textMain,
                          borderColor: palette.borderColor,
                        }
                  }
                >
                  {cat}
                </button>
              ))}
            </div>

            <div className="relative w-full sm:w-56">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2"
                style={{ color: palette.textMuted }}
              />
              <input
                type="search"
                value={state.menuSearch}
                onChange={(e) => state.setMenuSearch(e.target.value)}
                placeholder="Buscar no catálogo…"
                className="h-8 w-full rounded-xl border pl-8 pr-3 text-xs"
                style={{
                  backgroundColor: palette.cardBg,
                  borderColor: palette.borderColor,
                  color: palette.textMain,
                }}
              />
            </div>
          </div>

          {/* Grade de itens conforme composição */}
          <div
            className={
              variant === "barbearia_clube" || variant === "barbearia_agenda"
                ? "space-y-3"
                : "grid grid-cols-1 gap-3.5 sm:grid-cols-2"
            }
          >
            {visibleCatalog.map((item) => (
              <CatalogCardByComposition
                key={item.id}
                item={item}
                palette={palette}
                variant={variant}
                selectedVariationId={state.selectedVariations[item.id]}
                onSelectVariation={(vid) =>
                  state.setSelectedVariations((prev) => ({ ...prev, [item.id]: vid }))
                }
                onPrimaryAction={(chosenVar) => state.addToDemoCart(item, chosenVar)}
                editorMode={editorMode}
                isSelected={selectedItemId === item.id}
                onEditItem={onEditItem}
              />
            ))}
          </div>
        </div>

        {/* Coluna Lateral Desktop: Resumo Demonstrativo + Ações */}
        <aside className="space-y-4 lg:col-span-4">
          <div
            className="rounded-2xl border p-4"
            style={{ backgroundColor: palette.cardBg, borderColor: palette.borderColor }}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-black">Resumo (Demonstração)</h3>
              <span
                className="rounded-md px-2 py-0.5 text-[10px] font-bold"
                style={{ backgroundColor: palette.mutedBg, color: palette.textMuted }}
              >
                Simulado
              </span>
            </div>
            <p className="mt-1 text-[11px]" style={{ color: palette.textMuted }}>
              Clique nos itens ao lado para testar o carrinho ilustrativo. Nenhum pedido real é enviado.
            </p>

            <div className="mt-3 space-y-2 border-t pt-3 text-xs" style={{ borderColor: palette.borderColor }}>
              {state.pickedCartItems.length === 0 ? (
                <p className="text-[11px]" style={{ color: palette.textMuted }}>
                  Nenhum item selecionado ainda. Valor base de exemplo: {formatBRL(subtotal)}.
                </p>
              ) : (
                state.pickedCartItems.map((it) => (
                  <div key={it.id} className="flex items-center justify-between gap-2">
                    <span className="truncate">
                      {it.qty}x {it.name}
                      {it.variation ? ` (${it.variation})` : ""}
                    </span>
                    <span className="font-mono font-bold tabular-nums">
                      {formatBRL(it.price * it.qty)}
                    </span>
                  </div>
                ))
              )}
            </div>

            <div
              className="mt-3 flex items-center justify-between border-t pt-3 text-sm font-black"
              style={{ borderColor: palette.borderColor }}
            >
              <span>Total estimado</span>
              <span className="font-mono tabular-nums">{formatBRL(subtotal)}</span>
            </div>

            <div className="mt-4 space-y-2">
              <button
                type="button"
                onClick={() => onOpenMobileScreen("checkout")}
                className="flex h-10 w-full items-center justify-center gap-2 rounded-xl text-xs font-bold"
                style={{ backgroundColor: palette.secondary, color: palette.secondaryText }}
              >
                Simular finalização
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
              <a
                href={waLink}
                target="_blank"
                rel="noopener noreferrer"
                className="flex h-10 w-full items-center justify-center gap-2 rounded-xl text-xs font-bold"
                style={{ backgroundColor: palette.successBg, color: palette.successText }}
              >
                <MessageCircle className="h-4 w-4" />
                Falar no WhatsApp (real)
              </a>
            </div>
          </div>

          <div
            className="rounded-2xl border p-4 text-xs"
            style={{ backgroundColor: palette.cardBg, borderColor: palette.borderColor }}
          >
            <div className="font-bold">Explorar telas demonstrativas</div>
            <p className="mt-1 text-[11px]" style={{ color: palette.textMuted }}>
              Mostre ao cliente como funcionam o acompanhamento e o painel interno da loja.
            </p>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => onOpenMobileScreen("tracking")}
                className="h-9 rounded-xl border text-[11px] font-bold"
                style={{ borderColor: palette.borderColor, backgroundColor: palette.mutedBg }}
              >
                5. Acompanhar
              </button>
              <button
                type="button"
                onClick={() => onOpenMobileScreen("owner")}
                className="h-9 rounded-xl border text-[11px] font-bold"
                style={{ borderColor: palette.borderColor, backgroundColor: palette.mutedBg }}
              >
                6. Painel Loja
              </button>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}

export function SketchShowcase({
  blueprint,
  defaultView = "mobile",
  context = "public",
  selectedItemId,
  onEditItem,
  onEditSection,
}: {
  blueprint: SketchBlueprint;
  defaultView?: "mobile" | "gallery" | "desktop";
  context?: "editor" | "public";
  selectedItemId?: string | null;
  onEditItem?: (itemId: string) => void;
  onEditSection?: (section: "identity" | "hero" | "catalog" | "checkout") => void;
}) {
  const [viewMode, setViewMode] = useState<"mobile" | "gallery" | "desktop">(defaultView);
  const [activeScreen, setActiveScreen] = useState<SketchScreenId>("home");

  const palette = useMemo(() => derivePalette(blueprint), [blueprint]);
  const state = useShowcaseState(blueprint);
  const exampleItemsCount = blueprint.catalogItems.filter((i) => i.isExample).length;

  return (
    <div className="space-y-4">
      {/* Legenda clara: Prévia vs Demonstração vs Ação Real */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-subtle bg-canvas px-3.5 py-2.5 text-[11px]">
        <div className="flex flex-wrap items-center gap-2 text-ink-secondary">
          <Info className="h-3.5 w-3.5 shrink-0 text-amber-brand" />
          <span className="font-semibold text-ink">
            {context === "editor" ? "Prévia ao vivo:" : "Demonstração interativa:"}
          </span>
          <span>
            Carrinho, checkout, rastreio e painel da loja são <strong>simulados</strong>. Apenas o botão de{" "}
            <strong className="text-emerald-brand">WhatsApp</strong> abre contato real.
          </span>
        </div>
        {exampleItemsCount > 0 && (
          <span className="rounded-md bg-amber-brand/15 px-2 py-0.5 text-[10px] font-semibold text-amber-brand">
            {exampleItemsCount} {exampleItemsCount === 1 ? "item de exemplo" : "itens de exemplo"}
          </span>
        )}
      </div>

      {/* Controles de Apresentação */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex gap-1 overflow-x-auto pb-0.5">
          {viewMode === "mobile" &&
            SCREEN_TABS.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveScreen(t.id)}
                className={`inline-flex h-8 shrink-0 items-center gap-1 rounded-lg border px-2.5 text-xs font-medium transition-colors ${
                  activeScreen === t.id
                    ? "border-crimson bg-crimson/15 text-ink"
                    : "border-subtle bg-canvas text-ink-secondary hover:text-ink"
                }`}
              >
                <span>{t.label}</span>
                {t.simulated && (
                  <span className="rounded bg-elevated px-1 py-0.2 text-[9px] text-ink-muted">
                    sim.
                  </span>
                )}
              </button>
            ))}
        </div>

        <div className="flex items-center gap-1 rounded-lg border border-subtle bg-canvas p-1">
          {(
            [
              { id: "mobile", label: "Celular", icon: Smartphone },
              { id: "desktop", label: "Desktop", icon: Monitor },
              { id: "gallery", label: "6 Telas", icon: LayoutGrid },
            ] as const
          ).map((opt) => {
            const Icon = opt.icon;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => setViewMode(opt.id)}
                className={`inline-flex h-8 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium transition-colors ${
                  viewMode === opt.id
                    ? "bg-crimson text-on-accent"
                    : "text-ink-secondary hover:text-ink"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{opt.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* MODO 1: CELULAR INTERATIVO */}
      {viewMode === "mobile" && (
        <div className="flex justify-center rounded-2xl bg-canvas px-3 py-5">
          <div className="h-[660px] w-full max-w-[360px] overflow-hidden rounded-[34px] border-4 border-strong bg-surface">
            <PhoneScreenContent
              bp={blueprint}
              palette={palette}
              screen={activeScreen}
              state={state}
              onNavigate={setActiveScreen}
              interactive
              editorMode={context === "editor"}
              selectedItemId={selectedItemId}
              onEditItem={onEditItem}
              onEditSection={onEditSection}
            />
          </div>
        </div>
      )}

      {/* MODO 2: DESKTOP WEB REAL */}
      {viewMode === "desktop" && (
        <DesktopWebPreview
          bp={blueprint}
          palette={palette}
          state={state}
          onOpenMobileScreen={(next) => {
            setActiveScreen(next);
            setViewMode("mobile");
          }}
          editorMode={context === "editor"}
          selectedItemId={selectedItemId}
          onEditItem={onEditItem}
          onEditSection={onEditSection}
        />
      )}

      {/* MODO 3: GALERIA DE 6 TELAS */}
      {viewMode === "gallery" && (
        <div className="grid grid-cols-1 gap-5 rounded-2xl bg-canvas p-4 sm:grid-cols-2 xl:grid-cols-3">
          {SCREEN_TABS.map((t) => (
            <div key={t.id} className="flex flex-col items-center gap-2.5">
              <div className="flex w-full max-w-[320px] items-center justify-between text-xs">
                <span className="font-semibold text-ink">
                  {t.label}{" "}
                  {t.simulated && (
                    <span className="ml-1 text-[10px] font-normal text-ink-muted">(simulação)</span>
                  )}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setActiveScreen(t.id);
                    setViewMode("mobile");
                  }}
                  className="text-[11px] font-medium text-crimson hover:underline"
                >
                  Testar tela
                </button>
              </div>
              <div className="h-[580px] w-full max-w-[320px] overflow-hidden rounded-[30px] border-4 border-strong">
                <PhoneScreenContent
                  bp={blueprint}
                  palette={palette}
                  screen={t.id}
                  state={state}
                  onNavigate={(next) => {
                    setActiveScreen(next);
                    setViewMode("mobile");
                  }}
                  interactive
                  editorMode={context === "editor"}
                  selectedItemId={selectedItemId}
                  onEditItem={onEditItem}
                  onEditSection={onEditSection}
                />
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
