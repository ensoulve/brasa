// Service worker del modo offline (Sprint 4 · E3). Objetivo mínimo: que una
// recarga de /cobro (o /catalogo) mientras NO hay internet siga mostrando la
// última versión que sí cargó, en vez de la pantalla de error del navegador.
// El estado que realmente importa (ventas cobradas sin conexión) vive en
// IndexedDB (ver src/lib/offline/), no aquí — este archivo solo cachea HTML
// y estáticos, nunca escrituras.
//
// Subir este número cuando se edite el archivo, para que el navegador note
// el cambio y reemplace la caché vieja.
// v3 (Sprint 20 · Parte A2, fix post-verificación): dos bugs reales encontrados
// probando offline de verdad (no en teoría) contra `npm run preview`:
// (1) `cache.addAll` es todo-o-nada — si UNA sola URL del precache falla (p. ej.
//     un 503 transitorio al reiniciar el server en dev), el precache ENTERO se
//     descarta en silencio y la instalación puede quedar con lo que haya
//     logrado cachear una instalación anterior más afortunada (así se encontró
//     el bug: la caché activa solo tenía manifest.json + icon.svg, nunca /,
//     /cobro ni /login). Ahora cada URL se cachea por separado y una que falle
//     no tumba a las demás.
// (2) El escritura-en-caché de la rama de navegación (refrescar la copia
//     cacheada cada vez que una página carga bien) era fire-and-forget: no
//     estaba envuelta en `event.waitUntil()`, así que el navegador podía (y
//     de hecho lo hacía, confirmado navegando en vivo) matar el service
//     worker antes de que el `cache.put` terminara — ninguna navegación
//     exitosa persistía su copia nunca. Ahora esa escritura también cuelga de
//     `waitUntil()`.
// v4 (auditoría 9-dic-2026, M7):
// (1) Solo se guardan las pantallas que el modo offline necesita (las de
//     operación de mostrador). Antes se guardaba TODA navegación, incluidos
//     /reportes, /panel y /ventas: sin red, cualquiera en ese equipo veía la
//     última versión de esas páginas del dueño.
// (2) No se guarda una respuesta que llegó por redirección (p. ej. /cobro sin
//     sesión que terminó en /login): quedaba guardada como si fuera /cobro.
// (3) Los estáticos van en su propia caché con tope de entradas (antes crecía
//     sin límite: cada deploy trae archivos nuevos con otro hash).
// Decisión explícita: al cerrar sesión NO se borran las pantallas de
// operación guardadas. Son las que permiten seguir vendiendo con PIN si al
// día siguiente no hay internet (Sprint 20A: "la tienda no puede quedarse
// sin vender"); borrarlas dejaría la caja inútil sin red hasta el siguiente
// login con internet. Traen solo lo que cualquier cajero de esa tienda ya ve
// (catálogo, turno, clientes); lo del dueño (/panel, /reportes, /ventas,
// /proveedores, /configuracion) ya no se guarda nunca, que era el riesgo real.
const CACHE_NAME = "brasa-shell-v4";
const CACHE_ESTATICOS = "brasa-estaticos-v1";
const TOPE_ESTATICOS = 300;
const PRECACHE = ["/", "/cobro", "/login", "/manifest.json", "/icon.svg"];
const CACHES_VIGENTES = [CACHE_NAME, CACHE_ESTATICOS];

// Pantallas de operación que funcionan sin internet (cobro, turno, catálogo y
// abonos de clientes). Las de administración (/panel, /reportes, /ventas,
// /proveedores, /configuracion) nunca se guardan.
const RUTAS_OFFLINE = ["/", "/cobro", "/turno", "/catalogo", "/clientes", "/login"];

function seGuardaOffline(url) {
  const { pathname } = new URL(url);
  return RUTAS_OFFLINE.some((r) => pathname === r || (r !== "/" && pathname.startsWith(r + "/")));
}

// Borra las entradas más viejas (Cache Storage conserva el orden de inserción).
async function recortar(cache, tope) {
  const claves = await cache.keys();
  if (claves.length <= tope) return;
  await Promise.all(claves.slice(0, claves.length - tope).map((k) => cache.delete(k)));
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) =>
        Promise.all(
          PRECACHE.map((url) =>
            fetch(url)
              .then((respuesta) => (respuesta.ok && !respuesta.redirected ? cache.put(url, respuesta) : undefined))
              .catch(() => undefined),
          ),
        ),
      )
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((nombres) => Promise.all(nombres.filter((n) => !CACHES_VIGENTES.includes(n)).map((n) => caches.delete(n))))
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
      caches.open(CACHE_ESTATICOS).then(async (cache) => {
        const cacheada = await cache.match(request);
        if (cacheada) return cacheada;
        const respuesta = await fetch(request);
        if (respuesta.ok) {
          const copia = respuesta.clone();
          event.waitUntil(cache.put(request, copia).then(() => recortar(cache, TOPE_ESTATICOS)));
        }
        return respuesta;
      }),
    );
    return;
  }

  // Navegación (carga/recarga de una pantalla): red primero, con respaldo en
  // caché si no hay conexión — así una recarga offline muestra la última
  // versión conocida en vez de fallar. Si la ruta pedida nunca se cacheó
  // (p. ej. primer arranque tras un reinicio, sin haber visitado esa pantalla
  // antes), el último respaldo es /login (Sprint 20 · Parte A2) — NO /cobro:
  // /cobro es un Server Component que exige sesión, así que sin una versión
  // propia cacheada no sirve de nada; /login SIEMPRE está precargado y
  // ofrece el desbloqueo por PIN, que es la única puerta de entrada que
  // funciona sin red y sin sesión viva.
  if (request.mode === "navigate") {
    const actualizarCache = (respuesta) =>
      caches.open(CACHE_NAME).then((cache) => cache.put(request, respuesta));

    event.respondWith(
      fetch(request)
        .then((respuesta) => {
          if (respuesta.ok && !respuesta.redirected && seGuardaOffline(request.url)) {
            event.waitUntil(actualizarCache(respuesta.clone()));
          }
          return respuesta;
        })
        .catch(async () => (await caches.match(request)) ?? (await caches.match("/login"))),
    );
    return;
  }

  // Todo lo demás (datos, APIs): directo a la red, sin cachear — no hemos
  // razonado sobre la frescura de esas respuestas.
});
