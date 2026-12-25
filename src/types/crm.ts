import type { BrandAccess, BrandKey } from "@/lib/brand";

export type { BrandAccess, BrandKey };

export type UserRole = "ADMIN" | "VENDEDOR";

export type CurrentUser = {
  id: string;
  name: string;
  role: UserRole;
  brandAccess: BrandAccess;
  activeBrand: BrandKey;
  dailyGoal: number;
};

export type RateLimitInfo = {
  ip: string;
  blocked: boolean;
  failedAttempts: number;
  remainingAttempts: number;
  strikeCount: number;
  lockedUntil: string | null;
  remainingSeconds: number;
};

export type AiConfigStatus = {
  configured: boolean;
  model: string;
  source: "db" | "env" | "none";
  maskedKey: string | null;
  placesConfigured?: boolean;
  placesMaskedKey?: string | null;
};

export type LeadOriginSource =
  | "osm"
  | "google_places"
  | "gemini_web"
  | "gemini_fallback"
  | "csv"
  | "manual"
  | "unknown";

export type DiscoveredLeadCandidate = {
  companyName: string;
  niche: string;
  phone: string;
  city: string;
  state: string;
  address: string | null;
  googleMapsUrl: string | null;
  websiteUrl: string | null;
  hasWebsite: boolean;
  difficulties: string[];
  notes: string | null;
  source?: LeadOriginSource;
  grounded?: boolean;
};

export type PreviewReferenceItem = {
  id: string;
  name: string;
  niche: string;
  description: string | null;
  createdAt: string;
};

export type LeadPreviewRef = {
  id: string;
  slug: string;
  templateType: "RESTAURANTE" | "CLINICA" | "SERVICOS_LOCAIS" | "GEMINI_AI";
  accentColor: string;
  companyName: string;
  createdAt: string;
};

export type LeadSaleRef = {
  id: string;
  amount: number;
  status: "PENDENTE" | "APROVADO" | "REJEITADO";
  paymentMethod: "PIX" | "CARTAO" | "BOLETO" | "DINHEIRO";
  createdAt: string;
};

export type LeadItem = {
  id: string;
  brand?: BrandKey;
  companyName: string;
  niche: string;
  phone: string;
  city: string;
  state: string;
  address: string | null;
  googleMapsUrl: string | null;
  difficulties: string;
  difficultiesList: string[];
  hasWebsite: boolean;
  websiteUrl: string | null;
  status:
    | "DISPONIVEL"
    | "EM_ATENDIMENTO"
    | "CONTATADO"
    | "NEGOCIACAO"
    | "FECHADO"
    | "PERDIDO";
  assignedToId: string | null;
  assignedTo: { id: string; name: string; role: string } | null;
  assignedAt: string | null;
  contactedAt: string | null;
  nextFollowUpAt?: string | null;
  followUpNote?: string | null;
  lossReason?: string | null;
  notes: string | null;
  createdAt: string;
  previews?: LeadPreviewRef[];
  sales?: LeadSaleRef[];
};

export type LeadActivityItem = {
  id: string;
  leadId: string;
  type: string;
  description: string;
  createdAt: string;
  actor: {
    id: string;
    name: string;
    role: string;
  } | null;
};

export type WorkspaceKpis = {
  freeLeadsCount: number;
  myActiveCount: number;
  contactedTodayCount: number;
  dailyGoal: number;
  monthRevenueApproved: number;
  monthRevenuePending: number;
  followUpsDueCount?: number;
};

export type ScriptItem = {
  id: string;
  brand?: BrandKey;
  title: string;
  category: "PRIMEIRA_MENSAGEM" | "SEM_SITE" | "SITE_ANTIGO" | "VALORES" | "FOLLOW_UP" | "GERAL";
  content: string;
  priceInfo: string | null;
  createdAt: string;
};

