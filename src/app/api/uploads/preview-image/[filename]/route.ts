import { NextRequest, NextResponse } from "next/server";
import fs from "node:fs/promises";
import path from "node:path";
import { get } from "@vercel/blob";

const SAFE_FILENAME_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(png|jpg|webp)$/i;

const UPLOAD_DIR = path.join(process.cwd(), "storage", "preview-images");

const MIME_BY_EXT: Record<string, string> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".webp": "image/webp",
};

function shouldUseVercelBlob(): boolean {
  return Boolean(process.env.BLOB_READ_WRITE_TOKEN || process.env.BLOB_STORE_ID);
}

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ filename: string }> }
) {
  const { filename } = await context.params;

  if (!SAFE_FILENAME_REGEX.test(filename)) {
    return NextResponse.json({ error: "Nome de imagem inválido." }, { status: 400 });
  }

  const ext = path.extname(filename).toLowerCase();
  const contentType = MIME_BY_EXT[ext] || "application/octet-stream";
  const headers: Record<string, string> = {
    "Content-Type": contentType,
    "Content-Disposition": `inline; filename="${filename}"`,
    "Content-Security-Policy": "default-src 'none'; sandbox",
    "X-Content-Type-Options": "nosniff",
    "Cache-Control": "public, max-age=86400, immutable",
  };

  if (shouldUseVercelBlob()) {
    try {
      const result = await get(`preview-images/${filename}`, { access: "private" });
      if (!result || result.statusCode !== 200 || !result.stream) {
        return NextResponse.json({ error: "Imagem não encontrada." }, { status: 404 });
      }
      return new NextResponse(result.stream, { status: 200, headers });
    } catch {
      return NextResponse.json({ error: "Imagem não encontrada." }, { status: 404 });
    }
  }

  const resolvedBase = path.resolve(UPLOAD_DIR);
  const resolved = path.resolve(path.join(UPLOAD_DIR, filename));
  if (!resolved.startsWith(resolvedBase + path.sep)) {
    return NextResponse.json({ error: "Caminho inválido." }, { status: 400 });
  }

  try {
    const data = await fs.readFile(resolved);
    return new NextResponse(data, { status: 200, headers });
  } catch {
    return NextResponse.json({ error: "Imagem não encontrada." }, { status: 404 });
  }
}
