# ENSOULVE Brasa — Operación, Go-to-Market, QA y Riesgos

*Documento de planeación. Fecha: 25 de junio de 2026.*
Cierra la planeación: cómo se **implementa con cada cliente**, cómo se **vende**, cómo se **prueba** y qué **riesgos** vigilar.

---

## 1. Onboarding / implementación por cliente (Fase 0)

Proceso repetible para dar de alta cualquier restaurante en ≤ 1 semana (objetivo del PRD):

1. **Alta del tenant** (panel del operador ENSOULVE): datos del negocio, branding, sucursal.
2. **Carga del menú:** captura de cero (base) o **importar de Soft Restaurant si se puede** — grupos, productos, precios, modificadores, fotos.
3. **Configuración:** áreas de venta/impresión, formas de pago, folios, impuestos, zonas de domicilio, mesas/mapa.
4. **Usuarios y roles:** alta del equipo con sus permisos.
5. **Periféricos:** instalar el **puente de impresión**, conectar impresoras de cocina/tickets, probar.
6. **Capacitación (1 sesión)** + guía rápida ilustrada.
7. **Go-live** acompañado (arranque del mes gratis) + soporte cercano la primera semana.

**Entregable de onboarding:** checklist firmado de que todo quedó configurado y el equipo capacitado.

---

## 2. Go-to-Market (cómo se vende)

**Posicionamiento:** *"Tu sistema de siempre, pero nuevo, en la nube, en tu celular, más bonito y con cosas que el viejo no tiene — y soporte aquí en Mazatlán."*

**Cliente fundador (Lalo's):** caso de éxito + motor de **referidos** (el dueño conoce a mucha gente). Trato preferente de "precio fundador".

**Embudo de venta:**
1. **Demo en vivo** con los mockups (`Pantallas_Clave_Mockups.html`) y, cuando exista, el sistema real → mostrar que **se ve igual de fácil** que SR pero más bonito.
2. **Gancho diferenciador:** menú digital con pedidos + **IA de voz que contesta el teléfono** (nadie en su círculo lo tiene).
3. **Comparativa de valor** vs. Soft Restaurant (`ENSOULVE_Plan_Todo_Incluido.md`): todo incluido, sin add-ons, sin pagar por estación.
4. **Oferta:** primer mes gratis + instalación → bajo riesgo para probar.
5. **Cierre:** anticipo 50% de instalación.

**Materiales de venta a producir:** one-pager de la oferta, demo guiada, guion de objeciones (ver abajo), testimonial de Lalo's cuando esté operando.

**Objeciones comunes y respuesta:**
| Objeción | Respuesta |
|---|---|
| "¿No tienen app como otros?" | Corre en el navegador y se ancla a la pantalla de inicio; funciona en **iPhone** (donde el de ellos no) sin descargar nada. |
| "Ya conozco Soft Restaurant" | Justo por eso: se opera igual, mismos nombres y flujos; solo cambió a mejor. |
| "¿Y si se cae el internet?" | Sigue vendiendo en **modo offline** y sincroniza al volver. |
| "¿Es caro?" | Una sola mensualidad con **todo incluido**; con SR pagas licencia + módulos + soporte + hardware por separado. |
| "¿Y mis facturas?" | Facturación CFDI integrada con AutoFactura por QR (Fase 3); solo pagas tus timbres. |

---

## 3. QA / Plan de pruebas

**Casos críticos (deben probarse sí o sí antes de cada go-live):**
- **Cobro:** efectivo/tarjeta/transferencia/combinado, cálculo de cambio, descuentos/cancelaciones con autorización.
- **Corte X/Z:** cuadre por forma de pago, faltante/sobrante, PDF/WhatsApp.
- **Offline/sync:** vender sin internet, reconectar y **no perder ni duplicar** ventas/folios.
- **Concurrencia:** dos meseros en la misma mesa no se pisan.
- **Multi-tenant:** un restaurante **no ve** datos de otro (prueba de fuga RLS).
- **KDS/comandero:** la comanda llega y enruta correcto; tiempos.
- **Domicilio:** zona/cargo correcto, estados en vivo, repartidor.
- **IA de voz (Fase 2+):** identifica cliente, crea pedido correcto, escala bien, nunca capta tarjetas.

**Tipos de prueba:** unitarias (lógica de cobro/cortes), integración (adaptadores PAC/voz/pagos), end-to-end (flujos completos), prueba en dispositivos reales (iPhone/Android/PC), y **prueba piloto con Lalo's** antes del go-live total.

**Recomendación:** para releases grandes, usar un **subagente de verificación** que revise diffs y casos críticos.

---

## 4. Registro de riesgos (consolidado)

| # | Riesgo | Prob. | Impacto | Mitigación |
|---|---|---|---|---|
| R1 | Equipo chico → fases se alargan | Media | Alto | Planear al 70–80%, priorizar P0, cortar P1 |
| R2 | Offline/sync con bugs en cortes de internet | Media | Alto | Sprint dedicado (S5), casos de prueba, folios locales seguros |
| R3 | Costo de soporte por cliente come el margen | Media | Medio | Documentar/automatizar onboarding; turnos de soporte |
| R4 | Aprobaciones de WhatsApp/telefonía tardan | Media | Medio | Iniciar trámites con anticipación (Fase 1) |
| R5 | CFDI/IA de voz son lo más complejo | Media | Medio | Aislados en Fases 3/2 con adaptadores y proveedores hechos |
| R6 | Dependencia de un solo cliente fundador | Media | Medio | Convertir a Lalo's en referidos rápido; buscar 2–3 más |
| R7 | Cumplimiento de datos (LFPDPPP) mal manejado | Baja | Alto | Aviso de privacidad, consentimiento IA, retención (ver Seguridad) |
| R8 | Hardware del cliente insuficiente (impresoras/red) | Media | Bajo | Revisar en onboarding; recomendar periféricos compatibles |
| R9 | Margen de pasarela/consumo no claro | Media | Medio | Cerrar modelo de pass-through vs. tope (Economía §7) |

---

## 5. Métricas de seguimiento (post go-live)
Según `PRD_ENSOULVE_Brasa.md` §9: adopción del equipo, % de llamadas atendidas, tiempo de cobro, ventas perdidas por internet (=0), uso del menú QR; y a mediano plazo permanencia, crecimiento de domicilio, referidos y margen. Afinar con `product-management:metrics-review`.

---

## 6. Estado de la planeación (qué quedó cubierto)
PRD maestro · Arquitectura técnica · Modelo de datos · Sitemap + roles/permisos · Arquitectura IA de voz · Plan de integraciones · Economía unitaria · Seguridad y cumplimiento · Backlog/sprints · Operación/GTM/QA/riesgos. **Planeación a detalle: completa.** Lo siguiente sería **construir la Fase 1 (MVP)** o producir **materiales de venta** (one-pager, demo guiada).

---

## Documentos relacionados
Todos los de `proyectos/ensoulve-brasa/` (ver `ESTADO_DEL_PROYECTO.md`).
