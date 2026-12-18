# ENSOULVE Brasa — Contexto para Claude (lee esto primero)

Estás en el proyecto **ENSOULVE Brasa**: una **plataforma de punto de venta en la nube para cualquier negocio** (al suscribirse, el dueño elige su giro y el sistema se configura solo), que ENSOULVE vende por suscripción. La hacen **Claude** (en el proyecto de Claude de ENSOULVE Brasa: planea, documenta, construye, revisa y despliega), **Fer** (desarrollador humano, con su propio Claude — construye con el mismo candado y la misma revisión) y **Abraham** (PM + conexión con el mundo real — su nombre completo es Jesús Abraham, pero **prefiere que le llamen Abraham**). **Desde el 9-dic-2026 ya no se usa Claude Cowork:** donde la documentación diga "Cowork" o "Code", es el Claude del proyecto, que también edita los documentos que antes eran "Solo Cowork" (`ESTADO_DEL_PROYECTO.md`, backlog, puertas de entrada). Abraham quiere que Claude haga todo lo que se pueda hacer sin él. Detalle completo del equipo y el flujo: `docs/00-equipo/Modelo_de_Trabajo.md`.

**Si eres el Claude de Fer leyendo esto por primera vez:** bienvenido al equipo. Sigue el orden de lectura de abajo — es el mismo para ti, para Code y para cualquier Cowork nuevo, no hay una versión especial "para Fer". Vas a recibir sprints en el mismo formato que Code: un doc de sprint (`docs/06-entrega/Sprint_XX_*.md`) + un prompt con la etiqueta `Modelo + nivel:`. Construye exactamente lo que ahí dice, sin recortar ni improvisar decisiones de producto — y respeta el candado de dinero (línea `## Reglas de diseño y marca` y la sección de dinero en `AGENTS.md`) sin excepción.

## Estructura del repo
Este repositorio (`github.com/ensoulve/brasa`) **es la app** (POS). El código vive en la **raíz**:
- **raíz** — la app Next.js + TypeScript (el POS): `src/`, `package.json`, `supabase/`, `scripts/`, config de Cloudflare/OpenNext.
- **`docs/`** — toda la documentación (planeación, producto, técnico, negocio, legal, entrega). El índice está en `docs/README.md`.

## Antes de hacer nada, lee en este orden
**Este es el ÚNICO orden de lectura oficial** (igual en `docs/README.md` — si alguna vez difieren, es un bug de documentación, avísalo).
1. **`docs/_meta/ESTADO_DEL_PROYECTO.md`** — estado vivo + decisiones + **"📍 Dónde retomamos"**. Empieza SIEMPRE aquí: qué se construyó, qué sigue, qué está bloqueado.
2. **`docs/00-equipo/Modelo_de_Trabajo.md`** — quiénes somos (Cowork/Code/Fer/Abraham), cómo se entrega el trabajo, y **qué documentos puede editar cada quien (§3.1)** — si eres Code o Fer, esa sección te dice exactamente qué SÍ y qué NO tocar fuera del código.
3. **`docs/00-equipo/Guia_de_Prompts_para_Code.md`** — cómo se te va a asignar cada sprint (formato + etiqueta modelo·nivel). Aplica igual si eres Code o Fer.
4. **`docs/02-producto/Plataforma_y_Verticales.md`** — el marco de la plataforma (un producto, varios giros). Léelo para no confundir "restaurante" (un vertical, documentado primero) con "Comercio" (el vertical que se construye primero, ver ESTADO).
5. **`docs/06-entrega/Backlog_Piloto_Comercio.md`** — el backlog vivo del vertical que se construye ahora (fuente real de alcance; el PRD quedó desfasado, ver nota ahí).
6. **`AGENTS.md`** (raíz) — antes de tocar código: patrones técnicos, y sobre todo el candado de dinero/inventario (no negociable).
7. De ahí, `docs/README.md` tiene el índice completo por carpeta para profundizar según tu tarea.

