# Backlog del piloto v1 — Vertical Comercio 🛒

*Plan de construcción para Claude Code. Fecha: 28 de junio de 2026.*
**Para qué:** convertir el [PRD_Vertical_Comercio.md](../02-producto/PRD_Vertical_Comercio.md) en **épicas → historias → sprints** con criterios de hecho (DoD), listo para empezar a construir el **piloto en la tienda del papá**. Solo cubre el **v1 (P0)**; el fast-follow (peso, fiado, CFDI) está al final como siguiente ola.

> **Stack del piloto (decidido):** Next.js en **Cloudflare** (OpenNext) · **Supabase Free** (Postgres + RLS + Auth + Realtime) · respaldo **`pg_dump` horario a Cloudflare R2** (offsite, $0) · PWA con **offline** (IndexedDB) · **puente de impresión local** (ESC-POS). Ver [../03-tecnico/Arquitectura_Tecnica.md](../03-tecnico/Arquitectura_Tecnica.md) y [../03-tecnico/Decision_Tecnica_Base_de_Datos.md](../03-tecnico/Decision_Tecnica_Base_de_Datos.md).

> **Definición de Hecho (DoD) global:** código en TypeScript + pruebas de lo que toca dinero · funciona en **claro y oscuro** y en celular/tablet/PC · estados vacío/cargando/error/offline · respeta RLS multi-tenant · revisado por Jesús en pantalla real.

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
**En vivo:** `https://ensoulve-brasa.ensoulve.workers.dev` · Cómo se construyó y opera: [../03-tecnico/Setup_y_Despliegue.md](../03-tecnico/Setup_y_Despliegue.md).

- [x] **Repo + CI/CD a Cloudflare** (OpenNext): app Next.js que despliega sola desde Git. *(DoD: un push publica en Cloudflare.)* → repo `ensoulve/brasa`; `git push` a `main` → deploy automático (probado en verde).
- [x] **Proyecto Supabase (Free)** + esquema base del **núcleo** con `tenant.tipo_negocio/familia/modulos_activos` (ver [../03-tecnico/Modelo_de_Datos.md](../03-tecnico/Modelo_de_Datos.md) §0–1 y §12). → migraciones en `supabase/migrations/`.
- [x] **RLS multi-tenant**: cada fila lleva `tenant_id`; un usuario solo ve su tienda. *(DoD: prueba que un tenant no puede leer datos de otro.)* → `supabase/tests/rls_isolation.sql`, `npm run db:test` en verde.
- [x] **Auth + roles** (cajero / dueño-admin) con sesión segura. → gating verificado (cajero no escribe lo de admin).
- [x] **Tema claro/oscuro** por dispositivo (default claro) — shadcn + tokens brasa. Ver [../02-producto/Sistema_de_Diseno.md](../02-producto/Sistema_de_Diseno.md) §8.
- [x] **Seed `familia = comercio`**: pantalla principal = cobro de mostrador; módulos de restaurante apagados.
- [x] **Pulidos de accesibilidad y responsive (29-jun-2026, aprobados por Cowork + Jesús):**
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
- [ ] **Monitoreo/health-check** + alerta a Jesús (WhatsApp/correo) si se cae. *(Pendiente.)*
- [ ] **Telemetría** mínima: tiempo de cobro, ventas offline sincronizadas (ver [../03-tecnico/Telemetria_y_DevOps.md](../03-tecnico/Telemetria_y_DevOps.md)). *(Pendiente.)*

---

## Hito: piloto en vivo
Con S1–S7 la tienda **opera de verdad**. Aquí se hace el **levantamiento** ([Levantamiento_Tienda_Piloto.md](Levantamiento_Tienda_Piloto.md)), carga de catálogo real, capacitación y arranque acompañado (Etapas 5–6 de la [Hoja de Ruta](../00-equipo/Hoja_de_Ruta.md)).

## Siguiente ola — Fast-follow (P1) — orden, estado y diseños en cola
*(Cowork va planeando adelantado mientras Code construye; los prompts se ajustan tras cada revisión.)*

