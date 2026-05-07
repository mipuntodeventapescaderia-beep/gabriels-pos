// ═══════════════════════════════════════════════
//  Gabriel's POS — Service Worker
//  Estrategia: Cache-first para assets estáticos
//              Network-first para Apps Script
// ═══════════════════════════════════════════════

const CACHE_NAME = "gabriels-pos-v1";

// Archivos que se cachean al instalar
const PRECACHE = [
  "./index.html",
  "./manifest.json",
  "https://fonts.googleapis.com/css2?family=Syne:wght@400;600;700;800&family=DM+Mono:wght@400;500&family=Outfit:wght@300;400;500;600&display=swap"
];

// ── INSTALL: precachea los archivos base ──────────────
self.addEventListener("install", event => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(cache => {
      return cache.addAll(PRECACHE).catch(err => {
        console.warn("Precache parcial:", err);
      });
    })
  );
  self.skipWaiting();
});

// ── ACTIVATE: limpia caches viejos ───────────────────
self.addEventListener("activate", event => {
  event.waitUntil(
    caches.keys().then(keys =>
      Promise.all(
        keys
          .filter(k => k !== CACHE_NAME)
          .map(k => caches.delete(k))
      )
    )
  );
  self.clients.claim();
});

// ── FETCH: estrategia según el tipo de request ────────
self.addEventListener("fetch", event => {
  const url = event.request.url;

  // Apps Script y Google APIs → siempre network (nunca cachear)
  if (
    url.includes("script.google.com") ||
    url.includes("googleapis.com") ||
    url.includes("docs.google.com")
  ) {
    event.respondWith(
      fetch(event.request).catch(() => {
        // Si falla la red, devuelve error JSON legible
        return new Response(
          JSON.stringify({ ok: false, error: "Sin conexión a Google Sheets" }),
          { headers: { "Content-Type": "application/json" } }
        );
      })
    );
    return;
  }

  // Todo lo demás → Cache-first (app funciona offline)
  event.respondWith(
    caches.match(event.request).then(cached => {
      if (cached) return cached;
      return fetch(event.request).then(response => {
        // Solo cachea respuestas válidas de mismo origen o fuentes conocidas
        if (
          response &&
          response.status === 200 &&
          (event.request.url.startsWith(self.location.origin) ||
           event.request.url.includes("fonts.googleapis.com") ||
           event.request.url.includes("fonts.gstatic.com"))
        ) {
          const clone = response.clone();
          caches.open(CACHE_NAME).then(cache => cache.put(event.request, clone));
        }
        return response;
      }).catch(() => {
        // Sin red y sin cache → intenta servir index.html como fallback
        if (event.request.destination === "document") {
          return caches.match("./index.html");
        }
      });
    })
  );
});

// ── MENSAJE: forzar actualización desde la app ────────
self.addEventListener("message", event => {
  if (event.data === "SKIP_WAITING") {
    self.skipWaiting();
  }
});