export type SaleItem = {
  id: string;
  brand?: BrandKey;
  leadId: string;
  sellerId: string;
  amount: number;
  paymentMethod: "PIX" | "CARTAO" | "BOLETO" | "DINHEIRO";
  receiptUrl: string;
  receiptOriginalName: string | null;
  receiptMimeType: string | null;
  status: "PENDENTE" | "APROVADO" | "REJEITADO";
  notes: string | null;
  reviewedAt: string | null;
  createdAt: string;
  lead: {
    id: string;
    companyName: string;
    city: string;
    state: string;
    niche: string;
    phone: string;
  };
  seller: {
    id: string;
    name: string;
    role: string;
  };
  reviewedBy?: {
    id: string;
    name: string;
  } | null;
};

export type SalesSummary = {
  monthRevenueApproved: number;
  monthRevenuePending: number;
  totalApprovedAllTime: number;
  approvedCount: number;
  pendingCount: number;
  rejectedCount: number;
  averageTicket: number;
  commissionPct?: number;
  myCommissionApproved?: number;
  monthlyRevenueGoal?: number;
  myGoalPct?: number;
  conversionRate?: number;
  funnel?: {
    totalLeads: number;
    availableCount: number;
    inProgressCount: number;
    contactedCount: number;
    negotiationCount: number;
    closedCount: number;
    lostCount: number;
    lossBreakdown: Array<{ reason: string; count: number }>;
  };
  sellerRanking?: Array<{
    sellerId: string;
    sellerName: string;
    approvedTotal: number;
    monthApprovedTotal: number;
    pendingTotal: number;
    salesCount: number;
    commissionPct: number;
    commissionAmount: number;
    monthlyRevenueGoal: number;
    goalPct: number;
  }>;
};

export type SitePreviewItem = {
  id: string;
  slug: string;
  leadId: string | null;
  referenceId?: string | null;
  templateType:
    | "RESTAURANTE"
    | "CLINICA"
    | "SERVICOS_LOCAIS"
    | "DELIVERY"
    | "AGENDAMENTO"
    | "CATALOGO_ORCAMENTO"
    | "INSTITUCIONAL"
    | "GEMINI_AI";
  companyName: string;
  accentColor: string;
  city: string | null;
  phone: string | null;
  tagline: string | null;
  blueprintJson?: string | null;
  generatedHtml?: string | null;
  createdAt: string;
  lead?: {
    id: string;
    companyName: string;
    city: string;
    state: string;
  } | null;
  createdBy?: {
    id: string;
    name: string;
  } | null;
};

export type DeviceCredentialItem = {
  id: string;
  credentialId: string;
  deviceName: string;
  deviceType?: string;
  backedUp?: boolean;
  lastUsedAt: string | null;
  createdAt: string;
};

export type AdminUserItem = {
  id: string;
  name: string;
  role: UserRole;
  brandAccess: BrandAccess;
  active: boolean;
  dailyGoal: number;
  monthlyRevenueGoal?: number;
  commissionPct?: number;
  createdAt: string;
  deviceCredentials?: Array<{
    id: string;
    deviceName: string;
    lastUsedAt: string | null;
    createdAt: string;
  }>;
  _count?: {
    leads: number;
    sales: number;
    deviceCredentials?: number;
  };
};

export type ProposalItem = {
  id: string;
  slug: string;
  leadId: string | null;
  companyName: string;
  niche: string;
  title: string;
  price: number;
  deliveryDays: number;
  paymentTerms: string;
  sellerName: string;
  viewsCount: number;
  acceptedAt: string | null;
  createdAt: string;
};

export type AdminRateLimitItem = {
  id: string;
  ip: string;
  failedAttempts: number;
  windowStart: string;
  lockedUntil: string | null;
  strikeCount: number;
  updatedAt: string;
  isBlocked: boolean;
  remainingSeconds: number;
};

export type AdminLoginAttemptItem = {
  id: string;
  ip: string;
  success: boolean;
  userId: string | null;
  userAgent: string | null;
  createdAt: string;
  user: { id: string; name: string; role: string } | null;
};

export type NavSection =
  | "operations"
  | "regional"
  | "mine"
  | "free"
  | "ai"
  | "scripts"
  | "billing"
  | "previews"
  | "admin";
