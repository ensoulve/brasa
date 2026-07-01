# ENSOULVE Brasa — Estado del Proyecto (estado vivo + decisiones)

> **Empieza aquí siempre.** Este archivo es el **estado vivo** del proyecto: dónde vamos, qué está decidido y qué sigue. El **índice completo de documentos** está en **[../README.md](../README.md)**.
>
> **Para retomar (cualquier integrante):** conecta la carpeta `ENSOULVE`, abre `proyectos/ensoulve-brasa/` y lee primero **[README.md](../README.md)** → luego este archivo → luego [00-equipo/Modelo_de_Trabajo.md](../00-equipo/Modelo_de_Trabajo.md).
> *Última actualización: 30 de junio de 2026 — **Sprint 1 + Sprint 2 + Sprint 3 terminados.** Sprint 3 (Cobro): carrito por escaneo, formas de pago (efectivo con cambio/tarjeta/transferencia), folio atómico, ticket de confirmación — probado de punta a punta en el navegador contra la base real del piloto. **Además:** dos arreglos de rendimiento en la navegación entre secciones (sesión duplicada + consultas en serie; tabla de catálogo sin paginar) — detalle en `AGENTS.md` y la bitácora. Sigue: Sprint 4 (Offline + sincronización).*

---

## Qué estamos haciendo

ENSOULVE construye **ENSOULVE Brasa**, una **plataforma de punto de venta en la nube para cualquier negocio** (al suscribirse, el dueño **elige su tipo de negocio/giro** y el sistema se configura solo). Se vende por suscripción.

