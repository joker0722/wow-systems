import React from "react";
import Link from "next/link";
import type { BrandKey } from "@/lib/brand";

type BrandLogoProps = {
  brand?: BrandKey;
  compact?: boolean;
  href?: string;
  onClick?: () => void;
  title?: string;
};

function BrandInner({
  variant,
  compact,
  extraClass = "",
}: {
  variant: BrandKey;
  compact: boolean;
  extraClass?: string;
}) {
  const isVendra = variant === "VENDRA";

  return (
    <span className={`flex items-center gap-3 select-none ${extraClass}`}>
      <span className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-subtle bg-surface p-1.5 dark:border-strong/50 dark:bg-elevated">
        {isVendra ? (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/brand/vendra-logo.svg"
              alt="Vendra"
              width={34}
              height={34}
              className="block h-full w-full object-contain dark:hidden"
            />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/brand/vendra-logo-dark.svg"
              alt="Vendra"
              width={34}
              height={34}
              className="hidden h-full w-full object-contain dark:block"
            />
          </>
        ) : (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/brand/wow-logo.png"
              alt="WOW Systems"
              width={34}
              height={34}
              className="block h-full w-full object-contain dark:hidden"
            />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/brand/wow-logo-dark.png"
              alt="WOW Systems"
              width={34}
              height={34}
              className="hidden h-full w-full object-contain dark:block"
            />
          </>
        )}
      </span>
      {!compact && (
        <span className="min-w-0 text-left leading-tight">
          {isVendra ? (
            <span className="block font-display text-base font-bold tracking-[0.12em] text-ink">
              VENDRA
            </span>
          ) : (
            <span className="block text-base font-bold tracking-tight text-ink">
              WOW <span className="text-crimson">Systems</span>
            </span>
          )}
          <span className="block text-[10px] font-semibold text-ink-secondary">
            PROSPECÇÃO &amp; VENDAS
          </span>
        </span>
      )}
    </span>
  );
}

export function BrandLogo({
  brand,
  compact = false,
  href = "/",
  onClick,
  title = "Voltar para a página inicial",
}: BrandLogoProps) {
  const inner = brand ? (
    <BrandInner variant={brand} compact={compact} />
  ) : (
    <>
      <BrandInner variant="WOW" compact={compact} extraClass="brand-wow-only" />
      <BrandInner variant="VENDRA" compact={compact} extraClass="brand-vendra-only" />
    </>
  );

  const interactiveClass =
    "group inline-flex items-center rounded-xl transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-crimson";

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        title={title}
        aria-label={title}
        className={interactiveClass}
      >
        {inner}
      </button>
    );
  }

  return (
    <Link href={href} title={title} aria-label={title} className={interactiveClass}>
      {inner}
    </Link>
  );
}