1. ✅ **Venta por peso/granel** — TERMINADO (PR #19 + fix #20). Integración de báscula (auto-lectura) = P2.
2. ✅ **Crédito** (venta a crédito de clientes) — **CONSTRUIDO y revisado ([PR #21](https://github.com/ensoulve/brasa/pull/21), sin mergear).** Nombre como Eleventa: cliente + saldo + abonos + estado de cuenta + límite + recordatorio WhatsApp. Camino del dinero correcto (revisión de Cowork 7-jul, ver ESTADO): `crear_venta` con conciliación airtight + `FOR UPDATE` en el límite, `registrar_abono` idempotente, corte determinista (abonos en efectivo suman, crédito no), `movimiento_cuenta` inmutable con candado. Offline + 4 pruebas de dinero en verde. *(PR #21 incluye también #20 y la consolidación de docs.)*
3. ✅ **Reportes** — **CONSTRUIDO y verificado contra la base real del piloto (rama `feat/reportes`, sobre `feat/credito`, sin PR aún).** `/reportes` dueño-admin, casi todo solo lectura + 1 toque cuidado al dinero: `venta_linea.costo_unitario` congelado por `crear_venta()` (migración `20260707000002`), con prueba en `rls_isolation.sql`. Periodos (hoy/ayer/semana desde lunes/mes/personalizado) en zona horaria de la tienda; resumen ventas (incluye crédito) vs. cobrado en efectivo; ganancia con **3 estados honestos** (exacta/aproximada/sin datos — ver ESTADO, hallazgo real: el catálogo semilla no tiene costo capturado); desglose por forma de pago; más vendidos por importe; inventario (valor + stock bajo) + cuentas por cobrar. `tsc`/`next build`/`db:test` en verde.
4. 📋 **Proveedores / Compras** — **PLANEADO, prompt listo (después de Reportes).** `/proveedores` (registro) + "recibir mercancía": RPC `registrar_compra` (SECURITY DEFINER) que sube `existencia` con el **candado de inventario**, registra movimiento `'entrada'` (nuevo `compra_id`), actualiza `producto.costo`, y arma `compra`/`compra_linea`. **Cuentas por PAGAR** ligero (compra pendiente/pagada + total que se debe a proveedores — espejo de las cuentas por cobrar). ⚠️ Toca inventario (existencia por RPC). Se apoya en `movimiento_inventario`/`ajustar_inventario` ya existentes.

**Después del fast-follow — secuencia recomendada (Cowork):**
- **A) Piloto EN VIVO de verdad (`Hito` de arriba):** importar el **catálogo real del papá** (1000+ del export de Eleventa), **observabilidad del Sprint 7** (monitoreo/alerta si se cae + telemetría), y la **prueba física + capacitación + arranque acompañado**. Convierte el piloto en tienda operando a diario = la prueba que da credibilidad para vender.
- **B) Bifurcación estratégica (decisión de Jesús):** **Restaurante (Lalo's)** —la meta comercial y mina de referidos: mesas, comandas, KDS, menú digital, IA de voz— **vs. monetización + onboarding self-serve** de la plataforma (planes/suscripción, "elige tu giro y se configura solo"). **Recomendación de Cowork:** **Restaurante/Lalo's** primero (alinea con la [estrategia](../01-negocio/Estrategia_Ganar_Lalos.md); la monetización self-serve conviene cuando haya demanda real que atender). Marco: [Plataforma_y_Verticales.md](../02-producto/Plataforma_y_Verticales.md).

*(CFDI **fuera** para esta tienda — el dueño prefiere el portal del SAT. Recargas/pago de servicios, báscula integrada y multi-sucursal = P2, más adelante.)*

---

## Documentos relacionados
[../02-producto/PRD_Vertical_Comercio.md](../02-producto/PRD_Vertical_Comercio.md) · [Backlog_y_Sprints.md](Backlog_y_Sprints.md) · [../03-tecnico/Arquitectura_Tecnica.md](../03-tecnico/Arquitectura_Tecnica.md) · [../03-tecnico/Modelo_de_Datos.md](../03-tecnico/Modelo_de_Datos.md) · [Levantamiento_Tienda_Piloto.md](Levantamiento_Tienda_Piloto.md) · [../00-equipo/Hoja_de_Ruta.md](../00-equipo/Hoja_de_Ruta.md)