**Orden de construcción (decisión 28-jun-2026):** el **primer vertical que se construye es Comercio/Mostrador**, para el **negocio del papá de Jesús** (abarrotes/forrajes, hoy en Eleventa) — entra como **cliente real + piloto de bajo riesgo** para probar y pulir el producto en operación diaria. El **vertical Restaurante** (POS + domicilio + menú digital + **IA de voz**, para **Lalo's Birria**) pasa a **segundo**: sigue siendo la **meta comercial** y la **mina de oro de referidos**, solo que más adelante. ⚠️ **Ojo al leer la doc:** casi toda la documentación describe el **vertical Restaurante** (se redactó primero); sigue siendo válida, pero **ya no es lo primero que se construye**. Estrategia Lalo's: [01-negocio/Estrategia_Ganar_Lalos.md](../01-negocio/Estrategia_Ganar_Lalos.md). Referencia del vertical Comercio: [04-investigacion/Investigacion_Eleventa.md](../04-investigacion/Investigacion_Eleventa.md).

> 📐 **El producto es una plataforma multi-giro, no solo un POS de restaurante.** Lee el marco completo en **[02-producto/Plataforma_y_Verticales.md](../02-producto/Plataforma_y_Verticales.md)** para entender cómo encaja todo y por qué la doc habla casi siempre de "restaurante".

---

## El equipo (3 integrantes)
- 🧠 **Claude Cowork** — cerebro/arquitecto (planea, investiga, documenta, diseña).
- 💻 **Claude Code** — desarrollador (construye, investiga, piensa).
- 📋 **Jesús** — PM y **conexión con el mundo real** (decide, prueba en sitio, trato con el cliente).

Detalle: [00-equipo/Modelo_de_Trabajo.md](../00-equipo/Modelo_de_Trabajo.md).

---

## 📍 Dónde retomamos (para un chat nuevo de Cowork o Code)

> **Última sesión (30-jun-2026):** **Sprint 3 (Cobro de mostrador) TERMINADO.** Construido sobre el Sprint 2. Incluye: tablas `venta`/`venta_linea`/`pago`/`folio_contador` con RLS, función `crear_venta()` (RPC atómico, security invoker — recalcula precios desde `producto` en el servidor, nunca confía en el total del cliente; valida pago vs. total, folio consecutivo por tenant tipo `C1-000001`), pantalla `/cobro` rehecha (escaneo/búsqueda en memoria, carrito con cantidad/borrar, alta rápida reutilizando el form de Catálogo cuando el código no existe, panel de pago con teclado rápido de efectivo y cálculo de cambio, ticket de confirmación). `tsc`/`next build` limpios, `db:test` en verde con aislamiento de las 3 tablas nuevas, **probado de punta a punta en el navegador** (login real, búsqueda, fijar precio en catálogo, escanear, cobrar en efectivo, cambio correcto, folio `C1-000001`, claro y oscuro, layout de escritorio 2 columnas). Para continuar, lee este archivo + [README](../README.md) + [06-entrega/Backlog_Piloto_Comercio.md](../06-entrega/Backlog_Piloto_Comercio.md).
>
> **Nota:** la verificación en navegador dejó **una venta de prueba real** en la base del piloto (folio `C1-000001`, Coca-Cola 600 ml × 2, $37.00 efectivo) — no se borró porque el borrado de ventas no tiene política RLS (historial inmutable a propósito). Bórrala manualmente solo si te estorba antes del arranque real; no afecta nada del sistema mientras tanto.
>
> **Mismo día, después:** Jesús reportó que cambiar de sección se sentía lento. Se diagnosticó y corrigió en dos partes (detalle completo en la bitácora de abajo y en `AGENTS.md`): **(1)** el DAL repetía la validación de sesión que el middleware ya hacía, más dos consultas en serie — se combinaron en una y se paralelizó con los datos de cada página; **(2)** `/catalogo` seguía lenta porque renderizaba las 200 filas en cada navegación — se paginó a 50 con "Mostrar más". Ambos verificados en navegador y con `tsc`/`next build` limpios; **no son parche cosmético, cambian cómo se estructura toda página nueva que llame `requireSesion()`/`requireRol()` de aquí en adelante** — léelo antes de agregar pantallas.

**Lo que hay en producción (Sprint 1):**
- App Next.js 16 + TS en `github.com/ensoulve/brasa` (código en raíz, docs en `docs/`), deploy automático con `git push` a `main`.
- Multi-tenant RLS (Supabase `nznwthlsiemerdrmwfxg`), auth + roles (cajero / dueño-admin), tema claro/oscuro por dispositivo, seed `familia=comercio` (pantalla principal = cobro de mostrador).
- Usuarios: `dueno@ensoulve.local` / `cajero@ensoulve.local` · contraseña semilla: `BrasaPiloto#2026` (demo; cambiar en producción real).

**Pulidos de UI aplicados en esta sesión (29-jun):**
- **Touch targets ≥44px:** nav links `h-11`, ThemeToggle y logout `size-11` — cumple WCAG 2.5.5.
- **Contraste:** "IVA incluido" cambió de `text-faint` (3.77:1 falla AA en texto chico) a `text-muted-foreground`.
- **Layout:** contenedor `max-w-7xl mx-auto px-8` (header + main alineados) — da respiro sin estirar a pantalla completa.
- **Header responsive (mobile < 640px):** patrón `<style>` + media query (Tailwind v4 no genera prefixes responsivos). En mobile: solo muestra ícono de tienda + íconos de nav + toggle + logout. Esconde nombre/rol, texto del logo y labels de nav.

**Decisiones abiertas (de Jesús):**
- **Precio final de Negocio y Completo** (rangos: ~$349 y ~$890–1,090). Afinar.
- **Permanencia del plan Básico** (libre vs. anclado con descuento anual).
- **Plan/precio para el piloto del papá** (cliente real + piloto): ¿precio fundador, gratis durante piloto, o estándar Comercio?

**Contexto vigente:**
- **Plataforma multi-giro:** marco en [02-producto/Plataforma_y_Verticales.md](../02-producto/Plataforma_y_Verticales.md) (núcleo común + 3 verticales). Casi toda la doc previa = vertical **Restaurante** (válida, pero ya no es lo que se construye primero).
- **Investigación de Eleventa** (incumbente del vertical Comercio, el POS del papá): [04-investigacion/Investigacion_Eleventa.md](../04-investigacion/Investigacion_Eleventa.md) — referencia central.
- **Modelo de planes** (Básico $89 · Negocio · Completo): [01-negocio/Lista_de_Precios.md](../01-negocio/Lista_de_Precios.md) + economía en [01-negocio/Economia_Unitaria.md](../01-negocio/Economia_Unitaria.md) §8.
- **Datos/arquitectura extensibles:** `tenant.tipo_negocio/familia/modulos_activos` + entidades de Comercio en [Modelo_de_Datos.md](../03-tecnico/Modelo_de_Datos.md) §12.

**Decisiones abiertas (de Jesús) — pendientes de cerrar:**
- **Precio final de Negocio y Completo** (rangos: ~$349 y ~$890–1,090). Afinar.
- **Permanencia del plan Básico** (libre vs. anclado con descuento anual).
- IVA: ¿precios + IVA o IVA incluido? → **resuelto para el piloto Comercio: IVA incluido**; falta la política global de la plataforma.
- **Plan/precio para el piloto del papá** (cliente real + piloto): ¿precio fundador, gratis durante piloto, o estándar Comercio?

**Siguientes tareas candidatas:**
1. ✅ **Sprint 1 (Cimientos) + pulidos UI — TERMINADO y en vivo.** App en `https://ensoulve-brasa.ensoulve.workers.dev`. Incluye RLS, auth/roles, tema claro/oscuro, seed Comercio, touch targets ≥44px, contraste AA y header responsive.
2. ✅ **Sprint 2 (Catálogo) — TERMINADO (29-jun-2026).** Tabla `producto` + RLS + 200 productos reales OFF + `/catalogo` (búsqueda, alta con autocompletar OFF, edición de precio inline + lote, toggle activo). `db:test` verde.
3. ✅ **Sprint 3 (Cobro de mostrador con escáner) — TERMINADO (30-jun-2026).** Carrito por escaneo/búsqueda, formas de pago (efectivo con cambio/tarjeta/transferencia), folio atómico, ticket de confirmación. RPC `crear_venta()` recalcula todo en servidor. `db:test` verde, probado en navegador.
4. **Sprint 4 (Offline + sincronización):** PWA + IndexedDB, cola de sincronización con folios locales, indicador de modo offline, resolución de conflictos.
5. **Confirmar la conexión de la impresora** (USB o red — foto de la etiqueta) para el Sprint 6.
6. **Afinar precios** de Negocio/Completo y definir el **trato del piloto** del papá con Jesús.

> **Levantamiento (28-jun) ya resuelto:** IVA **incluido**; catálogo **1000+ productos** exportable (lo importamos nosotros); impresora **por cable**; **CFDI fuera** del piloto (prefiere portal SAT); internet **estable**. Detalle en [PRD_Vertical_Comercio.md](../02-producto/PRD_Vertical_Comercio.md) §7.

**Foco vigente:** construir el **vertical Comercio** para el **negocio del papá** (cliente real + piloto). **Lalo's/Restaurante** queda **documentado y vigente como meta comercial**, pero **se construye después**.

---

## Decisiones cerradas (no volver a discutir)

- **Filosofía:** sistema **nuevo, moderno, local y a la medida** — NO copia ni piratería de Soft Restaurant. SR es solo **referencia de familiaridad** (cero curva de aprendizaje) para que se sienta "el de siempre" pero mejor.
- **Plataforma multi-giro (decisión 26-jun-2026):** ENSOULVE Brasa **sirve a cualquier negocio**, no solo restaurantes. Al suscribirse, el dueño **elige su tipo de negocio (giro)** y se configura solo. Modelo = **un núcleo común + 3 verticales** (🍽️ Restaurante · 🛒 Comercio/Mostrador · 💈 Servicios/Citas) que cubren 30+ giros por configuración. **El nombre sigue siendo "ENSOULVE Brasa"** para toda la plataforma. Núcleo y datos se diseñan **extensibles desde el día 1**. Marco completo: [02-producto/Plataforma_y_Verticales.md](../02-producto/Plataforma_y_Verticales.md).
- **Orden de construcción (decisión 28-jun-2026 — INVIERTE lo anterior):** **Comercio/Mostrador primero**, para el **negocio del papá de Jesús** (abarrotes/forrajes, hoy en Eleventa), que entra como **cliente real + piloto de bajo riesgo** → **Restaurante después** (Lalo's), que **sigue siendo la meta comercial y la mina de referidos** → **Servicios al final**. Razón: arrancar con un cliente de confianza y un entorno real para pulir el producto (cobro, inventario, fiado, offline) sin riesgo reputacional antes de salir a vender. El núcleo común (~70%) se construye una vez y sirve a ambos verticales. *(Antes el orden era Restaurante primero; quedó revertido.)*
- **Estrategia comercial:** **ganar a Lalo's con un demo impresionante** sigue siendo el premio (referidos), pero **ocurre después** del piloto de Comercio. Detalle: [01-negocio/Estrategia_Ganar_Lalos.md](../01-negocio/Estrategia_Ganar_Lalos.md).
- **Equipo de 3 entidades** (Cowork + Code + Jesús), trabajando a velocidad IA.
- **Repositorio del producto (28-jun-2026):** la app vive en su **propio repo** `github.com/ensoulve/brasa` (separado del repo del sitio web ENSOULVE). El **código está en la raíz** y la documentación en **`docs/`**.
- **Modelo comercial (actualizado 26-jun-2026):** **escalera de 3 planes por funciones** — **Básico ($89/mes)** · **Negocio (~$349/mes)** · **Completo (~$890–1,090/mes)**, con opción **anual** (≈2 meses gratis). Sustituye al "plan único Todo Incluido", que ahora es el plan **Completo**. Cada plan = paquete de `modulos_activos`. El **consumo va por fuera** (pass-through) para proteger el margen del Básico. Detalle y matriz de funciones: [01-negocio/Lista_de_Precios.md](../01-negocio/Lista_de_Precios.md).
- **Precios:** instalación según plan (**$0–500** Básico con auto-alta · ~$1,500 Negocio · **$2,500–3,500** Completo). **Lalo's = plan Completo a precio fundador** (mes gratis, $1,090/mes) por su valor de referidos. **El plan Básico de $89 solo cierra como modelo de bajo toque/volumen** (auto-onboarding + soporte por WhatsApp, sin visita a sitio) — ver [Economia_Unitaria.md](../01-negocio/Economia_Unitaria.md) §8. Permanencia 6 meses (Básico: a definir).
- **Diferenciadores incluidos:** **IA de voz** (contesta el teléfono y toma pedidos) + **Menú Digital con pedidos**. Cliente paga el consumo (timbres SAT, minutos de voz); módulos incluidos.
- **Paridad con Parrot:** incluimos **integración con Rappi/Uber/Didi**, facturación, inventarios y reportes — y nuestros diferenciadores encima.
- **Facturación CFDI** vía PAC (**Facturapi**), no desde cero. Cliente paga timbres.
- **Web/PWA**, no app de tienda. Multi-dispositivo + **offline**.
- **Confiabilidad:** respaldo **continuo** (RPO ≤5 min, RTO ≤1 h), no respaldos diarios. La venta nunca se detiene.
- **Hosting de la app: Cloudflare (Workers/Pages) vía adaptador OpenNext (✅ DECIDIDO 28-jun-2026).** Se eligió sobre Vercel porque su plan **gratis permite uso comercial** y es más generoso (el Hobby de Vercel es no-comercial → obligaría a pagar al cobrar). App (Cloudflare) y datos (Supabase) son independientes.
- **Stack:** Next.js + TypeScript + PostgreSQL, multi-tenant con RLS. **Base de datos: Supabase (✅ DECIDIDO 28-jun-2026; Jesús delegó la técnica)** — RLS/Realtime/Auth/Storage de fábrica; Postgres estándar (sin lock-in). **Costo escalonado:** **piloto en Supabase Free + respaldo propio `pg_dump` horario a Cloudflare R2 (offsite, $0)**; se sube a **Pro + PITR** (~$440 MXN/mes) al 2º cliente de paga o al prometer RPO ≤ 5 min. Respaldo **local en la PC = solo continuidad offline, NO es el respaldo** (no repetir la debilidad de Eleventa). Detalle: [03-tecnico/Decision_Tecnica_Base_de_Datos.md](../03-tecnico/Decision_Tecnica_Base_de_Datos.md) §4.1. Siguen abiertas: puente de impresión y pasarela de pago MX.
- **Diseño:** **en código con shadcn/ui + Tailwind** sobre los tokens "brasa" (estándar 2026 para equipos con IA); Claude Code construye las pantallas reales desde el UI kit + los 6 mockups. **Figma queda opcional** (vía Figma MCP) si entra un diseñador. Detalle en `02-producto/Sistema_de_Diseno.md` §0.
- **Modo claro y oscuro (decisión 28-jun-2026):** el sistema ofrece **dos temas** — oscuro ("brasa") y **claro (default)** — y el usuario **elige**. La elección es **por dispositivo** (cada equipo recuerda su tema, guardado localmente; no viaja por cuenta ni por negocio) y el **default es claro** (encaja con el primer vertical, Comercio: tiendas con mucha luz). Ambos temas respetan la estética anti-IA (sin glow/gradientes) y **contraste WCAG AA verificado** en los dos. Tokens semánticos + selector e implementación en [02-producto/Sistema_de_Diseno.md](../02-producto/Sistema_de_Diseno.md) §2 y §8. "Seguir el sistema" y override por usuario quedan como mejora futura.
- **Estética anti-IA (principio de marca, NO negociable):** ENSOULVE rechaza el look genérico de IA. **Prohibido:** botones brillosos/gradientes, glows, glassmorphism, sombras flotantes en todo, mismo radius/padding en todo, Inter en todo. **Sí:** color sólido y plano, hairlines, jerarquía tipográfica fuerte, grano/textura, movimiento con propósito, un solo acento por pantalla. Detalle en `02-producto/Anti_Look_IA.md`.

---

## Estado de la planeación

**Completa a nivel estratégico, funcional, técnico, de negocio y de brechas críticas.** Índice en [README](../README.md). Brechas críticas C1–C5 **cerradas** (ver [_meta/Analisis_de_Brechas.md](Analisis_de_Brechas.md)).

**Pendiente de planeación (en curso):**
- Documentos legales reales (contrato, SLA, aviso de privacidad, acuerdo de datos) — `05-legal/`.
- Cerrar brechas **importantes** (I1–I10) y **menores** (M1–M7) del análisis de brechas.
- Normalizar enlaces relativos entre todos los documentos.

**Siguiente hito de ejecución (cuando se decida arrancar a construir):**
1. **Planear el vertical Comercio a detalle** para el negocio del papá (alcance del MVP de tienda) — pendiente grande de planeación.
2. **Confirmar** la decisión técnica (Supabase Pro + PITR, ya propuesta) y **activar** proyecto + respaldo continuo (PITR).
3. Construir el **piloto de Comercio** (cobro con escáner, catálogo precargado, offline en v1; peso/fiado fast-follow) con el papá como cliente real.
4. Luego retomar el **Demo Ganador de Lalo's** (vertical Restaurante) y el resto de la estrategia comercial.

---

## Identidad de marca (para consistencia en todo lo visual)
- Logo: `ENSOULVE/public/logos/` (wordmark "ensoulve", brasa ámbar en la "o").
- Paleta "brasa": fondo `#141210`, papel `#F7F2E8`, ámbar `#D89A4B` / profundo `#A56A2A`, tinta `#F2EDE3` / `#221E18`.
- Tipografías: **Space Grotesk** (títulos), **IBM Plex Mono** (etiquetas), Inter (cuerpo).
- Tagline: **"Bonito por fuera, seguro por dentro."**

---

## Bitácora de cambios (lo más reciente arriba)
- **30 jun 2026:** **Arreglo de rendimiento (parte 2) — `/catalogo` seguía lenta tras el arreglo general.** Jesús lo notó después del primer arreglo. Medido de nuevo: la consulta ya estaba arreglada (mismo costo que `/cobro`), pero `/catalogo` **renderizaba las 200 filas de la tabla en el servidor en cada navegación** (sin caché, por `noStore()`) — eso es trabajo de CPU real, no de red, y no se arregla paralelizando consultas. Arreglo en `catalogo-client.tsx`: la tabla ahora pagina de 50 en 50 (`PAGINA = 50`) con botón "Mostrar más"; la búsqueda sigue filtrando sobre **todos** los productos cargados (no solo los visibles), y reinicia la paginación al cambiar el filtro. Resultado: `/catalogo` pasó de ~750-1060 ms a ~470-600 ms de `application-code`, al nivel de `/cobro`. **Importa más adelante:** cuando se importe el catálogo real del papá (1000+ productos, ver PRD §5.1), sin esta paginación la tabla habría sido bastante peor — quedó resuelto antes de que llegue ese momento.
- **30 jun 2026:** **Arreglo de rendimiento (parte 1) — navegación entre secciones.** Jesús reportó que cambiar de sección (p. ej. Cobro → Catálogo) tardaba varios segundos; se midió con los logs de `next dev` y se confirmó: no era solo percepción ni "cosa del piloto". Cada navegación hacía **hasta 5 viajes de red a Supabase en serie**: el middleware valida la sesión (`auth.getUser()`, necesario) y luego el DAL (`requireSesion()`) la **volvía a validar** (`auth.getUser()` duplicado) + 2 consultas en serie (perfil/tenant, luego roles) + la consulta propia de la página. Arreglo (documentado a detalle en `AGENTS.md`, sección "Sesión por request"): el middleware propaga el usuario ya validado vía headers (`x-user-id`/`x-user-email`) en vez de que el DAL lo revalide; `perfil`+`tenant`+`roles` se piden en una sola consulta con embeds anidados; las páginas piden su sesión y sus datos **en paralelo** (`Promise.all`) en vez de en serie. Resultado medido en `/configuracion` (la más lenta): de **2.6 s a 650 ms** en estado estable. El único viaje de red que se mantiene a propósito es el `auth.getUser()` del middleware — es la verificación de seguridad real, no se quita. `tsc`/`next build` limpios, verificado en navegador (login, las 3 secciones, roles correctos) sin regresiones.
- **30 jun 2026:** **Sprint 3 (Cobro de mostrador) — TERMINADO.** Migración `20260630000001_ventas_comercio.sql`: tablas `venta`/`venta_linea`/`pago`/`folio_contador` con RLS (sin política de DELETE/UPDATE en líneas y pagos — historial inmutable; `venta` sí permite UPDATE, lo usa la función para cerrar el total) y función `crear_venta()` — la única puerta de escritura del cobro: recibe líneas (producto_id + cantidad) y pago, **recalcula todo desde `producto.precio` en el servidor** (nunca confía en el total que arma el cliente), valida que el pago cuadre exacto con el total, valida recibido ≥ monto en efectivo, asigna folio consecutivo atómico por tenant (`C1-000001`) vía upsert en `folio_contador`, y es atómica (si algo falla, Postgres revierte todo el `RAISE EXCEPTION`). Pantalla `/cobro` reconstruida: input único de escaneo/búsqueda (coincidencia exacta de código de barras tiene prioridad; si no hay match local cae a `buscarPorBarcode` por si otro dispositivo dio de alta el producto después de cargar la pantalla; si no existe en ningún lado, abre el formulario de alta del Sprint 2 reutilizado con el código precargado), carrito con stepper de cantidad (controles de 44px) y borrado de línea, panel de pago con 3 formas (efectivo con teclado rápido de billetes + cálculo de cambio en vivo, tarjeta, transferencia), ticket de confirmación con folio. Layout: una columna en móvil, grid de 2 columnas (ticket + panel de 22rem) desde 1024px vía `<style>` + media query (no prefixes de Tailwind, por la regla del proyecto). `db:test` extendido con aislamiento RLS de las 3 tablas nuevas (en verde). **Verificado de punta a punta en el navegador** contra la base real del piloto: login como cajero, búsqueda con resultados "sin precio" para el catálogo recién sembrado, fijar precio en `/catalogo`, escanear por código exacto, incrementar cantidad, cobrar en efectivo con $50 recibido sobre $37 → cambio $13.00 correcto, folio `C1-000001` generado, confirmado en claro y oscuro y en layout de escritorio. Quedó una venta de prueba real en la base (ver nota arriba) porque el borrado de ventas no tiene política RLS a propósito.
- **29 jun 2026:** **Sprint 2 (Catálogo) — TERMINADO.** Migración `20260629000001_catalogo_comercio.sql` (tabla `producto`, constraint `uc_producto_tenant_barcode`, RLS policies, índices FTS). Script `build-catalog-seed.mjs 200` → CSV con 200 productos reales MX. Imortador `import-catalog-seed.mjs` (`npm run db:catalog`) → cargado en el tenant piloto. Ruta `/api/off` (proxy servidor a Open Food Facts, User-Agent, cache 24 h). Pantalla `/catalogo`: búsqueda client-side, alta con autocompletar OFF, edición de precio inline, ajuste en lote, toggle activo (dueño-admin). Nav actualizado (icono BookOpen "Catálogo"). `tsc` + `next build` limpios. `db:test` verde con aislamiento de `producto` verificado.
- **29 jun 2026:** **Pulidos de UI aplicados y en producción** (commits `3f8d40d`, `e8f9192`, `4ede32a`): (1) touch targets ≥44px en barra superior (`h-11`/`size-11`); (2) contraste `text-faint` → `text-muted-foreground` en "IVA incluido" (AA en texto chico); (3) layout `max-w-7xl mx-auto px-8` — header + main alineados con respiro; (4) header responsive mobile (< 640px) con `<style>` + media query: solo íconos en nav, sin nombre/rol ni texto de logo (patrón requerido porque Tailwind v4 no genera prefixes responsivos en este proyecto). También se configuró `.claude/launch.json` para arrancar el dev server desde Claude.
- **29 jun 2026:** **estrategia de catálogo definida + Sprint 2 desbloqueado.** Arranca con **semilla real de Open Food Facts** (~200 productos MX, script `scripts/build-catalog-seed.mjs`); el catálogo **se autoconstruye al escanear** (autocompletar desde OFF, el dueño solo fija el precio). Ventaja vs. Eleventa: catálogo **gratis** y siempre exacto, no un extra de paga dudoso. Import del archivo del papá = después (no le hemos dicho que es para él; mostrarle algo tangible primero). Reflejado en PRD §5.1/5.2/§7 y backlog Sprint 2.
- **29 jun 2026:** **Sprint 1 revisado por Cowork y probado por Jesús.** Revisión de código: fiel al plan (RLS, auth, tema, seed Comercio) y `tsc` limpio. Jesús lo probó en el deploy (login, cobro, tema claro/oscuro). **Sprint 1 aprobado**, con pulidos pasados a Code (no bloquean Sprint 2).
- **29 jun 2026:** **regla de layout + accesibilidad** (Sistema_de_Diseno §10, usando skills de design-system y accessibility-review): pantallas operativas a **ancho casi completo con respiro** (formularios angostos); **touch targets ≥44px** (la barra superior estaba en ~28-32px); corregir contraste de "IVA incluido" (`--faint` 3.77:1 → `muted-foreground`). Instrucción de ajuste entregada a Code.
- **29 jun 2026:** **Sprint 1 (Cimientos) — TERMINADO y EN VIVO.** App **Next.js 16 + TS** en repo propio (`github.com/ensoulve/brasa`, código en la raíz, docs en `docs/`), **desplegada en `https://ensoulve-brasa.ensoulve.workers.dev`** (Cloudflare Workers vía OpenNext; **`git push` a `main` → deploy automático**, probado en verde). Incluye: núcleo multi-tenant (`tenant`/`sucursal`/`rol`/`perfil`/`usuario_rol`), **RLS por tenant con prueba de aislamiento (en verde contra Supabase real)**, auth + roles (cajero/dueño-admin) con gating verificado (un cajero no puede escribir lo que es de admin), tema claro/oscuro por dispositivo (tokens brasa, WCAG AA), y seed `familia=comercio` (pantalla principal = cobro de mostrador). Supabase del piloto provisionado (ref `nznwthlsiemerdrmwfxg`, Free), migraciones aplicadas y usuarios sembrados (`dueno@ensoulve.local` / `cajero@ensoulve.local`). Cuenta Cloudflare: `ensoulve@gmail.com`. **Sigue: Sprint 2 (Catálogo)** — bloqueado por el archivo de productos de Eleventa.
- **28 jun 2026:** **levantamiento contestado** (vía el papá): IVA incluido, catálogo 1000+ exportable, impresora por cable, **CFDI fuera del piloto**, internet estable. Reflejado en PRD §7/§5 y backlog.
- **28 jun 2026:** **backlog del piloto v1** (épicas → 7 sprints → DoD) para Claude Code: [Backlog_Piloto_Comercio.md](../06-entrega/Backlog_Piloto_Comercio.md).
- **28 jun 2026:** **hosting de la app = Cloudflare** (vía OpenNext), sobre Vercel, por plan gratis apto para uso comercial. Actualizados Arquitectura, Decision_Tecnica, Confiabilidad y Economia_Unitaria.
- **28 jun 2026:** **decisión técnica de base de datos = Supabase** (Jesús delegó la técnica); **piloto en Free + respaldo `pg_dump` offsite a R2 ($0)**, Pro+PITR en etapa comercial. Doc: [Decision_Tecnica_Base_de_Datos.md](../03-tecnico/Decision_Tecnica_Base_de_Datos.md). **Checklist de levantamiento** en [Levantamiento_Tienda_Piloto.md](../06-entrega/Levantamiento_Tienda_Piloto.md). Actualizados Arquitectura, Confiabilidad, README y ESTADO.
- **28 jun 2026:** **PRD del vertical Comercio** (MVP del piloto del papá) redactado: [PRD_Vertical_Comercio.md](../02-producto/PRD_Vertical_Comercio.md) — v1 = cobro escáner + catálogo precargado + núcleo/offline; peso/fiado/recargas como fast-follow. Enlazado en README.
- **28 jun 2026:** **modo claro/oscuro** agregado al producto — elección **por dispositivo**, **default claro**, paleta clara con contraste AA verificado; documentado en Sistema_de_Diseno §2 y §8.
- **28 jun 2026:** **se invirtió el orden de construcción** — primer vertical a construir = **Comercio**, para el **negocio del papá** (cliente real + piloto); **Restaurante/Lalo's** pasa a segundo (sigue siendo meta comercial). Actualizados ESTADO, Plataforma_y_Verticales, Hoja_de_Ruta y README.
- **26 jun 2026:** decisión de **plataforma multi-giro** (3 verticales); investigación de Eleventa; modelo de planes (Básico/Negocio/Completo); datos/arquitectura extensibles.
- **25 jun 2026:** reorganización en carpetas + README maestro; modelo de equipo de 3; estrategia "Ganar a Lalo's"; cronograma a velocidad IA; plugins instalados (product-management, twilio, y sugerido legal).
- **25 jun 2026:** cerradas brechas críticas C1–C5 (equipo/cronograma, confiabilidad/soporte, legal-borrador, competitivo).
- **25 jun 2026:** auditoría de brechas.
- **25 jun 2026:** planeación a detalle (PRD, arquitectura, datos, sitemap, IA voz, integraciones, economía, seguridad, backlog, GTM).
- **25 jun 2026:** features nuevas (menú digital + IA de voz) integradas; mockups con layout fiel a SR.
- **Previo:** investigación SR, especificación funcional, plan comercial, comparativa PACs, plan de fases, cotizaciones.
