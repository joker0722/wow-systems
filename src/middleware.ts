import { NextResponse, type NextRequest } from "next/server";

const SESSION_COOKIE_NAME = "wow_session";

function base64UrlToUint8Array(base64Url: string): Uint8Array<ArrayBuffer> {
  const padded = base64Url.replace(/-/g, "+").replace(/_/g, "/");
  const padLen = (4 - (padded.length % 4)) % 4;
  const binary = atob(padded + "=".repeat(padLen));
  const buffer = new ArrayBuffer(binary.length);
  const bytes = new Uint8Array(buffer);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

type JwtState = {
  authenticated: boolean;
  locked: boolean;
};

/**
 * Verificação criptográfica HS256 nativa em Edge Runtime (Web Crypto API) sem warnings de Node API.
 */
async function inspectJwt(token: string | undefined): Promise<JwtState> {
  if (!token) return { authenticated: false, locked: false };
  const parts = token.split(".");
  if (parts.length !== 3) return { authenticated: false, locked: false };

  try {
    const [headerB64, payloadB64, signatureB64] = parts;
    const headerJson = new TextDecoder().decode(base64UrlToUint8Array(headerB64));
    const header = JSON.parse(headerJson) as { alg?: string };
    if (header.alg !== "HS256") return { authenticated: false, locked: false };

    const configuredSecret = process.env.AUTH_SECRET?.trim();
    if (!configuredSecret && process.env.NODE_ENV === "production") {
      return { authenticated: false, locked: false };
    }
    const secret =
      configuredSecret || "wow-systems-dev-jwt-secret-change-me-in-prod-32b";

    const key = await crypto.subtle.importKey(
      "raw",
      new TextEncoder().encode(secret),
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["verify"]
    );

    const data = new TextEncoder().encode(`${headerB64}.${payloadB64}`);
    const signature = base64UrlToUint8Array(signatureB64);
    const validSig = await crypto.subtle.verify("HMAC", key, signature, data);
    if (!validSig) return { authenticated: false, locked: false };

    const payloadJson = new TextDecoder().decode(base64UrlToUint8Array(payloadB64));
    const payload = JSON.parse(payloadJson) as {
      sub?: unknown;
      role?: unknown;
      exp?: unknown;
      locked?: unknown;
    };

    if (typeof payload.sub !== "string" || !payload.sub) {
      return { authenticated: false, locked: false };
    }
    if (payload.role !== "ADMIN" && payload.role !== "VENDEDOR") {
      return { authenticated: false, locked: false };
    }
    if (typeof payload.exp !== "number" || Date.now() >= payload.exp * 1000) {
      return { authenticated: false, locked: false };
    }

    return { authenticated: true, locked: payload.locked === true };
  } catch {
    return { authenticated: false, locked: false };
  }
}

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (
    pathname.startsWith("/_next") ||
    pathname.startsWith("/favicon") ||
    pathname.startsWith("/icon") ||
    pathname.startsWith("/apple-icon") ||
    pathname.startsWith("/icons/") ||
    pathname === "/manifest.webmanifest" ||
    pathname === "/sw.js" ||
    pathname.startsWith("/brand/") ||
    pathname.startsWith("/cliente/") ||
    pathname === "/api/cliente" ||
    pathname === "/api/preview-event" ||
    pathname.startsWith("/preview/") ||
    pathname === "/preview" ||
    pathname.startsWith("/proposta/") ||
    pathname.startsWith("/api/proposals/")
  ) {
    return NextResponse.next();
  }

  // Bloqueia acesso estático direto a comprovantes (case-insensitive)
  if (pathname.toLowerCase().startsWith("/uploads/comprovantes")) {
    return NextResponse.json(
      { error: "Use a rota autenticada /api/uploads/receipt para visualizar comprovantes." },
      { status: 403 }
    );
  }

  // Permite que o Vercel Cron alcance GET /api/leads/expire (que valida CRON_SECRET via Bearer token)
  if (
    pathname === "/api/leads/expire" &&
    request.method === "GET" &&
    request.headers.get("authorization")?.startsWith("Bearer ")
  ) {
    return NextResponse.next();
  }

  if (
    pathname === "/api/whatsapp/webhook" ||
    pathname === "/api/health" ||
    pathname === "/api/auth/login" ||
    pathname === "/api/auth/logout" ||
    pathname === "/api/auth/status" ||
    pathname === "/api/auth/webauthn/login/options" ||
    pathname === "/api/auth/webauthn/login/verify" ||
    pathname.startsWith("/api/previews/public/") ||
    (request.method === "GET" && pathname.startsWith("/api/uploads/preview-image/"))
  ) {
    return NextResponse.next();
  }

  const token = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  const { authenticated, locked } = await inspectJwt(token);

  if (pathname === "/login") {
    const expiredFlag = request.nextUrl.searchParams.get("expired") === "1";
    if (expiredFlag) {
      const response = NextResponse.next();
      response.cookies.set(SESSION_COOKIE_NAME, "", {
        httpOnly: true,
        sameSite: "lax",
        secure: process.env.NODE_ENV === "production",
        path: "/",
        maxAge: 0,
      });
      return response;
    }
    if (authenticated && !locked) {
      const homeUrl = request.nextUrl.clone();
      homeUrl.pathname = "/";
      return NextResponse.redirect(homeUrl);
    }
    return NextResponse.next();
  }

  if (pathname.startsWith("/api/")) {
    if (!authenticated) {
      return NextResponse.json(
        { error: "Autenticação obrigatória." },
        { status: 401 }
      );
    }
    if (
      locked &&
      pathname !== "/api/auth/me" &&
      pathname !== "/api/auth/lock" &&
      pathname !== "/api/auth/webauthn/devices"
    ) {
      return NextResponse.json(
        { error: "Sessão bloqueada. Desbloqueie com biometria ou PIN.", locked: true },
        { status: 423 }
      );
    }
    return NextResponse.next();
  }

  // Somente a raiz do CRM redireciona para /login; rotas inexistentes caem na página 404 personalizada
  if (pathname === "/" && !authenticated) {
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = "/login";
    return NextResponse.redirect(loginUrl);
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
