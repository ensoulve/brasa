# Backlog del piloto v1 — Vertical Comercio 🛒

*Plan de construcción para Claude Code. Fecha: 28 de junio de 2026.*
**Para qué:** convertir el [PRD_Vertical_Comercio.md](../02-producto/PRD_Vertical_Comercio.md) en **épicas → historias → sprints** con criterios de hecho (DoD), listo para empezar a construir el **piloto en la tienda del papá**. Solo cubre el **v1 (P0)**; el fast-follow (peso, fiado, CFDI) está al final como siguiente ola.

> **Stack del piloto (decidido):** Next.js en **Cloudflare** (OpenNext) · **Supabase Free** (Postgres + RLS + Auth + Realtime) · respaldo **`pg_dump` horario a Cloudflare R2** (offsite, $0) · PWA con **offline** (IndexedDB) · **puente de impresión local** (ESC-POS). Ver [../03-tecnico/Arquitectura_Tecnica.md](../03-tecnico/Arquitectura_Tecnica.md) y [../03-tecnico/Decision_Tecnica_Base_de_Datos.md](../03-tecnico/Decision_Tecnica_Base_de_Datos.md).

> **Definición de Hecho (DoD) global:** código en TypeScript + pruebas de lo que toca dinero · funciona en **claro y oscuro** y en celular/tablet/PC · estados vacío/cargando/error/offline · respeta RLS multi-tenant · revisado por Abraham en pantalla real.

---

## Épicas (orden de construcción)

| # | Épica | Por qué primero |
|---|---|---|
| E0 | **Cimientos (infra + datos + auth)** | Sin esto no hay nada; deja el núcleo extensible. |
| E1 | **Catálogo de productos** | El cobro necesita productos que escanear. |
| E2 | **Cobro de mostrador (con escáner)** | El corazón del POS; la meta ≤ 8 s. |
| E3 | **Offline + sincronización** | La venta no se detiene; red de seguridad #1. |
| E4 | **Turnos y corte de caja** | Cuadrar el efectivo al cierre. |
| E5 | **Inventario base** | Descontar existencias y avisar stock bajo. |
| E6 | **Panel del dueño + ticket/impresión** | El papá ve a distancia; ticket impreso/WhatsApp. |
| E7 | **Respaldo offsite + observabilidad** | Cumplir "no se pierde la info" y enterarnos si algo falla. |

---

## Sprint 1 — Cimientos (E0) ✅ TERMINADO (29-jun-2026)
**Meta:** proyecto desplegado, datos multi-tenant y login funcionando.
**En vivo:** `https://brasa.ensoulve.com` (dominio propio desde el 5-jul-2026; también accesible en `https://ensoulve-brasa.ensoulve.workers.dev`) · Cómo se construyó y opera: [../03-tecnico/Setup_y_Despliegue.md](../03-tecnico/Setup_y_Despliegue.md).

- [x] **Repo + CI/CD a Cloudflare** (OpenNext): app Next.js que despliega sola desde Git. *(DoD: un push publica en Cloudflare.)* → repo `ensoulve/brasa`; `git push` a `main` → deploy automático (probado en verde).
- [x] **Proyecto Supabase (Free)** + esquema base del **núcleo** con `tenant.tipo_negocio/familia/modulos_activos` (ver [../03-tecnico/Modelo_de_Datos.md](../03-tecnico/Modelo_de_Datos.md) §0–1 y §12). → migraciones en `supabase/migrations/`.
- [x] **RLS multi-tenant**: cada fila lleva `tenant_id`; un usuario solo ve su tienda. *(DoD: prueba que un tenant no puede leer datos de otro.)* → `supabase/tests/rls_isolation.sql`, `npm run db:test` en verde.
- [x] **Auth + roles** (cajero / dueño-admin) con sesión segura. → gating verificado (cajero no escribe lo de admin).
- [x] **Tema claro/oscuro** por dispositivo (default claro) — shadcn + tokens brasa. Ver [../02-producto/Sistema_de_Diseno.md](../02-producto/Sistema_de_Diseno.md) §8.
- [x] **Seed `familia = comercio`**: pantalla principal = cobro de mostrador; módulos de restaurante apagados.
- [x] **Pulidos de accesibilidad y responsive (29-jun-2026, aprobados por Cowork + Abraham):**
  - Touch targets ≥ 44px en barra superior (`h-11`/`size-11` en nav, theme toggle y logout) — WCAG 2.5.5.
  - Contraste "IVA incluido": `text-faint` (3.77:1, falla AA en texto chico) → `text-muted-foreground`.
  - Layout operativo: `max-w-7xl mx-auto px-8` — header + main alineados con respiro lateral.
  - Header responsive mobile (< 640px): solo íconos — patrón `<style>` + media query (Tailwind v4 no genera responsive prefixes; ver `AGENTS.md` y `Sistema_de_Diseno.md §10`).

## Sprint 2 — Catálogo (E1)  → *PRD 5.1, 5.2* ✅ TERMINADO (29-jun-2026)
**Meta:** el sistema tiene **~200 productos reales** y el catálogo **se autoconstruye al escanear**. *(Ya NO depende del archivo del papá — arranca con la semilla de Open Food Facts.)*

- [x] **Tabla `producto` (extensión Comercio):** migración `20260629000001_catalogo_comercio.sql` — campos: `tenant_id`, `codigo_barras`, `nombre`, `marca`, `presentacion`, `categoria`, `unidad_venta` (default `pieza`), `precio`/`costo` (centavos, nullable), `activo`. RLS mismo patrón que el núcleo (`current_tenant_id()`). Constraint nombrado `uc_producto_tenant_barcode` para upserts desde PostgREST.
- [x] **Semilla real:** `scripts/build-catalog-seed.mjs 200` → `supabase/seeds/catalogo_comercio.csv` + importada al tenant piloto con `scripts/import-catalog-seed.mjs` (`npm run db:catalog`). **200 productos reales MX de Open Food Facts en la base.**
- [x] **Alta al escanear con autocompletar:** `GET /api/off?barcode=xxx` (proxy servidor a OFF, User-Agent identificable, cache 24 h) → autocompletado de nombre/marca/presentación en el formulario; cajero solo confirma precio. Si OFF no responde (offline): alta manual directa sin interrumpir flujo.
- [x] **Búsqueda** por nombre, marca o código (filtrado client-side); edición de precio inline (clic en la celda) + ajuste en lote (select múltiple → precio nuevo → aplicar). **Marcar inactivos** (toggle por fila, solo dueño-admin).
- [x] Dado un `codigo_barras` repetido, Cuando se da de alta, Entonces el sistema **avisa** ("El código XXX ya existe") y no duplica.
- [x] **Prueba RLS extendida:** `producto` añadido a `supabase/tests/rls_isolation.sql` — `npm run db:test` en verde.
- [ ] **(Después, no bloquea)** Importador del export de Eleventa del papá (1000+) cuando esté a bordo — mapear columnas, marcar inactivos.

## Sprint 3 — Cobro de mostrador (E2)  → *PRD 5.3, 5.4* ✅ TERMINADO (30-jun-2026)
**Meta:** vender escaneando, cobrar y cerrar la venta. **Meta ≤ 8 s.**

- [x] **Carrito por escaneo:** escanear agrega línea, suma total al instante; cantidad (stepper +/-), borrar línea, cancelar venta (con confirmación de un toque).
- [x] **Formas de pago:** efectivo (con **cálculo de cambio**, teclado rápido de billetes $50/$100/$200/$500/Exacto), tarjeta, transferencia; registro de recibido/cambio.
- [x] **IVA incluido** (confirmado): precios con IVA; el ticket lo refleja así. El cálculo vive en `crear_venta()`, listo para volverse configurable por tenant cuando haya más de un giro.
- [x] **Folio de venta**: consecutivo atómico por tenant (`C1-000001`), tabla `folio_contador` con upsert; prefijo de estación fijo por ahora (una sola caja en el piloto), listo para compatibilizarse con offline en el Sprint 4.
- [x] Dado un carrito, Cuando se cobra en efectivo con monto recibido, Entonces se muestra el **cambio correcto** y se cierra la venta. *(Verificado en navegador: $50 recibido sobre $37 → cambio $13.00.)*
- [x] **Seguridad de dinero:** `crear_venta()` recalcula precios desde `producto` en el servidor (no confía en el total del cliente), valida pago == total y recibido ≥ monto en efectivo, todo en una transacción atómica.

