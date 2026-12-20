import { NextRequest, NextResponse } from "next/server";
import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { put } from "@vercel/blob";
import { requireAuth } from "@/lib/auth";
import { consumeDistributedRateLimit } from "@/lib/rate-limit";
import { detectReceiptMagicBytes, validateSameOrigin } from "@/lib/security";

const MAX_RECEIPT_BYTES = 4 * 1024 * 1024; // 4 MB (compatível com limite 4.5 MB de Functions da Vercel)
const UPLOAD_DIR = path.join(process.cwd(), "storage", "comprovantes");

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
    key: `upload-receipt:${auth.user.id}`,
    limit: 20,
    windowMs: 10 * 60_000,
  });
  if (!bucket.allowed) {
    return NextResponse.json(
      { error: `Muitos envios de comprovante em sequência. Aguarde ${bucket.retryAfterSeconds}s.` },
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
      { error: "Selecione um comprovante (.png, .jpg, .jpeg ou .pdf)." },
      { status: 400 }
    );
  }

  if (file.size <= 0 || file.size > MAX_RECEIPT_BYTES) {
    return NextResponse.json(
      { error: "O comprovante deve ter entre 1 byte e 4 MB." },
      { status: 400 }
    );
  }

  const arrayBuffer = await file.arrayBuffer();
  const buffer = Buffer.from(arrayBuffer);

  // Validação real por magic bytes (impede spoofing de extensão/Content-Type)
  const detected = detectReceiptMagicBytes(buffer);
  if (!detected) {
    return NextResponse.json(
      {
        error:
          "Formato de arquivo rejeitado. Envie apenas imagem PNG, JPG/JPEG ou documento PDF autêntico.",
      },
      { status: 400 }
    );
  }

  const safeFilename = `${crypto.randomUUID()}${detected.ext}`;

  if (shouldUseVercelBlob()) {
    // Armazenamento privado no Vercel Blob (acesso autenticado exclusivamente pela rota GET /api/uploads/receipt/[filename])
    await put(`comprovantes/${safeFilename}`, buffer, {
      access: "private",
      contentType: detected.mime,
      addRandomSuffix: false,
    });
  } else {
    await fs.mkdir(UPLOAD_DIR, { recursive: true });
    const destination = path.join(UPLOAD_DIR, safeFilename);
    await fs.writeFile(destination, buffer);
  }

  return NextResponse.json(
    {
      filename: safeFilename,
      receiptUrl: `/api/uploads/receipt/${safeFilename}`,
      mimeType: detected.mime,
      originalName: file.name.replace(/[^\w.\- ()]/g, "_").slice(0, 120),
    },
    { status: 201 }
  );
}
