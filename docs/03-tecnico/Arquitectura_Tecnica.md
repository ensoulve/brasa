# ENSOULVE Brasa — Arquitectura Técnica

**Sistema de restaurante en la nube, multi-tenant, multi-dispositivo, con modo offline.**
*Documento técnico de planeación. Fecha: 25 de junio de 2026.*
**Base:** `PRD_ENSOULVE_Brasa.md` (P0-10 offline, P0-13 multi-tenant, P0-14 seguridad).

---

## 1. Principios de arquitectura

1. **Nube + multi-dispositivo:** una sola app web (PWA) que corre en iPhone, iPad, Android y PC, sin instalar nada de tienda.
2. **Tiempo real:** mesas, comandas y KDS se actualizan al instante entre dispositivos (si dos meseros tocan una mesa, no se pisan).
3. **Offline-first donde duele:** la **venta no se detiene** ante un corte de internet; sincroniza al volver.
4. **Multi-tenant:** un solo sistema sirve a muchos restaurantes, cada uno **aislado y seguro**.
5. **Local donde importa:** impresión de cocina/tickets vía un **puente local** (la nube no imprime sola).
6. **Integrable y desacoplado:** PAC, voz (IA), WhatsApp, pagos y reparto entran por **adaptadores** intercambiables.
7. **Seguro por dentro:** es el sello de ENSOULVE — cifrado, permisos finos, bitácora, respaldos.
8. **Plataforma multi-giro (modular por vertical):** un mismo núcleo sirve a varios tipos de negocio. El `tenant` declara su **`tipo_negocio`/`familia`** y se prenden **módulos** (mesas, KDS, fiado, peso, citas…) y la pantalla principal correcta. **No se ramifica el código por giro**: el núcleo es agnóstico y los verticales son configuración + módulos enchufables. Construir extensible desde el día 1 evita rehacer al sumar Comercio (abarrotes/forrajes) y Servicios. Marco: [../02-producto/Plataforma_y_Verticales.md](../02-producto/Plataforma_y_Verticales.md).

> El diagrama y los componentes de abajo describen el **vertical Restaurante** (mesas, comandero, KDS, IA de voz). El **vertical Comercio** sustituye la pantalla principal por **cobro con escáner**, agrega **báscula** y **fiado**, y **omite** cocina/comandero — sobre el mismo núcleo, Realtime, offline y multi-tenant.

---

## 2. Diagrama lógico (alto nivel)

```
   ┌───────────────────────── Dispositivos del restaurante ─────────────────────────┐
   │  Caja (PC/tablet)   Comandero (cel/tablet)   KDS (pantalla)   Panel dueño (cel) │
   │                         PWA  (Next.js + React, offline)                          │
   └───────────────▲───────────────────────────────────────────────▲────────────────┘
                   │  tiempo real (WebSocket)        │ REST/Server Actions
   ┌───────────────┴──────────────── Nube ENSOULVE ──┴───────────────────────────────┐
   │  App Next.js (Cloudflare)  ·  API / lógica de negocio  ·  capa Realtime          │
   │  Base de datos Postgres (multi-tenant con RLS)  ·  Storage (fotos, PDFs)         │
   │  Adaptadores:  [PAC Facturapi] [Voz IA Twilio] [WhatsApp] [Pagos] [Reparto]      │
   └───────────────▲───────────────────────────────────────────────▲────────────────┘
                   │ ESC-POS                                         │ webhooks
        ┌──────────┴──────────┐                          ┌───────────┴───────────┐
        │ Puente de impresión │                          │ Telefonía / IA de voz │
        │ (local: cocina/tick)│                          │ (números, llamadas)   │
        └─────────────────────┘                          └───────────────────────┘
```

---

## 3. Stack recomendado

