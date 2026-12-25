import { NextRequest, NextResponse } from "next/server";
import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { put } from "@vercel/blob";
import { requireAuth } from "@/lib/auth";
import { consumeDistributedRateLimit } from "@/lib/rate-limit";
import { detectPreviewImageMagicBytes, validateSameOrigin } from "@/lib/security";

const MAX_PREVIEW_IMAGE_BYTES = 2 * 1024 * 1024; // 2 MB
const UPLOAD_DIR = path.join(process.cwd(), "storage", "preview-images");

function shouldUseVercelBlob(): boolean {
  return Boolean(process.env.BLOB_READ_WRITE_TOKEN || process.env.BLOB_STORE_ID);
}

export async function POST(request: NextRequest) {
  if (!validateSameOrigin(request)) {
    return NextResponse.json({ error: "Origem inválida." }, { status: 403 });
  }

  const auth = await requireAuth();
  if (auth.error) return auth.error;

  const bucket = await consumeDistributedRateLimit({
    key: `upload-preview-img:${auth.user.id}`,
    limit: 40,
    windowMs: 10 * 60_000,
  });
  if (!bucket.allowed) {
    return NextResponse.json(
      { error: `Muitos envios de imagem em sequência. Aguarde ${bucket.retryAfterSeconds}s.` },
      { status: 429 }
    );
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json({ error: "Envio multipart inválido." }, { status: 400 });
  }

  const file = formData.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json(
      { error: "Selecione uma imagem PNG, JPG ou WebP." },
      { status: 400 }
    );
  }

  if (file.size <= 0 || file.size > MAX_PREVIEW_IMAGE_BYTES) {
    return NextResponse.json(
      { error: "A imagem deve ter entre 1 byte e 2 MB." },
      { status: 400 }
    );
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  const detected = detectPreviewImageMagicBytes(buffer);
  if (!detected) {
    return NextResponse.json(
      { error: "Formato rejeitado. Envie apenas imagem PNG, JPG ou WebP autêntica." },
      { status: 400 }
    );
  }

  const safeFilename = `${crypto.randomUUID()}${detected.ext}`;

  if (shouldUseVercelBlob()) {
    await put(`preview-images/${safeFilename}`, buffer, {
      access: "private",
      contentType: detected.mime,
      addRandomSuffix: false,
    });
  } else {
    await fs.mkdir(UPLOAD_DIR, { recursive: true });
    await fs.writeFile(path.join(UPLOAD_DIR, safeFilename), buffer);
  }

  return NextResponse.json(
    {
      filename: safeFilename,
      imageUrl: `/api/uploads/preview-image/${safeFilename}`,
      mimeType: detected.mime,
      storage: shouldUseVercelBlob() ? "vercel-blob" : "local-storage",
    },
    { status: 201 }
  );
}
