# ENSOULVE Brasa — Backlog y Plan de Sprints

*Documento de planeación. Fecha: 25 de junio de 2026.* Hecho con `product-management:sprint-planning`.
**Base:** `PRD_ENSOULVE_Brasa.md` (P0/P1/P2), `Plan_de_Fases_y_Tiempos.md`, `Sitemap_y_Roles_Permisos.md`.

> ⚠️ **Este backlog es del vertical Restaurante (Lalo's)** — sigue siendo válido, pero por la decisión del 28-jun-2026 **ya NO es lo primero que se construye**: el vertical Comercio/Mostrador (piloto del papá de Abraham) va primero. Ningún sprint de este documento ha arrancado todavía. El backlog **en construcción activa ahora mismo** es [Backlog_Piloto_Comercio.md](Backlog_Piloto_Comercio.md) — Sprints 1–7 del MVP y la ola fast-follow (Crédito, Reportes, Proveedores/Compras) ya están **mergeados y en producción**; estado real siempre en [../_meta/ESTADO_DEL_PROYECTO.md](../_meta/ESTADO_DEL_PROYECTO.md).

**Supuestos de capacidad:** equipo chico (**1–2 desarrolladores**, ENSOULVE), **sprints de 2 semanas**, planeando al **70–80%** de capacidad (deja buffer para imprevistos y soporte). Ajustar si entra más gente.

---

## 1. Épicas (agrupación del backlog)

| Épica | Descripción | Fase |
|---|---|---|
| **E0 Fundación** | Multi-tenant + RLS, auth, roles/permisos, base de datos, shell PWA, base offline | 1 |
| **E1 Caja y turnos** | Login/PIN, apertura turno, retiros/depósitos, corte X/Z + PDF/WhatsApp | 1 |
| **E2 Mesas y cuenta** | Mapa de mesas, captura de orden, modificadores, dividir/juntar/transferir | 1 |
| **E3 Cobro** | Formas de pago, cambio, descuentos/cancelaciones con autorización | 1 |
| **E4 Comandero y KDS** | Comandero móvil web + monitor de cocina con tiempos/ruteo | 1 |
| **E5 Domicilio y Central de Pedidos** | Captura cliente/dirección/zona, repartidor, tablero, estados | 1 |
| **E6 Menú QR** | Menú con fotos, pedir en mesa a la cuenta | 1 |
| **E7 Offline/sync** | Cola de sincronización, folios offline, resolución de conflictos | 1 |
| **E8 Catálogos / back office** | Productos, modificadores, áreas, mesas, formas de pago, carga de menú | 1 |
| **E9 Reportes y tablero** | Tablero del día + reportes base + exportar | 1 |
| **E10 Seguridad base** | Bitácora, respaldos, cifrado, hardening | 1 |
| **E11 Paneles** | Panel del dueño (móvil) + panel del operador (alta de tenant) | 1 |
| **E12 Menú en línea + pagos** | Pedidos en línea (contra entrega v1), pasarela (después) | 2 |
| **E13 IA de voz** | ConversationRelay + LLM con herramientas + WhatsApp + escalamiento | 2–3 |
| **E14 Inventario/recetas** | Insumos, recetas, explosión, compras, CxP | 2 |
| **E15 Analítica/fidelización/reservas/encuestas** | Tablero avanzado + módulos de crecimiento | 2 |
| **E16 CFDI** | Facturapi, CFDI global, AutoFactura por QR | 3 |
| **E17 Reparto / integraciones externas** | Apps de reparto / channel managers | 3 |

---

## 2. Sprints de la Fase 1 (MVP) — ~5 sprints (10 semanas)

> **Meta global Fase 1:** *Lalo's opera 100% en ENSOULVE Brasa (mesa + domicilio + cobro + corte), en sus dispositivos, aguantando cortes de internet, sin Soft Restaurant.*

### Sprint 1 — Fundación
**Meta:** un usuario inicia sesión en su restaurante (tenant) y ve el cascarón de la app en cualquier dispositivo.
- E0: esquema multi-tenant + RLS, modelo de datos base, auth, roles/permisos, shell PWA, service worker base.
- E10: cifrado/secretos, bitácora base.
- **Riesgo:** elegir Supabase vs. Postgres propio (decisión técnica) — cerrar en S1.

### Sprint 2 — Caja, mesas y comanda
**Meta:** abrir turno, abrir mesa, capturar orden con modificadores y enviar comanda.
- E1: apertura de turno, retiros/depósitos.
- E2: mapa de mesas, captura de orden, modificadores, comentarios.
- E8: catálogos mínimos (productos/grupos/modificadores/áreas/mesas) + carga de menú.

### Sprint 3 — Cobro, corte y comandero/KDS
**Meta:** cobrar una cuenta, hacer corte X/Z, y que la comanda llegue a cocina.
- E3: cobro (efectivo/tarjeta/transferencia/combinado), cambio, descuentos/cancelaciones con PIN.
- E1: corte X/Z + PDF/WhatsApp.
- E4: comandero móvil + KDS (tiempos, marcar listo, ruteo).

### Sprint 4 — Domicilio, Central de Pedidos y menú QR
**Meta:** tomar un pedido a domicilio, asignar repartidor, ver estados; pedir desde el QR de la mesa.
- E5: captura de cliente/dirección/zona, repartidor, tablero, estados en vivo.
- E6: menú QR (pedir en mesa a la cuenta).
- E9: tablero del día + reportes base.

### Sprint 5 — Offline, paneles y endurecimiento
**Meta:** la venta sigue sin internet y sincroniza; el dueño ve su negocio desde el cel; listo para go-live.
- E7: cola de sincronización, folios offline, conflictos.
- E11: panel del dueño + panel del operador (alta de tenant).
- E10: respaldos diarios + restauración de prueba; hardening; checklist de seguridad del MVP.
- **Buffer/QA:** pruebas integrales (ver `Operacion_GTM_QA_Riesgos.md`).

> Tras S5 → **Fase 0 de Lalo's** (instalación/carga de menú/capacitación) y **go-live** (mes gratis).

---

## 3. Fases 2 y 3 (resumen de sprints)

**Fase 2 (~3–4 sprints):**
- E14 Inventario con recetas/explosión (1.5–2 sprints).
- E15 Analítica/fidelización/reservas/encuestas (1 sprint).
- E12 Menú en línea (contra entrega) (~0.5–1 sprint) + pasarela de pago (después).
- E13 IA de voz — **arranque** (1–2 sprints): ConversationRelay + herramientas (`identificarCliente`, `consultarMenu`, `crearPedido`) + WhatsApp + escalamiento simple.

**Fase 3 (~3 sprints):**
- E16 CFDI (Facturapi) + AutoFactura por QR (1.5–2 sprints).
- E13 IA de voz **completa** (sugerencia de extras, métricas, TaskRouter) (1–1.5 sprints).
- E17 Integraciones con apps de reparto (1–1.5 sprints).

---

## 4. Definición de Done (DoD)
- [ ] Código revisado y mergeado.
- [ ] Pruebas pasando (incl. casos críticos: cobro, corte, offline/sync, IA crea pedido).
- [ ] Funciona en iPhone/Android/PC (PWA).
- [ ] RLS verificado (no fuga entre tenants).
- [ ] Documentación/guía rápida actualizada (si aplica).
- [ ] Sign-off de producto (ENSOULVE) y prueba con datos reales de Lalo's cuando aplique.

---

## 5. Riesgos del plan (resumen)
| Riesgo | Impacto | Mitigación |
|---|---|---|
| Equipo chico (1–2 devs) | Fases se alargan | Planear al 70–80%; priorizar P0; cortar P1 si urge |
| Offline/sync es complejo | Bugs en cortes de internet | Atacarlo dedicado en S5; casos de prueba claros |
| Decisión Supabase vs propio | Retrabajo si se cambia tarde | Cerrar en S1 |
| Soporte consume tiempo de dev | Menos velocidad | Documentar onboarding; turnos de soporte |

*(Riesgos completos en `Operacion_GTM_QA_Riesgos.md`.)*

---

## Documentos relacionados
`PRD_ENSOULVE_Brasa.md`, `Plan_de_Fases_y_Tiempos.md`, `Sitemap_y_Roles_Permisos.md`, `Arquitectura_Tecnica.md`.