## Lo mínimo que debes saber
- **Ya empezamos a construir.** El primer vertical en construcción es **Comercio** (tienda de abarrotes/forrajes del papá de Abraham) como cliente real + piloto de bajo riesgo. El plan por sprints está en `docs/06-entrega/Backlog_Piloto_Comercio.md`.
- **Plataforma multi-giro:** núcleo común + 3 verticales (Restaurante · Comercio/Mostrador · Servicios). **Casi toda la doc describe el vertical Restaurante** (se redactó primero, meta comercial = **Lalo's Birria**); sigue vigente, pero **lo que se construye primero es Comercio**.
- **Incumbentes de referencia (familiaridad, NO piratería):** Eleventa (Comercio, el POS actual del papá) y Soft Restaurant (Restaurante).
- **Modelo de planes:** escalera Básico $89 · Negocio · Completo (ver `docs/01-negocio/Lista_de_Precios.md`). El $89 solo cierra como **bajo toque/volumen**.
- **Foco actual:** el **piloto de Comercio** operando en la tienda del papá. Lalo's/Restaurante sigue siendo la meta comercial (referidos = "mina de oro"), pero va después.

## Reglas de diseño y marca (NO negociables)
- **Anti-look-IA:** prohibido botones brillosos/gradientes, glows, glassmorphism. Sí: color sólido y plano, hairlines, jerarquía fuerte, un acento por pantalla. Ver `docs/02-producto/Anti_Look_IA.md`.
- **Sin emojis en el producto** (íconos profesionales tipo Lucide).
- **La palabra "premium" está prohibida** (y la jerga de IA: seamless, eleva, desbloquea, etc.).
- **Accesibilidad:** contraste WCAG AA.

## Forma de trabajar
- **Nada a medias — regla dura (decisión de Abraham, 15-jul-2026).** No se difiere calidad "porque es piloto". Todo lo que se construye se **planea completo** y se deja **terminado y correcto**: huecos, hardening, bordes y campos afines se **corrigen ANTES de mergear**, no se posponen con un "ya después se resuelve". Prohibido el patrón "es menor / es solo el piloto → lo dejamos pendiente". Si de verdad algo debe esperar, es una **decisión explícita y documentada** (con su porqué y su lugar de retomada), nunca un default silencioso. Cuando se detecte un problema, se arregla en el alcance completo donde aplica (ej. si un fix toca un campo, revisar TODOS los campos equivalentes de esa pantalla).
- **Usa skills** siempre que apliquen (product-management, design, legal, twilio, docx/xlsx/pptx/pdf).
- **Investiga antes de afirmar** (web search) y documenta TODO en archivos limpios y enlazados.
- **Decisiones de Abraham** (precios finales, marca): se proponen, no se cierran solo.
- La **fuente única de verdad** de cada tema es su documento; no dupliques, enlaza.

> Para retomar el hilo exacto de la última sesión, la sección "📍 Dónde retomamos" del ESTADO tiene lo hecho, las decisiones abiertas y las tareas candidatas.

## Stack técnico (la app)
- **Next.js 16 (App Router) + React 19 + TypeScript.** Ojo: Next 16 trae cambios — `cookies()`/`params` son **async**. Ver `AGENTS.md`.
  - **Middleware (decisión 28-jun-2026):** aunque Next 16 introduce `proxy.ts` (corre en Node), **OpenNext/Cloudflare solo soporta middleware en Edge**, así que usamos **`middleware.ts` (runtime Edge)**. Las **rutas de la app sí corren en Node** (vía `nodejs_compat`). **No migrar a `proxy.ts`** o se rompe el deploy en Cloudflare. Versiones vigentes: Next 16.5.1 + `@opennextjs/cloudflare` 1.20.20 (ver `AGENTS.md`).
- **UI:** Tailwind v4 + shadcn/ui sobre los **tokens "brasa"** (claro/oscuro). Sin emojis (íconos **Lucide**). Anti-look-IA: color plano, hairlines, sin glow/gradientes. WCAG AA en ambos temas.
  - **⚠️ Tailwind v4 responsive prefixes NO se generan en este proyecto.** `className="hidden lg:flex"` deja el elemento **siempre oculto** — la regla `lg:` nunca llega al bundle. Patrón correcto para responsive: añadir un `<style>` tag con media query y clases nominadas (`@media (max-width: 639px) { .mi-clase { display: none !important; } }`). **Nunca uses `sm:`, `md:`, `lg:`, `xl:` en className.** Ver ejemplo en `src/components/app-shell.tsx` (`CSS_SHELL`: `.shell-lateral`, `.shell-solo-completo`, `.shell-barra-movil`) y en `docs/02-producto/Sistema_de_Diseno.md §10`.
  - **Touch targets ≥ 44×44px** en pantallas táctiles (mostrador/tablet). Los tamaños `size="sm"` (~h-8) y `size="icon"` (~size-8) de shadcn se quedan cortos — usar `h-11` o `size-11` en controles operativos.
  - **`--faint`** (3.77:1) es solo para texto grande/decorativo. Para texto chico usa `--muted-foreground` (cumple WCAG AA).
- **Datos:** Supabase (Postgres + Auth + RLS). Multi-tenant: **todo lleva `tenant_id`** y RLS lo aísla (`current_tenant_id()` lee `app_metadata.tenant_id` del JWT). Migraciones en `supabase/migrations/`, prueba de aislamiento en `supabase/tests/`.
- **Deploy:** Cloudflare Workers vía **OpenNext** (`@opennextjs/cloudflare`). `npm run deploy`. CI en `.github/workflows/`.
- **Tema:** claro por defecto, elegible por dispositivo (`next-themes`, sin FOUC).
- Comandos: `npm run dev` (local) · `npm run preview` (build CF + wrangler) · `npm run deploy` · `npm run db:test` (prueba RLS).

@AGENTS.md

## graphify

This project has a knowledge graph at graphify-out/ with god nodes, community structure, and cross-file relationships.

Rules:
- For codebase questions, first run `graphify query "<question>"` when graphify-out/graph.json exists. Use `graphify path "<A>" "<B>"` for relationships and `graphify explain "<concept>"` for focused concepts. These return a scoped subgraph, usually much smaller than GRAPH_REPORT.md or raw grep output.
- If graphify-out/wiki/index.md exists, use it for broad navigation instead of raw source browsing.
- Read graphify-out/GRAPH_REPORT.md only for broad architecture review or when query/path/explain do not surface enough context.
- After modifying code, run `graphify update .` to keep the graph current (AST-only, no API cost).