| Capa | Tecnología recomendada | Por qué |
|---|---|---|
| **Frontend / PWA** | **Next.js (App Router) + React**, Tailwind, service worker + IndexedDB | ENSOULVE ya domina Next.js; PWA cubre todos los dispositivos; IndexedDB da el offline |
| **Lenguaje** | **TypeScript** (para el producto) | Un sistema con dinero y multi-tenant necesita tipos; reduce bugs. *(La web de ENSOULVE es JS; aquí conviene TS.)* |
| **Backend / API** | Next.js Server Actions + Route Handlers; servicio Node aparte para realtime/impresión/voz | Menos piezas; el servicio aparte aísla lo que necesita conexión persistente |
| **Base de datos** | **PostgreSQL** | Relacional, transaccional (clave para cuentas/cobros), maduro |
| **Realtime + Auth + Storage** | **Supabase** (Postgres administrado + Realtime + Auth + Storage + RLS) **o** Postgres propio + Ably/Pusher | Supabase da multi-tenant con **Row-Level Security**, realtime y auth de una; acelera el MVP |
| **Offline/sync** | Service Worker + IndexedDB + **cola de sincronización** con resolución de conflictos | Cumple P0-10; la caja sigue vendiendo sin internet |
| **Impresión** | **Puente de impresión local** (mini-PC/Raspberry Pi o app de escritorio) hablando ESC-POS | La nube no imprime directo a térmicas; el puente recibe el trabajo y lo manda a la impresora |
| **Hosting** | **Cloudflare (Workers/Pages)** (app, vía adaptador **OpenNext**) + **Supabase** (datos) | Plan gratis **apto para uso comercial** y más generoso que Vercel (Hobby es no-comercial); ancho de banda ilimitado. Next.js corre con `@opennextjs/cloudflare` (runtime Node: SSR/ISR/middleware). Vigilar límite de CPU por request (Workers de paga ~$5 USD/mes si se supera). Ver [Decision_Tecnica_Base_de_Datos.md](Decision_Tecnica_Base_de_Datos.md). |
| **Observabilidad** | Logs + Sentry (errores) + métricas | Soporte confiable, detectar caídas |

> **Nota (✅ DECIDIDO 28-jun-2026): Supabase Pro + PITR.** Da auth + realtime + RLS + storage listos y su **PITR** cumple el respaldo continuo (RPO ≈ 2 min). Es Postgres estándar, así que no nos amarra. Comparativa, costos y riesgos en [Decision_Tecnica_Base_de_Datos.md](Decision_Tecnica_Base_de_Datos.md).

---

## 4. Multi-tenant (varios restaurantes en un sistema)

- **Modelo:** una sola base de datos; **cada fila lleva `tenant_id`** (el restaurante). Aislamiento por **Row-Level Security (RLS)**: un usuario solo ve datos de su restaurante.
- **Por qué así (y no una base por cliente):** más simple de operar, respaldar y actualizar; dar de alta un cliente nuevo es crear un `tenant`, no una infraestructura.
- **Sucursales:** un `tenant` puede tener varias `sucursales` (multi-sucursal ligero); reportes consolidados quedan para P2.
- **Alta de cliente nuevo (operador ENSOULVE):** crea tenant → carga menú/usuarios → conecta impresoras/puente → listo en ≤ 1 semana (objetivo del PRD).

---

## 5. Tiempo real y concurrencia

- **Canales realtime por restaurante:** mesas, comandas, KDS, tablero de pedidos y tablero de la IA.
- **Concurrencia de cuentas:** bloqueo optimista + versión por cuenta para que **dos meseros no pisen** la misma mesa; el último cambio válido gana y avisa.
- **KDS:** suscrito a nuevas comandas y cambios de estado (en preparación → listo).

---

## 6. Offline / PWA (cumple P0-10)

- **Qué funciona offline:** abrir/seguir cuentas, capturar orden, **cobrar**, imprimir por el puente local, corte X. La operación de venta **no se detiene**.
- **Cómo:** datos clave (menú, mesas, cuenta abierta) cacheados en **IndexedDB**; cada acción se encola.
- **Al volver internet:** la **cola de sincronización** envía los cambios en orden; **resolución de conflictos** por marca de tiempo y reglas (p. ej., folios locales se reconcilian con el servidor).
- **Folios offline:** numeración local segura que no choca al sincronizar (prefijo de estación + contador).
- **Límite honesto:** lo que sí necesita internet (timbrar CFDI, IA de voz, menú en línea para clientes nuevos) se reanuda al reconectar; la operación interna no.

---

## 7. Impresión (cocina y tickets)

> 🖨️ **Arquitectura completa y decidida en [Arquitectura_de_Impresion.md](Arquitectura_de_Impresion.md)** (agente local propio + fallback por navegador). Resumen abajo.

