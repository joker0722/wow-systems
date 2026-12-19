import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { validateSameOrigin } from "@/lib/security";
import { importLeadsFromCsv } from "@/services/prospecting";

const MAX_CSV_BYTES = 2 * 1024 * 1024; // 2MB

export async function POST(request: NextRequest) {
  if (!validateSameOrigin(request)) {
    return NextResponse.json({ error: "Origem inválida." }, { status: 403 });
  }

  const auth = await requireAdmin();
  if (auth.error) return auth.error;

  const contentType = request.headers.get("content-type") || "";
  let csvText = "";

  if (contentType.includes("multipart/form-data")) {
    const formData = await request.formData();
    const file = formData.get("file");
    if (!(file instanceof File)) {
      return NextResponse.json({ error: "Envie um arquivo CSV válido." }, { status: 400 });
    }
    if (file.size > MAX_CSV_BYTES) {
      return NextResponse.json({ error: "Arquivo CSV excede o limite de 2 MB." }, { status: 400 });
    }
    csvText = await file.text();
  } else {
    try {
      const body = (await request.json()) as { csv?: unknown };
      if (typeof body.csv !== "string" || body.csv.length > MAX_CSV_BYTES) {
        return NextResponse.json({ error: "Conteúdo CSV inválido." }, { status: 400 });
      }
      csvText = body.csv;
    } catch {
      return NextResponse.json({ error: "Corpo da requisição inválido." }, { status: 400 });
    }
  }

  const result = await importLeadsFromCsv(csvText, auth.user.activeBrand);
  return NextResponse.json(result, { status: result.imported > 0 ? 201 : 400 });
}
