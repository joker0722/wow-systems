import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth";
import { userHasBrandAccess } from "@/lib/brand";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;
  const { user } = auth;

  const { id } = await context.params;
  const lead = await prisma.lead.findUnique({
    where: { id },
    select: { id: true, brand: true, status: true, assignedToId: true },
  });

  if (!lead) {
    return NextResponse.json({ error: "Lead não encontrado." }, { status: 404 });
  }

  if (!userHasBrandAccess(user.brandAccess, lead.brand)) {
    return NextResponse.json(
      { error: "Sem permissão para visualizar o histórico deste lead." },
      { status: 403 }
    );
  }

  if (
    user.role === "VENDEDOR" &&
    lead.status !== "DISPONIVEL" &&
    lead.assignedToId !== user.id
  ) {
    return NextResponse.json(
      { error: "Sem permissão para visualizar o histórico deste lead." },
      { status: 403 }
    );
  }

  const activities = await prisma.leadActivity.findMany({
    where: { leadId: id },
    orderBy: { createdAt: "desc" },
    take: 30,
    include: {
      actor: {
        select: { id: true, name: true, role: true },
      },
    },
  });

  return NextResponse.json({ activities });
}