## Sprint 4 — Offline + sincronización (E3)  → *PRD 5.8* ✅ TERMINADO (1-jul-2026)
**Meta:** la caja vende sin internet y sincroniza sola al volver.

- [x] **PWA + IndexedDB:** `public/manifest.json` + `public/icon.svg` + `public/sw.js` (cache-first para `_next/static`, network-first-con-respaldo-en-caché para navegaciones, nunca cachea POST) registrado desde `src/components/sw-register.tsx`. Cola de ventas pendientes en IndexedDB (`src/lib/offline/db.ts`).
- [x] **Cola de sincronización** (`src/lib/offline/cola.ts`) con **folios locales** `LOCAL-000001…` (contador atómico en IndexedDB, nunca choca con el `C1-000001…` del servidor) y reintento por `idempotencia` (UUID) — `crear_venta()` detecta un reintento y regresa la venta ya creada sin duplicarla (migración `20260701000001_venta_idempotencia.sql`).
- [x] **Indicador visible de "modo offline"** (`src/components/sync-indicator.tsx`, montado en `app-shell.tsx`): pastilla "Sin conexión" / "N pendientes" con lista expandible y reintento manual.
- [x] **Resolución de conflictos básica por marca de tiempo:** `crear_venta()` acepta `_creado_en` y lo usa como `created_at` real de venta/línea/pago — una venta offline conserva la hora en que el cajero cobró, no la hora en que sincronizó. (No hay fusión de conflictos: cada venta offline es una fila nueva independiente.)
- [x] Dado que no hay internet, Cuando el cajero cobra 3 ventas, Entonces al reconectar **suben las 3 sin duplicar ni perder**. *(Verificado en navegador contra la base real del piloto: 3 ventas offline con folios locales `LOCAL-000001/2/3` sincronizaron a `C1-000006/007/008`, cada una con su `created_at` original preservado — no el de la reconexión.)*

## Sprint 5 — Turnos, corte e inventario (E4 + E5)  → *PRD 5.6, 5.7* ✅ TERMINADO (2-jul-2026)
**Meta:** cuadrar caja al cierre y controlar existencias.

- [x] **Apertura/cierre de turno** por cajero. `abrir_turno()`/`cerrar_turno()` (RPC `SECURITY DEFINER`, únicas puertas de escritura de `turno`), un solo turno abierto por tenant (índice único parcial). Pantalla `/turno` nueva.
- [x] **Corte de caja:** total de ventas, desglose por forma de pago, diferencia. `cerrar_turno()` calcula y congela `totales_forma_pago`/`efectivo_esperado`/`diferencia` al cerrar (snapshot, como `venta_linea.precio_unitario`).
- [x] **Inventario:** cada venta **descuenta existencias** (`producto.existencia`, columna con grant de UPDATE recortado — solo `crear_venta()`/`ajustar_inventario()` la tocan); ajuste manual (entrada/merma/ajuste) vía `ajustar_inventario()` (solo dueño-admin), bitácora inmutable en `movimiento_inventario`. Oversell permitido a propósito (existencia puede quedar negativa — nunca bloquea una venta real).
- [x] **Alerta de stock bajo.** Columna `producto.stock_minimo` (editable directo, no lleva el candado — es un umbral, no inventario de verdad); pastilla visual en `/catalogo` con el token `--color-warning`.
- [x] Dado un turno con ventas, Cuando se cierra, Entonces el **corte cuadra** con lo cobrado por forma de pago. *(Verificado en navegador contra la base real: turno con fondo $500.00 + 1 venta de $200.00 con tarjeta → efectivo esperado $500.00 (la tarjeta no cuenta como efectivo) → conteo $500.00 → diferencia $0.00.)*
- **Decisión de diseño importante:** `crear_venta()` **nunca bloquea** una venta por falta de turno abierto (`turno_id` en `venta` es nullable, resuelto a mejor esfuerzo por la hora real de la venta) — si bloqueara, una venta offline sin turno (Sprint 4) quedaría atorada para siempre en la cola de sincronización sin forma de recuperarse. El bloqueo real de "no cobrar sin turno" vive en la UI de `/cobro`. Ver cabecera de `supabase/migrations/20260702000001_turnos_inventario.sql`.

## Sprint 6 — Panel del dueño + impresión (E6)  → *PRD 5.5, 5.11, 5.12* ✅ TERMINADO (6-jul-2026)
**Meta:** el papá ve desde el celular y el ticket sale impreso.

- [x] **Puente de impresión local** (ESC-POS) — imprime ticket al cobrar. Se construyó el agente en Go (`agente-go/`), instalador Inno Setup (`ensoulve-agente-impresion-setup.exe` en `/descargas`) que lo corre como servicio de Windows. Autodetección, token seguro y Origin permitido. Ancho de papel configurable (58 mm/80 mm) en la app y el agente.
- [x] **Ticket por WhatsApp** (opcional en la venta) redirigiendo a `wa.me/52{telefono}` con Markdown.
- [x] **Panel del dueño (PWA en celular):** ventas del día (zona horaria Mazatlán) y corte en tiempo casi real.
- [x] Verificar todo en **claro y oscuro** y en pantalla de celular (incluido el responsive de los selectores de impresora y WhatsApp).

## Sprint 7 — Respaldo offsite + observabilidad (E7)  → *Confiabilidad*  🔨 PARCIAL (6-jul-2026: respaldo ✅, observabilidad pendiente)
**Meta:** cumplir "no se pierde la info" y enterarnos si algo falla.

- [x] **`pg_dump` horario a Cloudflare R2** (offsite) + **anti-pausa** del Free. → workflow `.github/workflows/respaldo.yml` cada hora (la propia consulta horaria evita la pausa); bucket privado, retención 30 días. Doc: [../03-tecnico/Respaldos_y_Restauracion.md](../03-tecnico/Respaldos_y_Restauracion.md).
- [x] **Prueba de restauración** — HECHA (verificación de contenido del dump: esquema completo + 200 productos + ventas reales). Script reutilizable `scripts/restore-drill.sh`.
- [ ] **Monitoreo/health-check** + alerta a Abraham (WhatsApp/correo) si se cae. *(Pendiente.)*
- [ ] **Telemetría** mínima: tiempo de cobro, ventas offline sincronizadas (ver [../03-tecnico/Telemetria_y_DevOps.md](../03-tecnico/Telemetria_y_DevOps.md)). *(Pendiente.)*

---

