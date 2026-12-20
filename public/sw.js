// CRM Multi-Marca — Service Worker (PWA nativo sem cachear dados sensíveis + fallback offline elegante)
self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

const OFFLINE_HTML = `<!doctype html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>Sem conexão</title>
  <style>
    body{margin:0;min-height:100dvh;display:flex;align-items:center;justify-content:center;background:#09090b;color:#f4f4f5;font-family:system-ui,-apple-system,sans-serif;padding:24px;text-align:center}
    .card{max-width:360px;background:#141417;border:1px solid #27272a;border-radius:18px;padding:28px 24px}
    h1{margin:0 0 8px;font-size:18px;font-weight:700}
    p{margin:0 0 18px;font-size:13px;color:#a1a1aa;line-height:1.5}
    button{height:40px;padding:0 18px;border:0;border-radius:10px;background:#e11d48;color:#fff;font-size:13px;font-weight:600;cursor:pointer}
  </style>
</head>
<body>
  <div class="card">
    <h1>Sem conexão com a internet</h1>
    <p>Verifique sua rede Wi-Fi ou dados móveis e tente reconectar para continuar usando o CRM com segurança.</p>
    <button onclick="location.reload()">Tentar novamente</button>
  </div>
</body>
</html>`;

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;
  event.respondWith(
    fetch(event.request).catch(() => {
      if (event.request.mode === "navigate") {
        return new Response(OFFLINE_HTML, {
          status: 503,
          headers: { "Content-Type": "text/html; charset=utf-8" },
        });
      }
      return new Response("", { status: 503 });
    })
  );
});
