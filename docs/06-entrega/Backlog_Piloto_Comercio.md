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

## Sprint 2 — Catálogo (E1)  → *PRD 5.1, 5.2*
**Meta:** la tienda tiene **sus productos reales** listos para vender.

- [ ] **Conseguir el archivo** de productos que el papá ya exportó de Eleventa (**bloquea este sprint**) y **detectar su formato** (probable CSV/Excel).
- [ ] **Producto (extensión Comercio):** `codigo_barras`, `unidad_venta`, `precio`, `costo` (ver Modelo §12).
- [ ] **Importador del catálogo real** (1000+ productos): mapear columnas del archivo, **marcar inactivos** los que no usa. *(DoD: importar el archivo del papá y ver sus productos con precio.)*
- [ ] **Alta rápida al escanear** un código desconocido: crear producto sin salir del cobro.
- [ ] **Búsqueda** por nombre/código y edición de precio (incl. ajuste en lote).
- [ ] Dado un `codigo_barras` repetido, Cuando se da de alta, Entonces el sistema **avisa** y no duplica.

## Sprint 3 — Cobro de mostrador (E2)  → *PRD 5.3, 5.4*
**Meta:** vender escaneando, cobrar y cerrar la venta. **Meta ≤ 8 s.**

- [ ] **Carrito por escaneo:** escanear agrega línea, suma total al instante; cantidad, borrar línea, cancelar venta.
- [ ] **Formas de pago:** efectivo (con **cálculo de cambio**), tarjeta, transferencia; registro de recibido/cambio.
- [ ] **IVA incluido** (confirmado): precios con IVA; el ticket lo refleja así. Dejar **configurable por tenant** para otros giros.
- [ ] **Folio de venta** (con prefijo de estación, compatible con offline — ver E3).
- [ ] Dado un carrito, Cuando se cobra en efectivo con monto recibido, Entonces se muestra el **cambio correcto** y se cierra la venta.

## Sprint 4 — Offline + sincronización (E3)  → *PRD 5.8*
**Meta:** la caja vende sin internet y sincroniza sola al volver.

- [ ] **PWA + IndexedDB:** catálogo y venta en curso cacheados; **service worker**.
- [ ] **Cola de sincronización** con **folios locales** que no chocan al subir.
- [ ] **Indicador visible de "modo offline".**
- [ ] **Resolución de conflictos** básica por marca de tiempo.
- [ ] Dado que no hay internet, Cuando el cajero cobra 3 ventas, Entonces al reconectar **suben las 3 sin duplicar ni perder**.

## Sprint 5 — Turnos, corte e inventario (E4 + E5)  → *PRD 5.6, 5.7*
**Meta:** cuadrar caja al cierre y controlar existencias.

- [ ] **Apertura/cierre de turno** por cajero.
- [ ] **Corte de caja:** total de ventas, desglose por forma de pago, diferencia.
- [ ] **Inventario:** cada venta **descuenta existencias**; ajuste manual (entrada/merma).
- [ ] **Alerta de stock bajo.**
- [ ] Dado un turno con ventas, Cuando se cierra, Entonces el **corte cuadra** con lo cobrado por forma de pago.

## Sprint 6 — Panel del dueño + impresión (E6)  → *PRD 5.5, 5.11, 5.12*
**Meta:** el papá ve desde el celular y el ticket sale impreso.

- [ ] **Puente de impresión local** (ESC-POS) — imprime ticket al cobrar. Impresora **por cable** ya existente *(confirmar USB o red con foto de la etiqueta)*. *(Decidir Raspberry Pi vs. app de escritorio — ver Arquitectura §11.)*
- [ ] **Ticket por WhatsApp** (opcional en la venta).
- [ ] **Panel del dueño (PWA en celular):** ventas del día y corte en tiempo casi real.
- [ ] Verificar todo en **claro y oscuro** y en pantalla de celular.

## Sprint 7 — Respaldo offsite + observabilidad (E7)  → *Confiabilidad*
**Meta:** cumplir "no se pierde la info" y enterarnos si algo falla.

- [ ] **`pg_dump` horario a Cloudflare R2** (offsite) + **ping diario anti-pausa** del Free.
- [ ] **Prueba de restauración** (restaurar el dump en un proyecto limpio). *(DoD: restauración exitosa documentada.)*
- [ ] **Monitoreo/health-check** + alerta a Jesús (WhatsApp/correo) si se cae.
- [ ] **Telemetría** mínima: tiempo de cobro, ventas offline sincronizadas (ver [../03-tecnico/Telemetria_y_DevOps.md](../03-tecnico/Telemetria_y_DevOps.md)).

---

## Hito: piloto en vivo
Con S1–S7 la tienda **opera de verdad**. Aquí se hace el **levantamiento** ([Levantamiento_Tienda_Piloto.md](Levantamiento_Tienda_Piloto.md)), carga de catálogo real, capacitación y arranque acompañado (Etapas 5–6 de la [Hoja de Ruta](../00-equipo/Hoja_de_Ruta.md)).

## Siguiente ola — Fast-follow (P1, tras estabilizar el v1)
- **Venta por peso/granel** (báscula) — alta prioridad para forrajes.
- **Fiado / libreta** con saldos y **recordatorio por WhatsApp**.
- **Reportes** (más vendidos, ganancias) y **proveedores/compras**.

*(CFDI **fuera** para esta tienda — el dueño prefiere el portal del SAT. Recargas/pago de servicios y multi-sucursal = P2, más adelante.)*

---

## Documentos relacionados
[../02-producto/PRD_Vertical_Comercio.md](../02-producto/PRD_Vertical_Comercio.md) · [Backlog_y_Sprints.md](Backlog_y_Sprints.md) · [../03-tecnico/Arquitectura_Tecnica.md](../03-tecnico/Arquitectura_Tecnica.md) · [../03-tecnico/Modelo_de_Datos.md](../03-tecnico/Modelo_de_Datos.md) · [Levantamiento_Tienda_Piloto.md](Levantamiento_Tienda_Piloto.md) · [../00-equipo/Hoja_de_Ruta.md](../00-equipo/Hoja_de_Ruta.md)
