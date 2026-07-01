// Service worker del modo offline (Sprint 4 · E3). Objetivo mínimo: que una
// recarga de /cobro (o /catalogo) mientras NO hay internet siga mostrando la
// última versión que sí cargó, en vez de la pantalla de error del navegador.
// El estado que realmente importa (ventas cobradas sin conexión) vive en
// IndexedDB (ver src/lib/offline/), no aquí — este archivo solo cachea HTML
// y estáticos, nunca escrituras.
//
// Subir este número cuando se edite el archivo, para que el navegador note
// el cambio y reemplace la caché vieja.
const CACHE_NAME = "brasa-shell-v1";
const PRECACHE = ["/", "/cobro", "/manifest.json", "/icon.svg"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(PRECACHE)).then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((nombres) => Promise.all(nombres.filter((n) => n !== CACHE_NAME).map((n) => caches.delete(n))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;

  // Nunca interceptar POST (Server Actions incluidas) ni peticiones de otro
  // origen — solo nos metemos en lecturas propias del sitio.
  if (request.method !== "GET" || new URL(request.url).origin !== self.location.origin) return;

  // JS/CSS con hash en el nombre (_next/static/*): inmutables, cache-first.
  if (request.url.includes("/_next/static/")) {
    event.respondWith(
      caches.open(CACHE_NAME).then(async (cache) => {
        const cacheada = await cache.match(request);
        if (cacheada) return cacheada;
        const respuesta = await fetch(request);
        if (respuesta.ok) cache.put(request, respuesta.clone());
        return respuesta;
      }),
    );
    return;
  }

  // Navegación (carga/recarga de una pantalla): red primero, con respaldo en
  // caché si no hay conexión — así una recarga offline muestra la última
  // versión conocida en vez de fallar.
  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request)
        .then((respuesta) => {
          caches.open(CACHE_NAME).then((cache) => cache.put(request, respuesta.clone()));
          return respuesta;
        })
        .catch(async () => (await caches.match(request)) ?? (await caches.match("/cobro"))),
    );
    return;
  }

  // Todo lo demás (datos, APIs): directo a la red, sin cachear — no hemos
  // razonado sobre la frescura de esas respuestas.
});
