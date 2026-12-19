"use client";

import React from "react";
import {
  CalendarCheck,
  CheckCircle2,
  Clock,
  MapPin,
  MessageCircle,
  Phone,
  ShieldCheck,
  Sparkles,
  UtensilsCrossed,
  Wrench,
} from "lucide-react";
import { buildWhatsAppUrl, formatPhoneBR, PREVIEW_TEMPLATE_META } from "@/lib/constants";
import type { PreviewTemplateType } from "@/lib/constants";

export type PreviewCanvasProps = {
  templateType: PreviewTemplateType;
  companyName: string;
  accentColor: string;
  city?: string | null;
  phone?: string | null;
  tagline?: string | null;
  compact?: boolean;
};

export function SitePreviewCanvas({
  templateType,
  companyName,
  accentColor,
  city,
  phone,
  tagline,
  compact = false,
}: PreviewCanvasProps) {
  const safeColor = /^#[0-9A-Fa-f]{6}$/.test(accentColor) ? accentColor : "#E11D48";
  const displayName = companyName.trim() || "Sua Empresa";
  const displayCity = city?.trim() || "Americana - SP";
  const displayTagline =
    tagline?.trim() || PREVIEW_TEMPLATE_META[templateType].defaultTagline;
  const waHref = phone
    ? buildWhatsAppUrl(phone, `Olá! Vi a prévia do site da ${displayName} e gostaria de falar com vocês.`)
    : "#";

  const content =
    templateType === "RESTAURANTE"
      ? {
          badge: "Gastronomia & Delivery",
          cta: "Fazer pedido no WhatsApp",
          secondary: "Ver cardápio",
          icon: UtensilsCrossed,
          highlights: [
            { title: "Cardápio atualizado", desc: "Pratos artesanais preparados na hora com ingredientes frescos." },
            { title: "Pedido rápido", desc: "Atendimento direto pelo WhatsApp sem taxas intermediárias." },
            { title: "Reservas & Salão", desc: "Ambiente acolhedor para família, amigos e eventos." },
          ],
          hours: "Ter a Dom • 11h30 às 23h00",
        }
      : templateType === "CLINICA"
        ? {
            badge: "Saúde & Especialidades",
            cta: "Agendar consulta no WhatsApp",
            secondary: "Nossas especialidades",
            icon: CalendarCheck,
            highlights: [
              { title: "Avaliação personalizada", desc: "Equipe especializada com plano de atendimento sob medida." },
              { title: "Tecnologia moderna", desc: "Equipamentos atualizados para diagnóstico preciso e seguro." },
              { title: "Agendamento ágil", desc: "Confirmação rápida de horários direto pelo WhatsApp." },
            ],
            hours: "Seg a Sex • 08h00 às 19h00 | Sáb • 08h00 às 13h00",
          }
        : {
            badge: "Atendimento Especializado",
            cta: "Solicitar orçamento no WhatsApp",
            secondary: "Nossos serviços",
            icon: Wrench,
            highlights: [
              { title: "Orçamento transparente", desc: "Diagnóstico claro e resposta rápida sem burocracia." },
              { title: "Garantia no serviço", desc: "Profissionais qualificados e materiais de primeira linha." },
              { title: "Atendimento local", desc: `Equipe pronta para atender ${displayCity} e região.` },
            ],
            hours: "Seg a Sáb • 08h00 às 18h30",
          };

  const Icon = content.icon;

  return (
    <div className="min-h-full w-full bg-canvas text-ink">
      {/* Header do site prévio */}
      <header className="flex items-center justify-between border-b border-subtle bg-surface px-4 py-3">
        <div className="flex min-w-0 items-center gap-2">
          <span
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-ink"
            style={{ backgroundColor: safeColor }}
          >
            <Icon className="h-4 w-4" />
          </span>
          <span className="truncate text-sm font-bold tracking-tight text-ink">
            {displayName}
          </span>
        </div>
        {!compact && (
          <a
            href={waHref}
            target={phone ? "_blank" : undefined}
            rel={phone ? "noopener noreferrer" : undefined}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold text-ink transition-opacity hover:opacity-90"
            style={{ backgroundColor: safeColor }}
          >
            <MessageCircle className="h-3.5 w-3.5" />
            WhatsApp
          </a>
        )}
      </header>

      {/* Hero */}
      <section className={compact ? "px-4 py-6" : "mx-auto max-w-4xl px-6 py-12"}>
        <div
          className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium text-ink"
          style={{
            borderColor: `${safeColor}55`,
            backgroundColor: `${safeColor}1A`,
          }}
        >
          <Sparkles className="h-3 w-3" style={{ color: safeColor }} />
          {content.badge}
        </div>

        <h1
          className={`mt-3 font-bold tracking-tight text-ink ${
            compact ? "text-xl leading-snug" : "text-3xl leading-tight sm:text-4xl"
          }`}
        >
          {displayName}
        </h1>
        <p className={`mt-2.5 max-w-xl text-ink-secondary ${compact ? "text-xs" : "text-base"}`}>
          {displayTagline}
        </p>

        <div className={`mt-5 flex flex-wrap gap-2.5 ${compact ? "flex-col" : "flex-row"}`}>
          <a
            href={waHref}
            target={phone ? "_blank" : undefined}
            rel={phone ? "noopener noreferrer" : undefined}
            className="inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-xs font-semibold text-ink transition-opacity hover:opacity-90 sm:text-sm"
            style={{ backgroundColor: safeColor }}
          >
            <MessageCircle className="h-4 w-4" />
            {content.cta}
          </a>
          <span className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-subtle bg-surface px-4 py-2.5 text-xs font-medium text-ink-secondary sm:text-sm">
            <MapPin className="h-3.5 w-3.5" style={{ color: safeColor }} />
            {displayCity}
          </span>
        </div>

        {/* Grade de diferenciais */}
        <div
          className={`mt-7 grid gap-3 ${
            compact ? "grid-cols-1" : "grid-cols-1 sm:grid-cols-3"
          }`}
        >
          {content.highlights.map((item) => (
            <div
              key={item.title}
              className="rounded-xl border border-subtle bg-surface p-4"
            >
              <CheckCircle2 className="h-4 w-4" style={{ color: safeColor }} />
              <h2 className="mt-2.5 text-sm font-semibold text-ink">{item.title}</h2>
              <p className="mt-1 text-xs leading-relaxed text-ink-secondary">{item.desc}</p>
            </div>
          ))}
        </div>

        {/* Faixa de localização e contato */}
        <div className="mt-6 rounded-xl border border-subtle bg-surface p-4">
          <div className={`flex justify-between gap-3 ${compact ? "flex-col" : "flex-row items-center"}`}>
            <div className="space-y-1.5 text-xs text-ink-secondary">
              <div className="flex items-center gap-2">
                <Clock className="h-3.5 w-3.5" style={{ color: safeColor }} />
                <span>{content.hours}</span>
              </div>
              <div className="flex items-center gap-2">
                <MapPin className="h-3.5 w-3.5" style={{ color: safeColor }} />
                <span>{displayCity}</span>
              </div>
              {phone && (
                <div className="flex items-center gap-2">
                  <Phone className="h-3.5 w-3.5" style={{ color: safeColor }} />
                  <span className="font-mono">{formatPhoneBR(phone)}</span>
                </div>
              )}
            </div>
            <div className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-brand/30 bg-emerald-brand/10 px-3 py-1.5 text-xs font-medium text-emerald-brand">
              <ShieldCheck className="h-3.5 w-3.5" />
              Site seguro HTTPS &amp; Mobile
            </div>
          </div>
        </div>
      </section>

      <footer className="border-t border-subtle px-4 py-3 text-center text-[11px] text-ink-muted">
        Prévia visual desenvolvida por WOW Systems para {displayName}
      </footer>
    </div>
  );
}
