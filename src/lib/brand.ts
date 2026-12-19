export const BRAND_KEYS = ["WOW", "VENDRA"] as const;
export type BrandKey = (typeof BRAND_KEYS)[number];

export const BRAND_ACCESS_VALUES = ["WOW", "VENDRA", "BOTH"] as const;
export type BrandAccess = (typeof BRAND_ACCESS_VALUES)[number];

export const ACTIVE_BRAND_COOKIE_NAME = "wow_active_brand";
export const BRAND_STORAGE_KEY = "crm_brand";
export const BRAND_CHANGE_EVENT = "crm-brand-change";

export type BrandMeta = {
  key: BrandKey;
  name: string;
  shortName: string;
  titlePrimary: string;
  titleAccent: string;
  subtitle: string;
  pageTitle: string;
  logoLight: string;
  logoDark: string;
  leadsExportFilename: string;
  salesExportPrefix: string;
  backupPrefix: string;
};

export const BRAND_META: Record<BrandKey, BrandMeta> = {
  WOW: {
    key: "WOW",
    name: "WOW Systems",
    shortName: "WOW",
    titlePrimary: "WOW",
    titleAccent: "Systems",
    subtitle: "PROSPECÇÃO & VENDAS",
    pageTitle: "WOW Systems | Prospecção & Vendas",
    logoLight: "/brand/wow-logo.png",
    logoDark: "/brand/wow-logo-dark.png",
    leadsExportFilename: "wow-systems-leads.csv",
    salesExportPrefix: "wow-faturamento",
    backupPrefix: "wow-systems-backup",
  },
  VENDRA: {
    key: "VENDRA",
    name: "Vendra",
    shortName: "Vendra",
    titlePrimary: "VENDRA",
    titleAccent: "",
    subtitle: "PROSPECÇÃO & VENDAS",
    pageTitle: "Vendra | Prospecção & Vendas",
    logoLight: "/brand/vendra-logo.svg",
    logoDark: "/brand/vendra-logo-dark.svg",
    leadsExportFilename: "vendra-leads.csv",
    salesExportPrefix: "vendra-faturamento",
    backupPrefix: "vendra-backup",
  },
};

export const BRAND_ACCESS_META: Record<
  BrandAccess,
  { label: string; shortLabel: string; description: string }
> = {
  WOW: {
    label: "WOW Systems",
    shortLabel: "WOW",
    description: "Acesso exclusivo ao visual e base da WOW Systems",
  },
  VENDRA: {
    label: "Vendra",
    shortLabel: "Vendra",
    description: "Acesso exclusivo ao visual e base da Vendra",
  },
  BOTH: {
    label: "WOW + Vendra",
    shortLabel: "Ambas",
    description: "Pode alternar livremente entre WOW Systems e Vendra",
  },
};

export function normalizeBrandKey(value?: string | null): BrandKey {
  return value?.toUpperCase() === "VENDRA" ? "VENDRA" : "WOW";
}

export function normalizeBrandAccess(value?: string | null): BrandAccess {
  const upper = value?.toUpperCase();
  if (upper === "VENDRA") return "VENDRA";
  if (upper === "BOTH") return "BOTH";
  return "WOW";
}

export function userHasBrandAccess(
  brandAccess: BrandAccess,
  targetBrand: string | null | undefined
): boolean {
  const normalizedTarget = normalizeBrandKey(targetBrand);
  return brandAccess === "BOTH" || brandAccess === normalizedTarget;
}

export function resolveActiveBrand(
  brandAccess: BrandAccess,
  requestedBrand?: string | null
): BrandKey {
  if (brandAccess === "WOW") return "WOW";
  if (brandAccess === "VENDRA") return "VENDRA";
  return normalizeBrandKey(requestedBrand);
}

export function getBrandMeta(brand: BrandKey): BrandMeta {
  return BRAND_META[brand];
}

export function applyBrandToDocument(brand: BrandKey): void {
  if (typeof document === "undefined") return;
  const attrValue = brand === "VENDRA" ? "vendra" : "wow";
  document.documentElement.dataset.brand = attrValue;
  document.title = BRAND_META[brand].pageTitle;
  try {
    window.localStorage.setItem(BRAND_STORAGE_KEY, brand);
  } catch {
    // ignora em contextos restritos
  }
  window.dispatchEvent(new CustomEvent(BRAND_CHANGE_EVENT, { detail: brand }));
}

export function readStoredBrand(): BrandKey {
  if (typeof window === "undefined") return "WOW";
  const attr = document.documentElement.dataset.brand;
  if (attr === "vendra") return "VENDRA";
  if (attr === "wow") return "WOW";
  try {
    const saved = window.localStorage.getItem(BRAND_STORAGE_KEY);
    return normalizeBrandKey(saved);
  } catch {
    return "WOW";
  }
}
