"use client";

import React, { useEffect, useState } from "react";
import { Moon, Sun } from "lucide-react";

type ThemeMode = "dark" | "light";

const STORAGE_KEY = "wow_theme";
const EVENT_NAME = "wow-theme-change";

function readDomTheme(): ThemeMode {
  if (typeof document === "undefined") return "dark";
  return document.documentElement.classList.contains("dark") ? "dark" : "light";
}

function applyTheme(next: ThemeMode) {
  if (typeof document === "undefined") return;
  document.documentElement.classList.toggle("dark", next === "dark");
  try {
    window.localStorage.setItem(STORAGE_KEY, next);
  } catch {
    // ignora storage bloqueado
  }
  window.dispatchEvent(new CustomEvent<ThemeMode>(EVENT_NAME, { detail: next }));
}

export function ThemeToggle({
  variant = "icon",
}: {
  variant?: "icon" | "pill" | "full";
}) {
  const [theme, setTheme] = useState<ThemeMode>("dark");

  useEffect(() => {
    setTheme(readDomTheme());
    const onThemeChange = (e: Event) => {
      const custom = e as CustomEvent<ThemeMode>;
      if (custom.detail === "dark" || custom.detail === "light") {
        setTheme(custom.detail);
      } else {
        setTheme(readDomTheme());
      }
    };
    window.addEventListener(EVENT_NAME, onThemeChange);
    return () => window.removeEventListener(EVENT_NAME, onThemeChange);
  }, []);

  const toggle = () => {
    const next: ThemeMode = theme === "dark" ? "light" : "dark";
    setTheme(next);
    applyTheme(next);
  };

  const isDark = theme === "dark";
  const label = isDark ? "Mudar para tema claro" : "Mudar para tema escuro";

  if (variant === "full") {
    return (
      <button
        type="button"
        onClick={toggle}
        aria-label={label}
        title={label}
        className="flex h-9 w-full items-center justify-between rounded-lg border border-subtle bg-canvas px-3 text-xs font-medium text-ink transition-colors hover:border-strong"
      >
        <span className="inline-flex items-center gap-2">
          {isDark ? (
            <Moon className="h-3.5 w-3.5 text-crimson" />
          ) : (
            <Sun className="h-3.5 w-3.5 text-crimson" />
          )}
          <span>{isDark ? "Tema escuro" : "Tema claro"}</span>
        </span>
        <span className="rounded-md bg-elevated px-1.5 py-0.5 text-[10px] font-semibold text-ink-secondary">
          {isDark ? "Claro" : "Escuro"}
        </span>
      </button>
    );
  }

  if (variant === "pill") {
    return (
      <button
        type="button"
        onClick={toggle}
        aria-label={label}
        title={label}
        className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-subtle bg-surface px-3 text-xs font-medium text-ink-secondary transition-colors hover:border-strong hover:text-ink"
      >
        {isDark ? (
          <Sun className="h-3.5 w-3.5 text-amber-brand" />
        ) : (
          <Moon className="h-3.5 w-3.5 text-crimson" />
        )}
        <span>{isDark ? "Tema claro" : "Tema escuro"}</span>
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={label}
      title={label}
      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-subtle bg-canvas text-ink-secondary transition-colors hover:border-strong hover:text-ink"
    >
      {isDark ? (
        <Sun className="h-4 w-4 text-amber-brand" />
      ) : (
        <Moon className="h-4 w-4 text-crimson" />
      )}
    </button>
  );
}
