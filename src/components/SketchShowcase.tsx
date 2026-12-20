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
  LayoutGrid,
  MapPin,
  MessageCircle,
  Minus,
  Monitor,
  Package,
  Plus,
  Receipt,
  Search,
  ShoppingBag,
  Smartphone,
  Sparkles,
  Store,
} from "lucide-react";
import { buildWhatsAppUrl, formatBRL } from "@/lib/constants";
import { isLightHex, type SketchBlueprint } from "@/lib/sketch-blueprint";

export type SketchScreenId =
  | "home"
  | "builder"
  | "cart"
  | "checkout"
  | "tracking"
  | "owner";

const SCREEN_TABS: Array<{ id: SketchScreenId; label: string }> = [
  { id: "home", label: "1. Vitrine" },
  { id: "builder", label: "2. Montar" },
  { id: "cart", label: "3. Carrinho" },
  { id: "checkout", label: "4. Finalizar" },
  { id: "tracking", label: "5. Acompanhar" },
  { id: "owner", label: "6. Painel Loja" },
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
  const successBg = "var(--status-emerald)";
  const successText = "var(--text-primary)";

  if (bp.theme.mode === "dark") {
    return {
      pageBg: "#0D0D10",
      cardBg: "#16161B",
      mutedBg: "#1F1F26",
      textMain: "#FFFFFF",
      textMuted: "#A1A1AA",
      borderColor: "#282830",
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

  // "warm" — claro quente vibrante (inspirado nas referências enviadas)
  return {
    pageBg: "#FFFDF5",
    cardBg: "#FFFFFF",
    mutedBg: "#F7F5EE",
    textMain: "#141416",
    textMuted: "#6B6B73",
    borderColor: "#EFECE1",
    primary,
    primaryText,
    secondary,
    secondaryText,
    darkPillBg: "#111114",
    darkPillText: "#FFFFFF",
    successBg,
    successText,
  };
}

type ScreenViewProps = {
  bp: SketchBlueprint;
  palette: PaletteTokens;
  screen: SketchScreenId;
  onNavigate?: (next: SketchScreenId) => void;
  interactive?: boolean;
};

function PhoneScreenContent({
  bp,
  palette,
  screen,
  onNavigate,
  interactive = true,
}: ScreenViewProps) {
  const [selectedUnit, setSelectedUnit] = useState(bp.units?.[0] || "");
  const [selectedCategory, setSelectedCategory] = useState(bp.categories[0] || "");
  const [quantities, setQuantities] = useState<number[]>(() =>
    bp.builder.options.map((o) => o.defaultQty)
  );
  const [boxCount, setBoxCount] = useState(1);
  const [deliveryMode, setDeliveryMode] = useState(0);
  const [selectedDayIdx, setSelectedDayIdx] = useState(
    Math.min(2, Math.max(0, bp.checkout.days.length - 1))
  );
  const [selectedTimeIdx, setSelectedTimeIdx] = useState(
    Math.min(3, Math.max(0, bp.checkout.timeSlots.length - 1))
  );
  const [selectedPayIdx, setSelectedPayIdx] = useState(0);
  const [checkedOrderItems, setCheckedOrderItems] = useState<Record<string, boolean>>({});
  const [acceptedOrders, setAcceptedOrders] = useState<Record<string, boolean>>({});

  React.useEffect(() => {
    setSelectedUnit(bp.units?.[0] || "");
    setSelectedCategory(bp.categories[0] || "");
    setQuantities(bp.builder.options.map((o) => o.defaultQty));
    setBoxCount(1);
    setSelectedDayIdx(Math.min(2, Math.max(0, bp.checkout.days.length - 1)));
    setSelectedTimeIdx(Math.min(3, Math.max(0, bp.checkout.timeSlots.length - 1)));
  }, [bp]);

  const go = (next: SketchScreenId) => {
    if (interactive && onNavigate) onNavigate(next);
  };

  const totalBuilderUnits = useMemo(
    () => quantities.reduce((acc, q) => acc + q, 0),
    [quantities]
  );

  const subtotal = bp.builder.summaryPriceValue * boxCount;
  const fee = deliveryMode === 0 ? bp.checkout.feeValue : 0;
  const grandTotal = subtotal + fee;

  const visibleCatalog = useMemo(() => {
    if (!selectedCategory || selectedCategory === bp.categories[0]) {
      return bp.catalogItems;
    }
    const matching = bp.catalogItems.filter(
      (item) => item.category.toLowerCase() === selectedCategory.toLowerCase()
    );
    return matching.length > 0 ? matching : bp.catalogItems;
  }, [bp.catalogItems, bp.categories, selectedCategory]);

  const waLink = buildWhatsAppUrl(
    bp.phone,
    `Olá ${bp.businessName}! Quero falar sobre o meu pedido pelo aplicativo.`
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
        style={{ backgroundColor: palette.primary, color: palette.primaryText }}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2.5">
            {screen === "home" ? (
              <div
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-xs font-extrabold"
                style={{
                  backgroundColor: palette.cardBg,
                  color: palette.textMain,
                }}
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
                          ? "ACOMPANHE SEU PEDIDO"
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
              <span>{boxCount}</span>
            </button>
          ) : (
            <span
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-[10px] font-extrabold"
              style={{
                backgroundColor: palette.darkPillBg,
                color: palette.darkPillText,
              }}
            >
              {initials || "WS"}
            </span>
          )}
        </div>

        {/* Seletor de unidade na Home (se houver) */}
        {screen === "home" && bp.units && bp.units.length > 1 && (
          <div
            className="mt-2.5 grid grid-cols-2 gap-1 rounded-full p-1"
            style={{ backgroundColor: "rgba(0,0,0,0.08)" }}
          >
            {bp.units.slice(0, 2).map((u) => {
              const active = selectedUnit === u;
              return (
                <button
                  key={u}
                  type="button"
                  onClick={() => setSelectedUnit(u)}
                  className="flex h-7 items-center justify-center gap-1 rounded-full text-[10px] font-bold transition-colors"
                  style={
                    active
                      ? { backgroundColor: palette.darkPillBg, color: palette.darkPillText }
                      : { color: palette.primaryText }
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
            {/* Banner Promocional Hero */}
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
                    color:
                      bp.theme.mode === "dark" ? palette.primaryText : palette.secondary,
                  }}
                >
                  {bp.hero.highlight}
                </span>
              </h3>
              <p className="mt-1 text-[11px] leading-snug opacity-85">
                {bp.hero.subtitle}
              </p>

              <button
                type="button"
                onClick={() => go("builder")}
                className="mt-3 inline-flex h-8 items-center gap-1.5 rounded-full px-3.5 text-[11px] font-bold"
                style={{
                  backgroundColor: palette.darkPillBg,
                  color: palette.darkPillText,
                }}
              >
                {bp.hero.ctaLabel}
                <ArrowRight className="h-3 w-3" />
              </button>
            </div>

            {/* Pills de Categorias */}
            <div className="flex gap-1.5 overflow-x-auto pb-0.5">
              {bp.categories.map((cat) => {
                const active = selectedCategory === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setSelectedCategory(cat)}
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

            {/* Cabeçalho da seção + Lupa */}
            <div className="flex items-center justify-between pt-0.5">
              <div>
                <div
                  className="text-[10px] font-bold"
                  style={{ color: palette.secondary }}
                >
                  {bp.catalogSectionEyebrow}
                </div>
                <div className="text-sm font-black tracking-tight">
                  {selectedCategory}
                </div>
              </div>
              <span
                className="flex h-7 w-7 items-center justify-center rounded-full border"
                style={{
                  backgroundColor: palette.cardBg,
                  borderColor: palette.borderColor,
                  color: palette.textMuted,
                }}
              >
                <Search className="h-3.5 w-3.5" />
              </span>
            </div>

            {/* Cards de Produtos / Serviços */}
            <div className="space-y-2.5">
              {visibleCatalog.map((item) => (
                <div
                  key={item.id}
                  className="rounded-2xl border p-3"
                  style={{
                    backgroundColor: palette.cardBg,
                    borderColor: palette.borderColor,
                  }}
                >
                  {item.badge && (
                    <span
                      className="mb-1.5 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-extrabold"
                      style={{
                        backgroundColor: palette.primary,
                        color: palette.primaryText,
                      }}
                    >
                      {item.badge}
                    </span>
                  )}
                  <div className="flex items-start justify-between gap-2.5">
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-extrabold leading-snug">
                        {item.name}
                      </div>
                      <p
                        className="mt-0.5 text-[11px] leading-snug"
                        style={{ color: palette.textMuted }}
                      >
                        {item.description}
                      </p>
                    </div>
                    <div
                      className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl text-[10px] font-bold"
                      style={{
                        backgroundColor: palette.mutedBg,
                        color: palette.secondary,
                      }}
                    >
                      <Package className="h-5 w-5" />
                    </div>
                  </div>
                  <div className="mt-2.5 flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-extrabold tabular-nums">
                      {item.priceLabel}
                    </span>
                    <button
                      type="button"
                      onClick={() => go("builder")}
                      className="inline-flex h-7 items-center rounded-full px-3 text-[10px] font-bold"
                      style={{
                        backgroundColor: palette.secondary,
                        color: palette.secondaryText,
                      }}
                    >
                      {item.actionLabel}
                    </button>
                  </div>
                </div>
              ))}
            </div>

            {/* Barra de Carrinho Fixa */}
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
                  <div className="text-[11px] font-bold">Ver carrinho</div>
                  <div className="text-[10px] opacity-75">
                    {boxCount} item • {formatBRL(subtotal)}
                  </div>
                </div>
              </div>
              <ArrowRight className="h-4 w-4" />
            </button>
          </>
        )}

        {/* TELA 2: CONFIGURADOR / MONTE SEU PEDIDO */}
        {screen === "builder" && (
          <>
            <div
              className="rounded-2xl border p-3.5"
              style={{
                backgroundColor: palette.cardBg,
                borderColor: palette.borderColor,
              }}
            >
              <div
                className="text-[10px] font-bold"
                style={{ color: palette.secondary }}
              >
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
              style={{
                backgroundColor: palette.cardBg,
                borderColor: palette.borderColor,
              }}
            >
              <div className="mb-2.5 flex items-center justify-between gap-2">
                <span className="text-xs font-extrabold">
                  Escolha as opções
                </span>
                <span
                  className="rounded-full px-2.5 py-0.5 font-mono text-[10px] font-bold tabular-nums"
                  style={{
                    backgroundColor: palette.primary,
                    color: palette.primaryText,
                  }}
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
                      <div
                        className="truncate text-[10px]"
                        style={{ color: palette.textMuted }}
                      >
                        {opt.detail}
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <button
                        type="button"
                        aria-label={`Diminuir ${opt.name}`}
                        onClick={() =>
                          setQuantities((prev) =>
                            prev.map((q, i) =>
                              i === idx ? Math.max(0, q - opt.step) : q
                            )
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
                        {quantities[idx] ?? 0}
                      </span>
                      <button
                        type="button"
                        aria-label={`Aumentar ${opt.name}`}
                        onClick={() =>
                          setQuantities((prev) =>
                            prev.map((q, i) => (i === idx ? q + opt.step : q))
                          )
                        }
                        className="flex h-7 w-7 items-center justify-center rounded-full"
                        style={{
                          backgroundColor: palette.primary,
                          color: palette.primaryText,
                        }}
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
                style={{
                  backgroundColor: palette.cardBg,
                  borderColor: palette.borderColor,
                }}
              >
                <span className="flex items-center gap-1.5">
                  <Check className="h-3.5 w-3.5" style={{ color: palette.secondary }} />
                  {bp.builder.bonusItem}
                </span>
                <span
                  className="rounded-full px-2 py-0.5 text-[10px] font-bold"
                  style={{
                    backgroundColor: palette.mutedBg,
                    color: palette.textMain,
                  }}
                >
                  Incluso
                </span>
              </div>
            )}

            <button
              type="button"
              onClick={() => go("cart")}
              className="flex h-11 w-full items-center justify-between rounded-2xl px-4 text-xs font-bold"
              style={{
                backgroundColor: palette.secondary,
                color: palette.secondaryText,
              }}
            >
              <span className="flex items-center gap-2">
                <ShoppingBag className="h-4 w-4" />
                {bp.builder.ctaLabel}
              </span>
              <span className="font-mono tabular-nums">
                {bp.builder.summaryPriceLabel}
              </span>
            </button>
          </>
        )}

        {/* TELA 3: CARRINHO / RESUMO */}
        {screen === "cart" && (
          <>
            <div
              className="rounded-2xl border p-3.5"
              style={{
                backgroundColor: palette.cardBg,
                borderColor: palette.borderColor,
              }}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-extrabold">
                  {bp.builder.title}
                </span>
                <button
                  type="button"
                  onClick={() => go("builder")}
                  className="text-[11px] font-bold"
                  style={{ color: palette.secondary }}
                >
                  Editar
                </button>
              </div>

              <div className="mt-2.5 space-y-1.5 text-[11px]">
                {bp.builder.options
                  .map((o, idx) => ({ ...o, qty: quantities[idx] ?? 0 }))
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

              <div
                className="mt-3 flex items-center justify-between border-t pt-3"
                style={{ borderColor: palette.borderColor }}
              >
                <span className="text-xs font-bold">Quantidade</span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setBoxCount((c) => Math.max(1, c - 1))}
                    className="flex h-7 w-7 items-center justify-center rounded-full border"
                    style={{ borderColor: palette.borderColor }}
                  >
                    <Minus className="h-3 w-3" />
                  </button>
                  <span className="font-mono text-xs font-bold tabular-nums">
                    {boxCount}
                  </span>
                  <button
                    type="button"
                    onClick={() => setBoxCount((c) => c + 1)}
                    className="flex h-7 w-7 items-center justify-center rounded-full"
                    style={{
                      backgroundColor: palette.primary,
                      color: palette.primaryText,
                    }}
                  >
                    <Plus className="h-3 w-3" />
                  </button>
                </div>
              </div>
            </div>

            <div
              className="flex items-center justify-between rounded-2xl border p-3.5"
              style={{
                backgroundColor: palette.cardBg,
                borderColor: palette.borderColor,
              }}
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
              style={{
                backgroundColor: palette.darkPillBg,
                color: palette.darkPillText,
              }}
            >
              <div>
                <div className="text-left font-bold">{bp.cart.ctaLabel}</div>
                <div className="text-left text-[10px] opacity-80 tabular-nums">
                  {boxCount}x ({formatBRL(subtotal)})
                </div>
              </div>
              <ArrowRight className="h-4 w-4" />
            </button>
          </>
        )}

        {/* TELA 4: AGENDAR / FINALIZAR */}
        {screen === "checkout" && (
          <>
            {/* Como quer receber */}
            <div
              className="rounded-2xl border p-3.5"
              style={{
                backgroundColor: palette.cardBg,
                borderColor: palette.borderColor,
              }}
            >
              <div className="mb-2 text-xs font-extrabold">
                Como deseja prosseguir?
              </div>
              <div className="grid grid-cols-2 gap-2">
                {bp.checkout.modeOptions.map((label, idx) => {
                  const active = deliveryMode === idx;
                  return (
                    <button
                      key={label}
                      type="button"
                      onClick={() => setDeliveryMode(idx)}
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
                      {idx === 0 ? (
                        <Bike className="h-3.5 w-3.5" />
                      ) : (
                        <Store className="h-3.5 w-3.5" />
                      )}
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

            {/* Dia e Horário */}
            <div
              className="rounded-2xl border p-3.5"
              style={{
                backgroundColor: palette.cardBg,
                borderColor: palette.borderColor,
              }}
            >
              <div className="mb-2 flex items-center justify-between">
                <span className="text-xs font-extrabold">
                  Escolha o dia e horário
                </span>
                <Calendar className="h-3.5 w-3.5 opacity-60" />
              </div>

              <div className="grid grid-cols-4 gap-1.5">
                {bp.checkout.days.slice(0, 4).map((d, idx) => {
                  const active = selectedDayIdx === idx;
                  return (
                    <button
                      key={`${d.weekday}-${d.day}`}
                      type="button"
                      onClick={() => setSelectedDayIdx(idx)}
                      className="rounded-xl py-2 text-center"
                      style={
                        active
                          ? {
                              backgroundColor: palette.darkPillBg,
                              color: palette.darkPillText,
                            }
                          : { backgroundColor: palette.mutedBg }
                      }
                    >
                      <div className="text-[9px] opacity-80">{d.weekday}</div>
                      <div className="font-mono text-sm font-black">{d.day}</div>
                    </button>
                  );
                })}
              </div>

              <div className="mt-2.5 grid grid-cols-3 gap-1.5">
                {bp.checkout.timeSlots.slice(0, 6).map((slot, idx) => {
                  const active = selectedTimeIdx === idx;
                  return (
                    <button
                      key={slot}
                      type="button"
                      onClick={() => setSelectedTimeIdx(idx)}
                      className="h-8 rounded-lg font-mono text-[11px] font-bold"
                      style={
                        active
                          ? {
                              backgroundColor: palette.primary,
                              color: palette.primaryText,
                            }
                          : { backgroundColor: palette.mutedBg }
                      }
                    >
                      {slot}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Pagamento */}
            <div
              className="rounded-2xl border p-3.5"
              style={{
                backgroundColor: palette.cardBg,
                borderColor: palette.borderColor,
              }}
            >
              <div className="mb-2 text-xs font-extrabold">
                Forma de pagamento
              </div>
              <div className="space-y-1.5">
                {bp.checkout.paymentMethods.map((pm, idx) => {
                  const active = selectedPayIdx === idx;
                  return (
                    <button
                      key={pm.name}
                      type="button"
                      onClick={() => setSelectedPayIdx(idx)}
                      className="flex w-full items-center justify-between rounded-xl border px-3 py-2 text-left"
                      style={
                        active
                          ? {
                              borderColor: palette.primary,
                              backgroundColor: palette.mutedBg,
                            }
                          : { borderColor: palette.borderColor }
                      }
                    >
                      <div>
                        <div className="flex items-center gap-1.5 text-xs font-bold">
                          <CreditCard className="h-3.5 w-3.5 opacity-75" />
                          {pm.name}
                        </div>
                        <div
                          className="text-[10px]"
                          style={{ color: palette.textMuted }}
                        >
                          {pm.detail}
                        </div>
                      </div>
                      {active && (
                        <CheckCircle2
                          className="h-4 w-4 shrink-0"
                          style={{ color: palette.secondary }}
                        />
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
                  <span>Total</span>
                  <span className="font-mono tabular-nums">{formatBRL(grandTotal)}</span>
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => go("tracking")}
              className="flex h-11 w-full items-center justify-center gap-2 rounded-2xl text-xs font-bold"
              style={{
                backgroundColor: palette.secondary,
                color: palette.secondaryText,
              }}
            >
              <Check className="h-4 w-4" />
              {bp.checkout.ctaLabel} ({formatBRL(grandTotal)})
            </button>
          </>
        )}

        {/* TELA 5: ACOMPANHAR EM TEMPO REAL */}
        {screen === "tracking" && (
          <>
            <div
              className="flex items-center justify-between rounded-2xl p-4"
              style={{
                backgroundColor: palette.darkPillBg,
                color: palette.darkPillText,
              }}
            >
              <div>
                <div className="text-[10px] font-bold opacity-75">
                  {bp.tracking.etaTitle}
                </div>
                <div className="mt-0.5 font-mono text-2xl font-black">
                  {bp.tracking.etaValue}
                </div>
                <div className="mt-1 text-[11px] opacity-85">
                  {bp.tracking.statusHeadline}
                </div>
              </div>
              <Clock className="h-8 w-8 opacity-80" />
            </div>

            <div
              className="rounded-2xl border p-4"
              style={{
                backgroundColor: palette.cardBg,
                borderColor: palette.borderColor,
              }}
            >
              <div className="mb-3 text-xs font-extrabold">
                Etapas ({bp.tracking.orderCode})
              </div>
              <div className="space-y-3.5">
                {bp.tracking.steps.map((st, idx) => (
                  <div key={st.title} className="flex items-start gap-3">
                    <span
                      className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[10px] font-bold"
                      style={
                        st.state === "done"
                          ? {
                              backgroundColor: palette.darkPillBg,
                              color: palette.darkPillText,
                            }
                          : st.state === "current"
                            ? {
                                backgroundColor: palette.secondary,
                                color: palette.secondaryText,
                              }
                            : {
                                backgroundColor: palette.mutedBg,
                                color: palette.textMuted,
                              }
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
                      <div
                        className="text-[10px]"
                        style={{ color: palette.textMuted }}
                      >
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
              style={{
                backgroundColor: palette.darkPillBg,
                color: palette.darkPillText,
              }}
            >
              <div className="flex items-center gap-2.5">
                <span
                  className="flex h-8 w-8 items-center justify-center rounded-xl"
                  style={{
                    backgroundColor: palette.primary,
                    color: palette.primaryText,
                  }}
                >
                  <MessageCircle className="h-4 w-4" />
                </span>
                <div>
                  <div className="text-xs font-bold">{bp.tracking.contactTitle}</div>
                  <div className="text-[10px] opacity-75">
                    {bp.tracking.contactSubtitle}
                  </div>
                </div>
              </div>
              <ArrowRight className="h-4 w-4" />
            </a>
          </>
        )}

        {/* TELA 6: PAINEL DA LOJA / GESTÃO DO DONO */}
        {screen === "owner" && (
          <>
            <div
              className="rounded-2xl p-3.5"
              style={{
                backgroundColor: palette.darkPillBg,
                color: palette.darkPillText,
              }}
            >
              <div className="text-[10px] font-bold opacity-75">
                {bp.ownerPanel.eyebrow}
              </div>
              <div className="mt-2 grid grid-cols-3 gap-2">
                {bp.ownerPanel.metrics.map((m, idx) => (
                  <div
                    key={m.label}
                    className="rounded-xl p-2.5"
                    style={
                      idx === 0
                        ? {
                            backgroundColor: palette.primary,
                            color: palette.primaryText,
                          }
                        : { backgroundColor: "rgba(255,255,255,0.08)" }
                    }
                  >
                    <div className="font-mono text-lg font-black tabular-nums">
                      {m.count}
                    </div>
                    <div className="text-[10px] font-semibold opacity-90">
                      {m.label}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="space-y-3">
              {bp.ownerPanel.orders.map((ord) => {
                const isAccepted = Boolean(acceptedOrders[ord.code]);
                return (
                  <div
                    key={ord.code}
                    className="rounded-2xl border p-3.5"
                    style={{
                      backgroundColor: palette.cardBg,
                      borderColor: palette.borderColor,
                    }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-black">{ord.code}</span>
                      <span
                        className="rounded-full px-2.5 py-0.5 text-[10px] font-extrabold"
                        style={{
                          backgroundColor: isAccepted
                            ? palette.successBg
                            : palette.primary,
                          color: isAccepted ? palette.successText : palette.primaryText,
                        }}
                      >
                        {isAccepted ? "EM PREPARO" : ord.tag}
                      </span>
                    </div>

                    <div className="mt-1.5 text-xs font-bold">{ord.customerName}</div>
                    <div
                      className="text-[10px]"
                      style={{ color: palette.textMuted }}
                    >
                      {ord.addressLine} • {ord.timeInfo}
                    </div>

                    <div
                      className="mt-2.5 space-y-1.5 border-t pt-2.5"
                      style={{ borderColor: palette.borderColor }}
                    >
                      {ord.items.map((it) => {
                        const key = `${ord.code}-${it.name}`;
                        const done = Boolean(checkedOrderItems[key]);
                        return (
                          <button
                            key={it.name}
                            type="button"
                            onClick={() =>
                              setCheckedOrderItems((prev) => ({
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
                          setAcceptedOrders((prev) => ({
                            ...prev,
                            [ord.code]: !prev[ord.code],
                          }))
                        }
                        className="inline-flex h-8 items-center gap-1.5 rounded-xl px-3 text-[11px] font-bold"
                        style={{
                          backgroundColor: isAccepted
                            ? palette.successBg
                            : palette.primary,
                          color: isAccepted ? palette.successText : palette.primaryText,
                        }}
                      >
                        <Check className="h-3.5 w-3.5" />
                        {isAccepted ? "Aceito" : ord.primaryAction}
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
        style={{
          backgroundColor: palette.cardBg,
          borderColor: palette.borderColor,
        }}
      >
        {(
          [
            { id: "home", label: "Início", icon: Store },
            { id: "builder", label: "Montar", icon: Package },
            { id: "tracking", label: "Pedidos", icon: Receipt },
            { id: "owner", label: "Loja", icon: ChefHat },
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
              style={
                active
                  ? { color: palette.secondary }
                  : { color: palette.textMuted }
              }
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

export function SketchShowcase({
  blueprint,
  defaultView = "mobile",
}: {
  blueprint: SketchBlueprint;
  defaultView?: "mobile" | "gallery" | "desktop";
}) {
  const [viewMode, setViewMode] = useState<"mobile" | "gallery" | "desktop">(
    defaultView
  );
  const [activeScreen, setActiveScreen] = useState<SketchScreenId>("home");

  const palette = useMemo(() => derivePalette(blueprint), [blueprint]);

  return (
    <div className="space-y-4">
      {/* Controles de Apresentação */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex gap-1 overflow-x-auto pb-0.5">
          {viewMode === "mobile" &&
            SCREEN_TABS.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveScreen(t.id)}
                className={`h-8 shrink-0 rounded-lg border px-2.5 text-xs font-medium transition-colors ${
                  activeScreen === t.id
                    ? "border-crimson bg-crimson/15 text-ink"
                    : "border-subtle bg-canvas text-ink-secondary hover:text-ink"
                }`}
              >
                {t.label}
              </button>
            ))}
        </div>

        <div className="flex items-center gap-1 rounded-lg border border-subtle bg-canvas p-1">
          {(
            [
              { id: "mobile", label: "Interativo", icon: Smartphone },
              { id: "gallery", label: "Galeria 6 Telas", icon: LayoutGrid },
              { id: "desktop", label: "Web", icon: Monitor },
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
                    ? "bg-crimson text-ink"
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
        <div className="flex justify-center rounded-2xl bg-canvas px-3 py-6">
          <div className="h-[660px] w-full max-w-[350px] overflow-hidden rounded-[34px] border-4 border-strong bg-surface">
            <PhoneScreenContent
              bp={blueprint}
              palette={palette}
              screen={activeScreen}
              onNavigate={setActiveScreen}
              interactive
            />
          </div>
        </div>
      )}

      {/* MODO 2: GALERIA DE 6 TELAS (APRESENTAÇÃO PARA O CLIENTE) */}
      {viewMode === "gallery" && (
        <div className="grid grid-cols-1 gap-5 rounded-2xl bg-canvas p-4 sm:grid-cols-2 xl:grid-cols-3">
          {SCREEN_TABS.map((t) => (
            <div key={t.id} className="flex flex-col items-center gap-2.5">
              <div className="flex w-full max-w-[320px] items-center justify-between text-xs">
                <span className="font-semibold text-ink">{t.label}</span>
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
                  onNavigate={(next) => {
                    setActiveScreen(next);
                    setViewMode("mobile");
                  }}
                  interactive
                />
              </div>
            </div>
          ))}
        </div>
      )}

      {/* MODO 3: WEB / DESKTOP (Lado a lado Vitrine + Configurador + Painel da Loja) */}
      {viewMode === "desktop" && (
        <div className="grid grid-cols-1 gap-4 rounded-2xl bg-canvas p-4 lg:grid-cols-3">
          {(["home", "builder", "owner"] as SketchScreenId[]).map((sid) => (
            <div
              key={sid}
              className="h-[600px] overflow-hidden rounded-2xl border border-subtle"
            >
              <PhoneScreenContent
                bp={blueprint}
                palette={palette}
                screen={sid}
                onNavigate={setActiveScreen}
                interactive
              />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