- **Agente de impresión local (decidido):** un programa de escritorio propio (Node) que corre en la PC del mostrador, escucha en **loopback `127.0.0.1`** (para esquivar el Local Network Access de Chrome) y traduce los trabajos de la nube a **ESC-POS** — por **USB** (spooler RAW de Windows) o **red** (TCP:9100), con **cajón de dinero** e impresión **silenciosa**. Fallback por navegador (`window.print`) para quien no instale el agente.
- **Ruteo por área:** cada comanda se imprime en su **área de impresión** (cocina, barra, parrilla) — igual que SR; el payload lleva `area` desde el día 1.
- **Respaldo:** si el KDS es la pantalla principal, la impresora es respaldo; ambos conviven.
- **Offline:** el agente es local → imprime **sin internet** (por eso se descartó PrintNode, que rutea por la nube).

---

## 8. Integraciones (adaptadores intercambiables)

| Integración | Proveedor base | Uso | Fase |
|---|---|---|---|
| **PAC (CFDI)** | Facturapi | Timbrado, CFDI global, AutoFactura | 3 |
| **IA de voz / telefonía** | Twilio (ConversationRelay) | Contestar llamadas y tomar pedidos | 2–3 |
| **WhatsApp** | Twilio / WhatsApp Business | Ticket, confirmaciones, estados de pedido | 1–2 |
| **Pagos en línea** | Stripe / Mercado Pago / Clip (MX) | Pago del menú en línea, links de pago | 2 |
| **Reparto** | Channel managers / apps | Recibir pedidos de apps externas | 3 |

Cada una vive detrás de una **interfaz propia** (p. ej. `Facturacion`, `AgenteVoz`, `Mensajeria`, `Pagos`) para poder **cambiar de proveedor sin reescribir** el sistema.

---

## 9. Seguridad (resumen; detalle en el doc de seguridad)

- **Aislamiento multi-tenant** por RLS.
- **Auth** con sesión segura; **PIN/biometría (WebAuthn)** para autorizaciones (descuentos, cancelaciones, cortes).
- **Permisos finos por rol** (matriz en el doc de roles).
- **Cifrado** en tránsito (TLS) y en reposo; secretos fuera del código (variables de entorno).
- **Bitácora** (quién hizo qué) y **respaldos diarios automáticos**.
- **Cumplimiento LFPDPPP** para datos de clientes (CRM) y consentimiento para llamadas de la IA.
- **Pagos:** no almacenar datos de tarjeta; delegar a la pasarela (alcance PCI mínimo).

---

## 10. Ambientes y despliegue

- **Ambientes:** desarrollo → staging (pruebas con datos de prueba) → producción.
- **Despliegue continuo** desde Git; migraciones de base versionadas.
- **Respaldos:** diarios automáticos + retención; prueba de restauración periódica.
- **Monitoreo:** alertas de errores y caídas; tablero de salud del sistema para soporte.

---

## 11. Decisiones abiertas (técnicas)

- ~~**[Cerrar antes de Fase 1]** Supabase vs. Postgres propio + Ably~~ → ✅ **DECIDIDA (28-jun-2026): Supabase Pro + PITR.** Cumple RPO ≤ 5 min con su respaldo del WAL (~2 min) y es Postgres estándar (sin lock-in). Detalle y costos: [Decision_Tecnica_Base_de_Datos.md](Decision_Tecnica_Base_de_Datos.md).
- ~~**[Cerrar antes de Fase 1]** Forma del puente de impresión (Raspberry Pi vs. app de escritorio Windows)~~ → ✅ **DECIDIDA (3-jul-2026): agente de escritorio propio (Node) en la PC del mostrador, en loopback `127.0.0.1`.** Detalle y plan: [Arquitectura_de_Impresion.md](Arquitectura_de_Impresion.md).
- **[Fase 2]** Pasarela de pago para México (Mercado Pago vs. Clip vs. Stripe) según comisiones y soporte local.
- **[Fase 2–3]** Estrategia fina de resolución de conflictos offline para casos raros (misma cuenta editada en dos cajas sin internet).

---

## Documentos relacionados
- `Modelo_de_Datos.md` — entidades y relaciones (acompaña a este doc).
- `PRD_ENSOULVE_Brasa.md` — requisitos y MVP.
- `Plan_de_Fases_y_Tiempos.md` — cuándo se construye cada cosa.
- (Próximos) `IA_de_Voz_Arquitectura.md`, `Seguridad_y_Cumplimiento.md`, `Plan_de_Integraciones.md`.
