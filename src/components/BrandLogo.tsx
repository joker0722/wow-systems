import React from "react";
import Link from "next/link";

type BrandLogoProps = {
  compact?: boolean;
  href?: string;
  onClick?: () => void;
  title?: string;
};

export function BrandLogo({
  compact = false,
  href = "/",
  onClick,
  title = "Voltar para a página inicial",
}: BrandLogoProps) {
  const inner = (
    <span className="flex items-center gap-3 select-none">
      <span className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-subtle bg-surface p-1.5 dark:border-strong/50 dark:bg-elevated">
        {/* Tema claro: logo escura */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/brand/wow-logo.png"
          alt="WOW Systems"
          width={34}
          height={34}
          className="block h-full w-full object-contain dark:hidden"
        />
        {/* Tema escuro: logo branca */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/brand/wow-logo-dark.png"
          alt="WOW Systems"
          width={34}
          height={34}
          className="hidden h-full w-full object-contain dark:block"
        />
      </span>
      {!compact && (
        <span className="min-w-0 text-left leading-tight">
          <span className="block text-base font-bold tracking-tight text-ink">
            WOW <span className="text-crimson">Systems</span>
          </span>
          <span className="block text-[10px] font-semibold text-ink-secondary">
            PROSPECÇÃO &amp; VENDAS
          </span>
        </span>
      )}
    </span>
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
