import { NextRequest, NextResponse } from "next/server";
import fs from "node:fs/promises";
import path from "node:path";
import { get } from "@vercel/blob";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth";

const SAFE_FILENAME_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(png|jpg|pdf)$/i;

const UPLOAD_DIR = path.join(process.cwd(), "storage", "comprovantes");
const LEGACY_UPLOAD_DIR = path.join(process.cwd(), "public", "uploads", "comprovantes");

const MIME_BY_EXT: Record<string, string> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".pdf": "application/pdf",
};

function shouldUseVercelBlob(): boolean {
  return Boolean(process.env.BLOB_READ_WRITE_TOKEN || process.env.BLOB_STORE_ID);
}

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ filename: string }> }
) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;
  const { user } = auth;

  const { filename } = await context.params;

  // Bloqueio estrito contra path traversal
  if (!SAFE_FILENAME_REGEX.test(filename)) {
    return NextResponse.json({ error: "Nome de arquivo inválido." }, { status: 400 });
  }

  const receiptUrl = `/api/uploads/receipt/${filename}`;

  // Verificação de propriedade (IDOR) e isolamento de marca
  if (user.role !== "ADMIN") {
    const ownedSale = await prisma.sale.findFirst({
      where: {
        receiptUrl,
        sellerId: user.id,
        ...(user.brandAccess === "BOTH" ? {} : { brand: user.activeBrand }),
      },
      select: { id: true },
    });

    if (!ownedSale) {
      return NextResponse.json(
        { error: "Sem permissão para visualizar este comprovante." },
        { status: 403 }
      );
    }
  } else if (user.brandAccess !== "BOTH") {
    const brandSale = await prisma.sale.findFirst({
      where: {
        receiptUrl,
        brand: user.activeBrand,
      },
      select: { id: true },
    });

    if (!brandSale) {
      return NextResponse.json(
        { error: "Sem permissão para visualizar comprovantes de outra marca." },
        { status: 403 }
      );
    }
  }

  const ext = path.extname(filename).toLowerCase();
  const fallbackContentType = MIME_BY_EXT[ext] || "application/octet-stream";
  const isPdf = ext === ".pdf";
  const responseHeaders: Record<string, string> = {
    "Content-Type": fallbackContentType,
    "Content-Disposition": isPdf
      ? `attachment; filename="${filename}"`
      : `inline; filename="${filename}"`,
    "Content-Security-Policy": "default-src 'none'; sandbox",
    "X-Content-Type-Options": "nosniff",
    "Cache-Control": "private, max-age=3600",
  };

  if (shouldUseVercelBlob()) {
    try {
      const result = await get(`comprovantes/${filename}`, { access: "private" });
      if (!result || result.statusCode !== 200 || !result.stream) {
        return NextResponse.json({ error: "Comprovante não encontrado." }, { status: 404 });
      }

      return new NextResponse(result.stream, {
        status: 200,
        headers: responseHeaders,
      });
    } catch {
      return NextResponse.json({ error: "Comprovante não encontrado." }, { status: 404 });
    }
  }

  for (const baseDir of [UPLOAD_DIR, LEGACY_UPLOAD_DIR]) {
    const resolvedBase = path.resolve(baseDir);
    const resolved = path.resolve(path.join(baseDir, filename));
    if (!resolved.startsWith(resolvedBase + path.sep)) {
      continue;
    }
    try {
      const data = await fs.readFile(resolved);
      return new NextResponse(data, {
        status: 200,
        headers: responseHeaders,
      });
    } catch {
      // tenta próximo diretório
    }
  }

  return NextResponse.json({ error: "Comprovante não encontrado." }, { status: 404 });
}
