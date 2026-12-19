import { prisma } from "@/lib/prisma";

export type LeadActivityType =
  | "CREATED"
  | "CLAIMED"
  | "CONTACTED"
  | "STATUS_CHANGED"
  | "FOLLOW_UP_SET"
  | "NOTE_SAVED"
  | "TRANSFERRED"
  | "RELEASED"
  | "SALE_CLOSED";

export async function logLeadActivity(params: {
  leadId: string;
  actorId?: string | null;
  type: LeadActivityType;
  description: string;
}): Promise<void> {
  try {
    await prisma.leadActivity.create({
      data: {
        leadId: params.leadId,
        actorId: params.actorId ?? null,
        type: params.type,
        description: params.description.slice(0, 300),
      },
    });
  } catch {
    // Registro de auditoria nunca deve bloquear o fluxo comercial principal
  }
}
