// WOW Systems — Service Worker minimalista (habilita instalação nativa Android/PWA sem cachear dados sensíveis)
self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("fetch", (event) => {
  // Pass-through direto para a rede: garante dados sempre atualizados e seguros
  if (event.request.method !== "GET") return;
  event.respondWith(fetch(event.request));
});