# Ola de PARIDAD con Eleventa (pre-producción)  → 📝 BORRADOR (7-jul-2026)
> ⚠️ **Borrador para moldear juntos, no plan cerrado.** Nada se ejecuta hasta que Abraham lo cierre. **Sprint 8 cerrado** (PR #24 + `feat/teclado-etiquetas`); Sprint 9 con plan detallado; el resto son títulos que se moldean al llegar. **Ampliado 8-jul** con los gaps que destapó la foto de la Eleventa real del papá.

**Por qué esta ola.** El criterio de Abraham para producción real: que su papá **no sienta que se fue para atrás** desde Eleventa. La [matriz §9 de la investigación](../04-investigacion/Investigacion_Eleventa.md#9-anexo--paridad-para-producción-operación-por-teclado-devoluciones-matriz) empezó con 3 cosas, pero **la foto de la Eleventa real de la tienda (8-jul) destapó funciones de mostrador que el papá usa a diario y no teníamos en el radar** — ventas pendientes/varios tickets, producto común, entradas/salidas de efectivo, verificador, reimprimir — más un tema transversal: **descubribilidad** (Eleventa muestra cada función con su tecla en pantalla; nosotros escondemos casi todo, y eso hace que se sienta incompleto). Se hace **una por sprint**. Orden: (1) terminar teclado + **hacer visibles las funciones**, (2) cerrar los gaps de función, (3) rediseño, (4) catálogo real. La secuencia completa abajo.

## Sprint 8 — Operación por teclado en Cobro (paridad Eleventa)  → ✅ CERRADO ([PR #24](https://github.com/ensoulve/brasa/pull/24)/[#27](https://github.com/ensoulve/brasa/pull/27)/[#28](https://github.com/ensoulve/brasa/pull/28)/[#29](https://github.com/ensoulve/brasa/pull/29), todos mergeados; [PR #30](https://github.com/ensoulve/brasa/pull/30) abierto sin mergear)
> ✅ **Cerrado.** Construido en PR #24 (`n*código`, cobrar, flechas en pago) y cerrado en `feat/teclado-etiquetas`: (1) **F1/F3 remapeados** — confirmado que el navegador se los queda incluso en la PWA instalada, el mapa final usa F2/F4/F7/F8/F12/Enter/Esc (fuente única de verdad: `src/lib/cobro/atajos.ts`); (2) **cada atajo visible en pantalla** — hints (`KeyHint`) en nav, Cobrar, forma de pago y las acciones nuevas de abajo; (3) **dropdown de sugerencias de producto y de cliente operables por teclado** (↑/↓ resaltan, Enter agrega/elige el resaltado, Esc cierra sin borrar lo tecleado) — antes solo funcionaban con mouse (falla que detectó Abraham); (4) **carrito operable por teclado** — ↑/↓ entre renglones, +/− cantidad, **Supr borra el renglón** (paridad "DEL Borrar Art." de Eleventa); cada bloque (dropdowns, carrito) muestra su propia barra de atajos sobria estilo Eleventa. Nada de esto toca `crear_venta` ni el candado del dinero — es UI + teclado. `tsc`/`next build`/`db:test` verdes.

**Meta:** que cobrar se sienta como Eleventa — **puro teclado, sin mouse**. Es lo que el papá siente en cada venta; el mayor factor de "se siente igual". Referencia exacta: [Investigacion_Eleventa §9.1](../04-investigacion/Investigacion_Eleventa.md).

- [x] **Cantidad `n*código`:** teclear `5*7501...` agrega 5 piezas (como Eleventa).
- [x] **F12 = Cobrar** (F8 de respaldo en pestaña de desarrollo normal, donde F12 abre DevTools): pasar del ticket al cobro sin clic.
- [x] **Forma de pago por teclado:** rejilla 2×2 con foco nativo real — flechas mueven, Enter/Espacio confirman (comportamiento nativo de `<button>`).
- [x] **Finalizar con teclas:** Enter cobra e imprime · F2 cobra sin imprimir · Esc cancela y vuelve al ticket.
- [x] **F-keys de navegación adaptadas a nuestra estructura** (no calcan la numeración de Eleventa porque F1/F3 los intercepta el navegador): F4 Catálogo · F7 Clientes. *(Corrección de accesibilidad 8-jul, decisión de Abraham: se quitaron — la navegación entre secciones va por Tab/clic, estándar WAI-ARIA, no por F-key. Ver la corrección abajo y [Mapa_de_Teclas_Decisiones.md](../02-producto/Mapa_de_Teclas_Decisiones.md).)*
- [x] **Dropdown de sugerencias (producto y cliente) por teclado:** ↑/↓ resalta, Enter agrega/elige el resaltado (respeta `n*código`), Esc cierra sin borrar lo tecleado.
- [x] **Carrito por teclado:** ↑/↓ entre renglones (↓ desde el buscador vacío entra al carrito), +/− cantidad en piezas, Supr borra el renglón; en renglones "por peso" Enter enfoca el input de kg.
- [x] **Overlay de ayuda de atajos (accesibilidad, 8-jul):** tecla **?** (o Shift+/) abre `AyudaAtajos` — `role="dialog"` + `aria-modal`, con backdrop y foco atrapado de verdad (Tab/Shift+Tab ciclan solo dentro; único modal real de la app, a diferencia de los paneles inline de arriba). Esc cierra y regresa el foco a lo que lo tuviera antes de abrir. Contenido: las 4 categorías (navegación/cobro/dropdown/carrito) **derivadas** de `ATAJOS_COBRO` en `src/lib/cobro/atajos.ts` (`GRUPOS_AYUDA`, calculado con `Object.values(...).filter(...)` — agregar un atajo ahí lo hace aparecer solo, sin tocar el overlay). "?" no actúa con el foco en un campo de texto (es carácter imprimible, a diferencia de las F-keys). Hint discreto "? ayuda" clicable junto al conteo de artículos del ticket.
- [x] **Descubribilidad:** cada acción con atajo muestra su tecla en pantalla — nav completa, Cobrar, forma de pago, dropdowns y carrito.
- [x] **Aditivo, no sustituto:** el mostrador puede ser tablet táctil — el teclado se **suma**, los botones y el mouse siguen intactos. Foco visible (accesibilidad).
- **DoD:** una venta completa (3 productos con cantidades vía `n*código` → cobrar en efectivo con cambio → imprimir) hecha **100% por teclado sin tocar el mouse**; no rompe el táctil; `tsc`/`build`/`db:test` verdes. *(F11 se reserva aquí para mayoreo, que llega en el Sprint 9.)* **Pendiente de Abraham:** confirmar en la PWA instalada que las teclas nuevas (flechas/Enter/Esc/Supr/+/−) disparan tal cual — no son F-keys, así que no deberían tener el problema de F1/F3, pero falta la confirmación física.

> 📄 **Decisiones de teclado/accesibilidad consolidadas (fuente de verdad del *por qué*): [../02-producto/Mapa_de_Teclas_Decisiones.md](../02-producto/Mapa_de_Teclas_Decisiones.md)** — regla madre "operador primero", sin combos, **nav por Tab (F4/F7 fuera, decisión 8-jul)**, mapa actual, teclas reservadas y pendientes. `src/lib/cobro/atajos.ts` es la fuente en código.
>
> ✅ **Ajuste "nav = Tab" aplicado (8-jul):** F4/F7 ya no navegan — se sacaron del listener global y de `atajos.ts`, y sus `KeyHint` de la barra de navegación (`app-shell.tsx`). Los `<Link>` de la nav son alcanzables por Tab en orden lógico, con foco visible y Enter/Espacio nativos. `tsc`/`build`/`db:test` verdes; verificado en navegador (orden de Tab, foco visible, F4/F7 inertes, F12/Esc/carrito intactos). F4/F7 quedan reservadas para su uso futuro de Eleventa (Inventario/Entradas).
>
> ✅ **Eliminación total de F-keys + Cobrar = Enter, sistema completo (9-jul, [PR #28](https://github.com/ensoulve/brasa/pull/28), mergeado):** decisión final de Abraham — ni combos ni F-keys, solo teclas universales (Enter/Esc/flechas/Supr/"?") + botones. En `/cobro`: se quitaron F12/F8 (cobrar), F2 (cobrar sin imprimir) del listener y de `atajos.ts`; **Enter con el buscador vacío y carrito con artículos pasa al pago** (guarda anti-escáner: nunca dispara a medio código, `!query.trim()`), Enter con texto sigue agregando; "Cobrar sin imprimir" queda como botón sin tecla. Además, el [Plan_Teclado_Sistema.md](../02-producto/Plan_Teclado_Sistema.md) se ejecutó completo: menú de navegación con ←/→ (patrón *menubar* ARIA + roving tabindex) en `app-shell.tsx`; buscador de "recibir mercancía" (`/proveedores/[id]`) con el mismo dropdown por teclado de `/cobro` (↑/↓/Enter/Esc); `autoFocus` agregado en proveedores (lista) y login; anillo de foco parejo en los dropdowns de cobro/recibir mercancía y en el selector de periodo de Reportes. `tsc`/`build`/`db:test` verdes; verificación por lectura de código (barrido pantalla por pantalla, sin controles atorados) — falta la prueba física de Abraham en la PWA instalada. Ver el detalle completo en [Mapa_de_Teclas_Decisiones.md](../02-producto/Mapa_de_Teclas_Decisiones.md) y [Plan_Teclado_Sistema.md](../02-producto/Plan_Teclado_Sistema.md).
>
> ✅ **Corrección — Enter con un solo dueño por contexto (9-jul, mismo PR #28):** Abraham encontró 2 bugs reales al probar el cambio de arriba en la PWA, misma raíz — un `handler` global de `window.keydown` para Enter chocaba con el Enter local del elemento con foco. (1) En "pago", con un botón de forma enfocado (ej. Efectivo), Enter no lo seleccionaba: el listener global se comía el keydown con `preventDefault()` antes de la activación nativa del `<button>`. (2) En el dropdown de sugerencias, un solo Enter agregaba el producto Y además disparaba Cobrar (el `onKeyDown` del buscador y el listener global actuaban sobre el mismo tecleo). **Arreglo:** se quita el manejo de Enter del listener global por completo (solo le queda "?" ayuda y Esc en pago). Enter ahora vive enteramente en el dueño de cada widget: el buscador (`handleScanKeyDown`, con texto agrega/con buscador vacío cobra), el botón de forma enfocado (activación nativa) y el monto (`onEnter` del `MoneyInput`). `tsc`/`build`/`db:test` verdes; verificado en navegador con venta real (folio `C1-000041`): teclear+Enter agrega sin cobrar, buscador vacío+Enter va a pago, Enter selecciona Efectivo, monto+Enter cobra.
>
> ✅ **Aviso de iCloud Passwords en el buscador (9-jul, [PR #29](https://github.com/ensoulve/brasa/pull/29), mergeado):** Abraham reportó que el buscador de `/cobro` (autoFocus, primer campo de la pantalla) disparaba el bocadillo "Enable Password AutoFill" de la extensión iCloud Passwords al enfocarse. Se agregaron las banderas de convención (no estándar web, pero varias extensiones las respetan): `data-lpignore`, `data-1p-ignore`, `data-bwignore`, `data-form-type="other"` (sumadas al `autoComplete="off"` que ya existía). **Límite honesto documentado:** algunas extensiones (iCloud Passwords entre ellas) ignoran a propósito hasta `autoComplete="off"` y muestran su aviso de onboarding con solo enfocar cualquier campo de texto la primera vez en la sesión del navegador — eso ya no se puede apagar desde el HTML de la página; la vía real para un mostrador dedicado es la configuración de la extensión/navegador en esa PC. `tsc`/`build`/`db:test` verdes (sin lógica de dinero involucrada).
>
> 🔨 **Recibido arranca en el monto exacto al elegir Efectivo (9-jul, [PR #30](https://github.com/ensoulve/brasa/pull/30), ABIERTO — pendiente OK de Abraham):** accesibilidad — el "Recibido" ya no obliga a seleccionar "Exacto" ni a teclear el monto para el caso más común (cobrar sin cambio); el valor por default es el total exacto en cuanto se elige "Efectivo" (Cambio $0.00 de entrada, Enter cobra directo). Si el cliente paga con otro billete, `MoneyInput` ahora selecciona todo el texto al enfocarse — un solo tecleo reemplaza el default en vez de agregarse a él. No cambia nada en los campos que ya arrancan vacíos (fondo/conteo de `/turno`, abono de crédito). `tsc`/`build`/`db:test` verdes; verificado en navegador (venta real folio `C1-000042` con el exacto, y un caso con monto distinto con el cambio correcto).

### Cierre adicional 8-jul — huecos de teclado fuera de /cobro  → ✅ CERRADO (misma rama `feat/teclado-etiquetas`)
> Segunda pasada de la auditoría del 8-jul: Abraham encontró que "cerrar Sprint 8" se había quedado corto porque solo cubría `/cobro` — el resto de las pantallas operativas (catálogo, estado de cuenta) y los paneles inline tipo formulario seguían dependiendo del mouse o sin foco/Esc bien portados. Cerrado en el mismo branch, sin tocar dinero:
- [x] **Cancelar venta por teclado (`/cobro`):** F9 dispara `cancelarVenta()` desde el paso "carrito" (mismo patrón "toca de nuevo" que ya tenía, ahora también por tecla); Esc aborta la confirmación armada sin vaciar el carrito. Hint `F9` visible en el botón.
- [x] **Ajustar inventario (`/catalogo`):** al abrir, autoFocus en Cantidad; Enter aplica el ajuste (o guarda el stock mínimo, según el campo); Esc cierra el panel desde cualquier campo y regresa el foco al botón "Ajustar" de esa fila.
- [x] **Abono / Liquidar (`/clientes/[id]`):** autoFocus en el monto al cargar la pantalla; Enter registra (ya existía, confirmado); forma de pago con flechas ← → y foco nativo real (mismo patrón que `/cobro`); el aviso de saldo a favor es un `alertdialog` — el foco entra solo al botón "Confirmar", Esc lo cierra y regresa el foco al monto.
- [x] **Modales/paneles accesibles:** alta de producto (`AgregarForm`, usado en `/cobro` y `/catalogo`) y el panel de ajuste de inventario llevan `role="dialog"` (sin `aria-modal` — son paneles inline, no overlays flotantes; patrón "non-modal dialog" de las WAI-ARIA Authoring Practices, consistente con el anti-look-IA del proyecto: nada de backdrop/glassmorphism). El aviso de saldo a favor lleva `role="alertdialog"`. Los tres: Esc cierra, el foco entra a un campo/botón útil al abrir, y regresa al disparador real al cerrar (vía ref al botón que lo abrió — no siempre el mismo, ej. "Agregar producto" del toolbar vs. del estado vacío).
- [x] **Auto-enfocar el input principal al cargar la pantalla** (mismo criterio que ya tenía `/cobro`): buscador en `/catalogo` y `/clientes`, monto del abono en `/clientes/[id]`.
- [x] **Etiquetas nuevas en pantalla:** hints `KeyHint` para F9, Enter y Esc en cada acción nueva de arriba — mismo criterio de descubribilidad que el resto de Sprint 8.
- **DoD:** `tsc`/`next build`/`db:test` verdes; nada toca `crear_venta` ni ninguna RPC de dinero — es UI + teclado. Verificación por lectura del código (sin capturas — no hay lógica de dinero que exija probarla en navegador). **Pendiente de Abraham:** confirmar en la PWA instalada que estas teclas (ninguna es F-key) disparan igual que en pestaña normal.

## Sprint 9 — Niveles de precio (mayoreo y más)  → ✅ 9A y 9B HECHOS Y EN `main`
**Plan detallado: [Sprint_9_Precio_Mayoreo.md](Sprint_9_Precio_Mayoreo.md).**
**No copiamos a Eleventa, la superamos donde su gente lo exige** (decisión de Abraham, 7-jul): en vez del único mayoreo manual de Eleventa, construimos **N niveles de precio definibles por el dueño** (menudeo/medio mayoreo/mayoreo…) que el cajero **fuerza con un botón por renglón** (que cicla, **sin F-keys**) y que **bajan solos al cruzar una cantidad-umbral** (por saco/caja — clave para forrajes, esto es 9B). Tabla nueva `precio_nivel` (el precio normal se queda en `producto.precio`, esquema extensible sin re-migrar); `crear_venta` recibe un **`nivel_id` por línea** y **recalcula el precio desde el catálogo** (nunca del cliente, candado intacto), congelando el precio aplicado + snapshot `nivel_precio`.

> ✅ **Resuelto (9-jul → construido 11-jul):** el mecanismo de "forzar nivel" es un **botón por renglón** (Tab+Enter o toque), no F11 — Abraham eliminó todas las F-keys ([Mapa_de_Teclas_Decisiones.md](../02-producto/Mapa_de_Teclas_Decisiones.md)). **9A se construyó ya con ese esquema** (si queda algún "F11" en la prose vieja de este backlog o del plan, se refiere al Eleventa original, no a lo nuestro).

**Dividido en dos partes** (decisión de Abraham, 7-jul) para desarrollar y revisar con calma:
- **9A — Niveles + mayoreo manual (botón por renglón):** ✅ **hecho y en `main`** (11-jul, `feat/niveles-precio-9a`) — migración `20260709000001_niveles_precio.sql` (`precio_nivel` + `venta_linea.nivel_precio`), `crear_venta` por `nivel_id`, 8 pruebas SQL del dinero, editor de niveles en catálogo, botón de nivel por renglón en cobro, ticket (pantalla + papel Go), offline. Verificado en navegador (folio C1-000043 al nivel Mayoreo). **Aquí vivía todo el riesgo de dinero; el candado quedó intacto.** Supera a Eleventa (multi-nivel). *Pendiente: revisión física de Abraham + reinstalar el agente Go para el nivel en papel.*
- **9B — Automático por cantidad:** ✅ **hecho y en `main`** (11-jul, `feat/niveles-precio-9b`, [PR #32](https://github.com/ensoulve/brasa/pull/32)) — **sin migración** (la columna `cantidad_minima` ya nace en 9A): puro frontend. El dueño pone una **cantidad-umbral** por nivel (piezas/kg) y el precio **baja solo** al cruzarla; el botón por renglón cicla **Auto → niveles → Normal → Auto** para forzar a mano (ignora el umbral), con etiqueta `auto`/`manual`. Helper puro `resolverNivel` con **11 pruebas unitarias** (`npm run test:unit`, `node --test` nativo). Candado del dinero intacto (el cobro manda un `nivel_id` que 9A ya sabe cobrar). Verificado en navegador contra la base real. *Pendiente: revisión física de Abraham.*

## Sprint 10 — Devoluciones / cancelación + reimprimir ticket ("Ventas del día")  → ✅ **CERRADO — 10A + 10B + 10C en `main`** ([PR #34](https://github.com/ensoulve/brasa/pull/34)/[#35](https://github.com/ensoulve/brasa/pull/35)/[#36](https://github.com/ensoulve/brasa/pull/36))
**Plan detallado: [Sprint_10_Devoluciones.md](Sprint_10_Devoluciones.md)** (11-jul-2026).
Pantalla `/ventas` → **devolver artículo** (parcial) o **cancelar venta** (completa), regresando al inventario y reflejándose en el corte del **turno actual** (patrón de reversa como abono/compra: venta inmutable + `devolucion`/`devolucion_linea` + `registrar_devolucion()` `SECURITY DEFINER`). Incluye **reimprimir ticket**. **Punto delicado (resuelto en el plan):** el reembolso es una **salida de efectivo** del turno → el corte pasa a **flujo de efectivo físico** (entró − salió), no "filtra canceladas". Plan **cerrado y revisado con investigación web de la doc oficial de Eleventa** (11-jul; decisiones de alcance por defecto de Cowork, reversibles por Abraham); dividido en **10A** (devoluciones de ventas pagadas + corte), **10B** (devoluciones de ventas a **crédito** → reduce el saldo del cliente, la investigación corrigió que Eleventa sí lo soporta) y **10C** (reimprimir). Listo para construir.

## Sprint 11 — Agente de impresión sin fricción (agente tonto + auto-actualización)  → 📋 **PLAN CERRADO** (12-jul-2026)
**Plan detallado: [Sprint_11_Agente_Sin_Friccion.md](Sprint_11_Agente_Sin_Friccion.md).**
**Por qué se coló aquí (decisión de Abraham, 12-jul):** cada cambio de cómo se ve el ticket (mayoreo 9A/9B, "A CRÉDITO" 7, "REIMPRESIÓN" 10C) obliga a **recompilar y reinstalar el `.exe` del agente** — deuda de arquitectura que ya nos mordió 3 veces. Se sube a Sprint 11 y **los demás se recorren**. Dos piezas: **11A — agente tonto** (el render del ticket se mueve a la app y se verifica byte-idéntico contra el golden Go; el agente gana `/imprimir-crudo` y solo empuja bytes → un cambio de ticket **ya nunca toca el agente**) y **11B — auto-actualización** (manifiesto de versión + `minio/selfupdate` con `sha256`/rollback + reinicio del servicio). **No toca dinero ni inventario.** **Timing clave:** el agente aún NO está instalado en la tienda, así que hacerlo **antes del arranque** = la tienda nace con la versión buena y **nunca distribuimos el agente gordo**. Cumple la promesa de auto-update que la [Arquitectura de Impresión §5](../03-tecnico/Arquitectura_de_Impresion.md) ya hacía sin construir.

## Sprint 12 — Ventas en espera / varios tickets (paridad Eleventa)  → ✅ **MERGEADO** ([PR #42](https://github.com/ensoulve/brasa/pull/42), 18-jul-2026) → CERRADO
Dejar una venta **en espera** para atender a otro cliente y regresar. **Gap real que destapó la foto de la tienda.** Toca **solo la UI de cobro** (varios carritos) — **no cambia el candado**: un ticket en espera es puro estado de cliente, la venta se materializa solo al cobrar por el `crear_venta` de siempre.

**Cómo lo hacen los POS reales (investigación 14-jul, fuentes abajo).**
- **Eleventa** (nuestro incumbente, escritorio): los tickets son **pestañas** ("Ticket 1 / 2 …"); al aparcar **te pide nombrarlo** (nombre del cliente / n.º de mesa) para reencontrarlo; los guarda **4 días** y purga.
- **Loyverse** (POS web/móvil, el más parecido a nosotros): "Open tickets" = guardas la orden antes de cobrar con un botón *Save*. Es **local-first + sync**: funcionan offline y **se sincronizan entre todas las cajas de la misma tienda** al reconectar (para que varios cajeros trabajen el mismo pool).
- **Almacenamiento**: para un POS web lo correcto es **IndexedDB** (async, gigas, datos estructurados), no `localStorage` (5 MB, síncrono) ni memoria (se pierde al recargar).

**Decisiones cerradas (Cowork, apoyadas en lo de arriba):**
1. **Persistencia: local en el equipo (IndexedDB), local-first.** Reusa la infra que ya existe (`src/lib/offline/db.ts`, stores versionados). Un ticket en espera **sobrevive recarga de la PWA y reinicio de la PC** — justo lo que evita el "se sintió para atrás". Server-side sería sobre-ingeniería para el piloto (**una sola caja**).
2. **Alcance: varios tickets a la vez** (paridad Eleventa/Loyverse), no "solo uno". El modelo de N carritos (arreglo de estados + índice activo) casi no cuesta más que uno.
3. **Nombrar cada ticket al aparcarlo** (como ambos): default `Ticket N`, con campo **opcional** para nombre del cliente. Es *cómo* se encuentra el ticket correcto cuando el cliente regresa — usabilidad central, no cosmético.
4. **Sync-ready sin construir sync.** Cada ticket lleva **`id` estable (uuid) + `actualizado_en` (timestamp)** desde el inicio, para que agregar después la capa de sync al servidor (tiendas multi-caja / vertical restaurante) sea un **añadido, no un rediseño**. En el piloto **no** se sincroniza nada.
5. **Caducidad/limpieza** (como el purge de 4 días de Eleventa): al abrir el cobro se **barren** los tickets en espera más viejos que un umbral (config, default **4 días**) para que no se acumulen abandonados.

**Cómo funciona — UX sin mouse, sin F-keys (fiel al [Mapa de Teclas](../02-producto/Mapa_de_Teclas_Decisiones.md)).**
- Hoy el carrito vive en `cobro-client.tsx` como `carrito: CarritoLinea[]` + su contexto (cliente/nivel/teléfono). **"En espera"** guarda **ese estado completo** y abre uno nuevo vacío.
- Se invoca con **botón visible** ("En espera") — cubrimos la función de Eleventa (F6) **con botón, no con tecla**, como quedó acordado. Un botón **"Tickets en espera (N)"** abre la lista; dentro se navega con **flechas ↑↓ + Enter** (mismo patrón de menubar/roving tabindex ya usado). **Sin teclas globales nuevas** que choquen con "Enter = Cobrar en caja vacía".
- **Recuperar** un ticket restaura **todo su contexto** (líneas + cliente + nivel + teléfono), no solo las líneas.
- Descubribilidad: el botón muestra el **conteo** (N) para que se vea que hay tickets guardados (combate el "se siente incompleto" de la ola).

**Candado (línea roja).** Un ticket en espera **NO** crea `venta`, `venta_linea` ni `movimiento_inventario`. Vive solo en IndexedDB del equipo. **No toca ninguna RPC ni ningún store de dinero.** No confundir con `ventas_pendientes` (store existente = ventas **ya cobradas** offline esperando subir): **store y nombres separados** (nuevo: `ventas_en_espera`).

**Bordes a cubrir:** carrito vacío → botón "En espera" deshabilitado (no-op); solo se aparca desde el paso `carrito`, **no** a media pago; al **cobrar** o **cancelar** un ticket recuperado, se borra de la lista; tope generoso de tickets simultáneos (p. ej. 20) para no acumular sin fin; si IndexedDB no está disponible (modo privado raro), degradar a memoria con aviso, nunca romper el cobro.

**DoD.** Aparcar/recuperar/cambiar entre N tickets 100% por teclado (flechas+Enter, sin F-keys, sin mouse); nombre opcional al aparcar; persistencia probada contra recarga de la PWA; `id`+`actualizado_en` en cada ticket; barrido de caducidad; **cero** escritura a dinero/inventario (revisar que no se llame ninguna RPC al aparcar); `tsc`/`build`/`test:unit`/`db:test` verdes; `graphify update .`.

*Fuentes:* [Eleventa — atender a varios](https://eleventa.com/aprender/atender-a-varios) · [Loyverse — open tickets](https://help.loyverse.com/help/open-tickets) · [Loyverse — sync](https://help.loyverse.com/help/tickets-synchronizations) · [Loyverse — offline](https://support.loyverse.com/en/articles/3178196-offline-use-of-loyverse-pos) · [MDN — IndexedDB](https://developer.mozilla.org/en-US/docs/Web/API/IndexedDB_API/Using_IndexedDB).

## Sprint 13 — Movimientos de efectivo: entradas / salidas de caja (paridad Eleventa)  → ✅ **MERGEADO** ([PR #43](https://github.com/ensoulve/brasa/pull/43), 18-jul-2026 · plan [Sprint_13_Entradas_Salidas_Caja.md](Sprint_13_Entradas_Salidas_Caja.md))
> **Estado (18-jul-2026):** candado intacto (`movimiento_caja` con `revoke` + RPC `SECURITY DEFINER`), corte suma `+entradas −salidas` netas de reversos con dos columnas congeladas, espejo en vivo (`resumenTurno`) idéntico, cancelar = reverso, UI 100% teclado sin F-keys. Endurecido (regla "nada a medias"): `registrar`/`cancelar` exigen ser dueño del turno o dueño-admin (como `cerrar_turno`) + prueba negativa. **⚠️ Riesgo aceptado por Abraham:** mergeado sin la prueba de corte en vivo (código verde en tsc/build/db:test, pero nadie ha cuadrado un corte real en la app). **Pendiente, no bloquea:** correr ese corte de prueba una vez. Detalle vivo en [ESTADO](../_meta/ESTADO_DEL_PROYECTO.md).
Meter/sacar dinero del cajón fuera de las ventas (entrada / salida, con **botones** — sin F-keys, decisión 9-jul), con motivo, reflejado en el **corte**. **Gap real de la foto.** Toca dinero/corte → RPC con candado + prueba SQL (mismo patrón que el resto del dinero). **Plan escrito 15-jul** (Cowork), con investigación de la doc oficial de Eleventa: tabla `movimiento_caja` con candado, RPCs `registrar_/cancelar_movimiento_caja`, `cerrar_turno` suma entradas − salidas al `efectivo_esperado`, UI dentro de la pantalla de Turno. Decisiones por defecto reversibles por Abraham (rol, motivo, límite de efectivo diferido) en §7 del plan. *(El corte del Sprint 10 §4 ya dejó la puerta abierta a sumar estos movimientos al `efectivo_esperado`.)*

## Sprint 14 — Producto común ("Varios") + Verificador de precios (paridad Eleventa)  → ✅ **MERGEADO** ([PR #57](https://github.com/ensoulve/brasa/pull/57), 27-jul-2026 · plan [Sprint_14_Producto_Comun_Verificador_Precios.md](Sprint_14_Producto_Comun_Verificador_Precios.md))
Dos funciones de mostrador: **producto común** (vender algo sin registrar, tecleando el precio al vuelo — Ctrl+P en Eleventa, botón en la nuestra) y **verificador de precios** (consultar un precio sin agregarlo a la venta — F9 en Eleventa, botón en la nuestra). Investigado a fondo en la doc oficial de Eleventa; producto común encontró de paso un gap real en `registrar_devolucion()` (truena con líneas sin `producto_id`) que este sprint también corrigió — confirmado en vivo (venta con línea libre devuelta sin tronar, antes y después del fix). `db:test`/`tsc`/`build` verdes; camino feliz verificado en navegador para ambas partes.

---

## Sprint 15 — Rediseño: pulido plano en operación + acento claymorphism en deleite  → ✅ **CONSTRUIDO** ([PR #48](https://github.com/ensoulve/brasa/pull/48), mergeado 22-jul-2026 · plan [Sprint_15_Rediseno_Claymorphism.md](Sprint_15_Rediseno_Claymorphism.md))
Dos partes, ninguna tocó dinero: **Parte A** — pulido plano en operación (auditoría + corrección contra `Sistema_de_Diseno.md` en las ~10 pantallas reales, incluido un `loading.tsx` faltante que Code encontró de paso). **Parte B** — acento claymorphism en los 7 **estados vacíos reales**, extraídos a un componente compartido `EstadoVacio`. **Superado por el Sprint 16** (ver abajo): el alcance "deleite sí / operación no" de este sprint fue la regla vigente hasta el 22-jul-2026 — la decisión cambió a clay completo en todo el sistema, así que el "pulido plano" de la Parte A se extiende con sombra en el Sprint 16, no se descarta.

---

## Sprint 16 — Claymorphism completo en pantallas operativas  → ✅ **MERGEADO** ([PR #49](https://github.com/ensoulve/brasa/pull/49)/[#50](https://github.com/ensoulve/brasa/pull/50) addendum, 23/25-jul-2026 · plan [Sprint_16_Clay_Completo_Operacion.md](Sprint_16_Clay_Completo_Operacion.md))
> 🎯 **Decisión final de Abraham (23-jul-2026):** el claymorphism se extiende a TODO el sistema — ya no hay separación deleite/operación. Historial completo y criterio de reversión (hipótesis a validar con el piloto) en [Anti_Look_IA.md §1.1](../02-producto/Anti_Look_IA.md). Objetivo visual: [Pulido_Operacion_Referencia.html](../02-producto/Pulido_Operacion_Referencia.html). Receta: [Rediseno_Claymorphism_Spec.md](../02-producto/Rediseno_Claymorphism_Spec.md).

Aplica la receta clay (panel/renglón/CTA/menú) a las mismas ~10 pantallas + login que Sprint 15 Parte A dejó en plano. Incluye subir el botón "Abrir turno" (PR #48) de la versión suavizada a clay completo, y corregir un bug real de layout (nombre de producto se encima con el precio en renglones angostos). Sonnet 5·Extra.

---

## Sprint 17 — Identidad y consistencia (el grano + limpieza de oficio)  → ✅ **MERGEADO** ([PR #51](https://github.com/ensoulve/brasa/pull/51), 25-jul-2026 · plan [Sprint_17_Identidad_y_Consistencia.md](Sprint_17_Identidad_y_Consistencia.md))
> 🎯 **No es más claymorphism.** Revisión de diseño hecha en la app real corriendo (25-jul), tras cerrar Sprint 16. Objetivo visual aprobado por Abraham: [Identidad_y_Consistencia_Referencia.html](../02-producto/Identidad_y_Consistencia_Referencia.html).

Tres partes. **A — errores objetivos:** el Panel está desalineado 320px con su propio `h1` (medido con `getBoundingClientRect`) y es una columna angosta en pantalla ancha; `/ventas` es el único estado vacío que no usa `EstadoVacio` (usa `border-dashed`, convención de placeholder); el error de "no se encontró" en Cobro sale a ~700px del campo que lo causó. **B — identidad:** construir el **grano**, documentado desde el 25-jun en `Sistema_de_Diseno.md` y listado en `Anti_Look_IA.md` como el reemplazo del glow, con **0 apariciones en el código** — es la única capa de marca que quedó sin construir. **C — consistencia:** la mono-mayúscula está en todo lo chico y dejó de ser señal (+ el eyebrow repite el `h1`: "REPORTES" sobre "Reportes"); el ámbar hace de acento y de advertencia a la vez mientras `--warning`/`--destructive` existen sin usarse; y una existencia negativa (`-3`) se ve idéntica a un `11`, que es un error operativo invisible. Sonnet 5·Extra.

---

## Sprint 18 — Densidad, escala y confirmación  → ✅ **MERGEADO** ([PR #52](https://github.com/ensoulve/brasa/pull/52), 26-jul-2026 · plan [Sprint_18_Densidad_y_Escala.md](Sprint_18_Densidad_y_Escala.md))
> 🎯 **Segunda ronda de revisión de diseño**, ésta de *comportamiento bajo uso real* (la del Sprint 17 fue de superficie). Todo medido en la app corriendo. Objetivo visual: [Densidad_y_Escala_Referencia.html](../02-producto/Densidad_y_Escala_Referencia.html).

**A — Densidad (lo más importante):** el ticket de `/cobro` muestra **3 artículos** (lista de 228px ÷ renglón de 68px) mientras sobran **165px de pantalla vacía** debajo, porque el panel tiene alto fijo. Una canasta de abarrotes son 5–15 artículos. Meta: **≥6 renglones a 1366×768**, bajando el renglón a 56px (= 44px de botón táctil + 6+6 de padding; el botón no se toca) y haciendo que los paneles crezcan con la ventana. **B — Escala:** hay 8 tamaños de texto en uso, cinco apretados entre 10 y 14 (1px de diferencia no es jerarquía) y un hueco entre 16 y 24; se adopta `11·12·14·16·20·24·32` y se le da trabajo al peso 600 (hoy 4 usos). **C — Confirmación:** nada avisa que el producto entró; el beep del escáner confirma la *lectura*, no que el POS *encontró* el producto — resalte del renglón nuevo + sonido solo en fallo, apagable. **D:** `4px` de radio usado 150 veces fuera del sistema de tokens. Sonnet 5·Extra.

---

## Sprint 19 — Navbar: separar operación de administración  → ✅ **MERGEADO** ([`61009ef`](https://github.com/ensoulve/brasa/commit/61009ef3356c977ba5b61b30b9ec17d43da9ced5), probado en pantalla por Abraham · plan [Sprint_19_Navbar_Administracion.md](Sprint_19_Navbar_Administracion.md))
Los 9 botones del navbar de dueño-admin le dan el mismo peso visual a lo que se usa cada 30 segundos (Cobro, Turno) que a lo que se usa de vez en cuando (Ventas, Panel, Reportes, Configuración) — ni Eleventa ni los POS web modernos revisados (Shopify, Lightspeed, Clover, Loyverse, Toast) hacen eso (ver [Investigacion_Eleventa.md §9.5](../04-investigacion/Investigacion_Eleventa.md)). **Decisión de Abraham (27-jul-2026), tras ver el mockup [Navbar_Referencia.html](../02-producto/Navbar_Referencia.html):** Opción B — la fila baja a 6 botones (los 5 de operación sin cambio + un botón nuevo "Administración"), con Ventas/Panel/Reportes/Configuración dentro de un menú desplegable. El cajero no nota ningún cambio (nunca vio esos 4). Sonnet 5·Medio.

---

## Sprint 20 — Offline de verdad: local-first (paridad real con Eleventa)  → ✅ **Parte A construida, corregida y verificada en vivo — commit en `feat/sprint-20a-ciclo-diario-offline`, pendiente de merge con OK de Abraham** ([Sprint_20_Offline_Local_First.md](Sprint_20_Offline_Local_First.md) · arquitectura: [Arquitectura_Offline_Local_First.md](../03-tecnico/Arquitectura_Offline_Local_First.md))
Abraham preguntó qué pasa si la tienda se queda semanas sin wifi. Auditoría del código: **solo 2 de ~25 escrituras sobreviven sin internet** (cobrar y abonar); truenan turno/corte, devoluciones, compras, catálogo, clientes, inventario. Y como cada pantalla se arma en el servidor, tras un reinicio se sirve una **foto congelada** del último render — si no hay turno vivo en esa foto, **la tienda no puede vender**. **Rumbo elegido por Abraham (27-jul-2026):** motor de sincronización + base local (PowerSync + SQLite en el navegador), con el camino de escritura pasando por las **mismas RPCs de siempre** para no romper el candado del dinero. **Las 4 decisiones de negocio quedaron CERRADAS** (§5 de la arquitectura): gana el corte local con discrepancia visible · se vende con existencia negativa avisando · el límite de crédito avisa y permite con confirmación · se entra con **PIN local por cajero**.

⚠️ **No cabe en un sprint — va en 4 partes:** **A** = **el ciclo diario completo sin internet** (entrar con PIN → abrir turno → vender → cerrar turno con su corte), más persistencia de almacenamiento, íconos de la PWA y señal de frescura (**lista para construir, Sonnet 5·Extra**) · **B** (PowerSync + reescribir la capa de lectura de ~10 pantallas — la más grande) · **C** (las ~19 escrituras restantes) · **D** (reconciliación y bordes). B/C/D **sin prompt a propósito**: escribirlos hoy sería adivinar, y ése es justo el error que costó una corrección en el Sprint 17.

> **El ciclo de turno estaba en la Parte C y se movió a la A** al verificar el plan contra el código: sin `abrirTurno` offline, la Parte A cubría el reinicio a media jornada pero **no el arranque del día siguiente** — turno cerrado ayer, imposible abrir uno hoy, tienda sin vender. En un corte de semanas ése es el caso normal, no el borde.

> **Revisión de Cowork (27-jul-2026) + cierre de Code (mismo día):** Cowork revisó el código completo de la Parte A (candado del dinero intacto, `tsc`/`eslint`/`test:unit` en verde, `rls_isolation.sql` bien construido) y encontró un hallazgo real: las iteraciones de PBKDF2 del PIN (210,000) citaban OWASP para SHA-256, cuando esa cifra es la de OWASP para SHA-512 (SHA-256 son 600,000). Code aplicó la corrección y corrió la prueba en vivo completa (`npm run preview`, red cortada de verdad): login → PIN → abrir turno → cortar internet → reinicio de navegador → cobrar → **cerrar turno con corte** → **abrir turno nuevo offline** (el hueco original) → vender → reconectar → todo sincronizó en orden. **La prueba en vivo encontró y corrigió 4 bugs reales invisibles a la lectura de código** — el más grave: el service worker nunca persistía en caché ninguna página visitada en producción (la escritura no estaba protegida con `event.waitUntil()` y se perdía siempre). `tsc`/`build`/`test:unit` verdes; `db:test` no se pudo re-confirmar por falta de IPv6 en la máquina en este momento (ya había pasado antes en esta misma construcción). Detalle punto por punto y los 4 bugs con su corrección exacta en el [addendum de cierre del Sprint 20](Sprint_20_Offline_Local_First.md#addendum--cierre-de-code-verificación-en-vivo--4-bugs-reales-encontrados-27-jul-2026).

---

## Sprint 21 — Fricciones reales de mostrador (visita a la tienda)  → 📋 **planeado, listo para construir** ([Sprint_21_Friccion_Real_de_Mostrador.md](Sprint_21_Friccion_Real_de_Mostrador.md))
Abraham visitó la tienda del papá (27-jul-2026): agente, escáner, impresora y caja probados en la PC real, todo bien. Habló con las cajeras y salieron **4 fricciones reales**, las 4 verificadas contra el código (no por suposición): **(A)** el escáner no escribe si el buscador de Cobro perdió el foco (bug real — "Volver al ticket" y una búsqueda fallida por clic lo dejan varado) · **(B)** entrada/salida de caja solo se puede registrar desde `/turno`, sin atajo ni acceso desde `/cobro` (donde vive el cajero) · **(C)** no hay pago mixto real (dos formas reales en una venta, ej. efectivo+tarjeta) — **hallazgo bueno:** `crear_venta()` YA lo soporta sin ningún cambio de RPC, es puramente un límite de la interfaz · **(D)** no hay forma de desactivar productos viejos en lote, y el control individual que ya existe (`toggleActivo`) está oculto para cajero (recomendación de Cowork: que siga así, dueño-admin — agregar solo la selección múltiple). Sonnet 5·Medio.

---

## Sprint 22 — Accesibilidad  → 📋 **planeado, listo para construir** ([Sprint_22_Accesibilidad.md](Sprint_22_Accesibilidad.md))
Auditoría WCAG 2.1 AA por lectura directa de código (no Figma, no escaneo automatizado) sobre las 12 pantallas del sistema. No toca dinero ni RPCs — es una pasada de ARIA/foco/semántica. Cinco partes: **(A)** contenido dinámico que hoy no se anuncia a un lector de pantalla (confirmación de venta, feedback de escaneo, abonos, recepción de mercancía) — el hueco más grande, ningún `aria-live`/`role="status"` existe hoy en todo el repo · **(B)** buscadores tipo combobox sin `aria-activedescendant` (Cobro, cliente, verificador de precios, proveedor) · **(C)** selectores de opción (forma de pago, periodo de reportes, USB/Red) que solo comunican su estado por color, sin `aria-pressed`/`aria-current` · **(D)** diálogos de alta de Clientes/Proveedores por debajo del estándar ya usado en Catálogo (foco/Escape) · **(E)** ~10 detalles sueltos agrupados (labels sin asociar, `th scope`, checkboxes de selección en lote bajo 44px, encabezados faltantes, signo del cambio insuficiente mostrado como $0.00). Fable 5·Max.

---

## Sprint 23 — Configuración  → 📝 título (decisión de Abraham, 27-jul-2026 — sin planear todavía)
Trabajo sobre la pantalla `/configuracion`. Sin detallar a propósito, mismo criterio que el Sprint 22.

---

## Sprint 24 — Catálogo real + Observabilidad (cierra E1 y E7)  → 📝 título (re-secuenciado tras paridad + rediseño + navbar + offline + fricción de mostrador + accesibilidad + configuración)
Ya no es lo primero: para que el papá opere necesita **sentirlo como Eleventa** (paridad) antes que **cargarle sus 1000+ productos**. Contenido (a detallar al llegar):
- **Importador del catálogo real de Eleventa** (`scripts/import-eleventa.mjs`): upsert idempotente por `codigo_barras`, dry-run + `--apply`, reporte; maneja productos a granel y carga costos (habilita la ganancia real en `/reportes`). *Depende del export que saque Abraham en la tienda.*
- **Observabilidad** (cierra los 2 pendientes del Sprint 7): health-check + alerta a Abraham si se cae; captura de errores (Sentry); telemetría mínima (tiempo de cobro, ventas offline sincronizadas).

---

## Hito: arranque en sitio  → *(no es código — dueño del hito: **Abraham**)*
Poner el piloto a operar en la tienda de verdad. Ordenado, con dependencias:

1. **Levantamiento** en la tienda ([checklist](Levantamiento_Tienda_Piloto.md)) — hardware, internet, export de Eleventa, formas de pago. *(Desbloquea el importador del Sprint 15 y la prueba física.)*
2. **Prueba física de impresión** con la PC Win7 + impresora eQual USB 58 mm *(pendiente viejo; no bloquea el código)*.
3. **Carga del catálogo real** con el importador del Sprint 15, ya con el export en mano.
4. **Capacitación** del papá/cajero + **arranque acompañado** (Etapas 5–6 de la [Hoja de Ruta](../00-equipo/Hoja_de_Ruta.md)).
5. **Ventana de estabilización:** unos días operando con Cowork/Code atentos a la telemetría y las alertas de observabilidad.

Con esto la tienda **opera a diario** = la prueba que da credibilidad para vender (y abre la bifurcación estratégica de abajo).

## Siguiente ola — Fast-follow (P1) — orden, estado y diseños en cola
*(Cowork va planeando adelantado mientras Code construye; los prompts se ajustan tras cada revisión.)*

1. ✅ **Venta por peso/granel** — TERMINADO (PR #19 + fix #20). Integración de báscula (auto-lectura) = P2.
2. ✅ **Crédito** (venta a crédito de clientes) — **CONSTRUIDO, revisado y MERGEADO a `main`.** Nombre como Eleventa: cliente + saldo + abonos + estado de cuenta + límite + recordatorio WhatsApp. Camino del dinero correcto: `crear_venta` con conciliación airtight + `FOR UPDATE` en el límite, `registrar_abono` idempotente, corte determinista (abonos en efectivo suman, crédito no), `movimiento_cuenta` inmutable con candado. Offline + 4 pruebas de dinero en verde.
3. ✅ **Reportes** — **CONSTRUIDO, verificado y MERGEADO a `main`.** `/reportes` dueño-admin, casi todo solo lectura + 1 toque cuidado al dinero: `venta_linea.costo_unitario` congelado por `crear_venta()` (migración `20260707000002`), con prueba en `rls_isolation.sql`. Periodos (hoy/ayer/semana desde lunes/mes/personalizado) en zona horaria de la tienda; resumen ventas (incluye crédito) vs. cobrado en efectivo; ganancia con **3 estados honestos** (exacta/aproximada/sin datos — ver ESTADO); desglose por forma de pago; más vendidos por importe; inventario (valor + stock bajo) + cuentas por cobrar.
4. ✅ **Proveedores / Compras** — **CONSTRUIDO y MERGEADO a `main`.** `/proveedores` (registro) + "recibir mercancía": RPC `registrar_compra` (SECURITY DEFINER) que sube `existencia` con el **candado de inventario**, registra movimiento `'entrada'` (nuevo `compra_id`), actualiza `producto.costo`, y arma `compra`/`compra_linea`. **Cuentas por PAGAR** ligero (compra pendiente/pagada + total que se debe a proveedores — espejo de las cuentas por cobrar). **Corrección post-review (7-jul):** marcar una compra como pagada/revertir a pendiente ahora exige **dueño-admin** (`marcar_compra_pagada()`/`marcar_compra_pendiente()`, gate en la RPC) — es una aserción financiera, no operación de mostrador; `registrar_compra()` sigue sin gate (tarea operativa, como cobrar). Historial de compras paginado (50 + "Mostrar más"); idempotencia de la recepción acuñada una sola vez por intento en el cliente.

**Secuencia (rumbo elegido por Abraham, 7-jul-2026):**
- **A) Piloto EN VIVO de verdad — EN CURSO, ya planeado arriba como [Sprint 8](#sprint-8--catálogo-real--observabilidad-cierra-e1-y-e7--📋-planeado-7-jul-2026) + [Hito: arranque en sitio](#hito-arranque-en-sitio--no-es-código--dueño-del-hito-jesús).** Catálogo real del papá + observabilidad (código), luego prueba física + capacitación + arranque acompañado (en sitio). Convierte el piloto en tienda operando a diario = la prueba que da credibilidad para vender. **← aquí vamos.**
- **B) Bifurcación estratégica (decisión de Abraham, DESPUÉS del arranque):** **Restaurante (Lalo's)** —la meta comercial y mina de referidos: mesas, comandas, KDS, menú digital, IA de voz— **vs. monetización + onboarding self-serve** de la plataforma (planes/suscripción, "elige tu giro y se configura solo"). **Recomendación de Cowork:** **Restaurante/Lalo's** primero (alinea con la [estrategia](../01-negocio/Estrategia_Ganar_Lalos.md); la monetización self-serve conviene cuando haya demanda real que atender). Marco: [Plataforma_y_Verticales.md](../02-producto/Plataforma_y_Verticales.md).

*(CFDI **fuera** para esta tienda — el dueño prefiere el portal del SAT. Recargas/pago de servicios, báscula integrada y multi-sucursal = P2, más adelante.)*

---

## Documentos relacionados
[../02-producto/PRD_Vertical_Comercio.md](../02-producto/PRD_Vertical_Comercio.md) · [Backlog_y_Sprints.md](Backlog_y_Sprints.md) · [../03-tecnico/Arquitectura_Tecnica.md](../03-tecnico/Arquitectura_Tecnica.md) · [../03-tecnico/Modelo_de_Datos.md](../03-tecnico/Modelo_de_Datos.md) · [Levantamiento_Tienda_Piloto.md](Levantamiento_Tienda_Piloto.md) · [../00-equipo/Hoja_de_Ruta.md](../00-equipo/Hoja_de_Ruta.md)
