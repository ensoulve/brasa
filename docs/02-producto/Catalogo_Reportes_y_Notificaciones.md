# ENSOULVE Brasa — Catálogo de Reportes y de Notificaciones

*Cierra las brechas I4 (reportes) e I5 (notificaciones/WhatsApp). Fecha: 25 de junio de 2026.*

---

# PARTE A — Catálogo de Reportes

Replicamos las familias de Soft Restaurant (que ofrece "más de 50 reportes") y añadimos el **tablero en vivo**. Marcamos prioridad: **P0** = base del MVP, **P1** = Fase 2.

## A1. Ventas (P0)
- Ventas del día / por rango de fechas.
- Ventas **por área** (comedor, terraza, barra, para llevar).
- Ventas **por tipo de servicio** (mesa, rápido, domicilio).
- Ventas **por horario** (identifica horas pico).
- **Producto más vendido** / ranking de productos.
- **Ticket promedio**.
- Ventas **por mesero**.
- Ventas **por forma de pago**.
- Cancelaciones y descuentos (con quién autorizó).
- Cortesías y propinas.

## A2. Caja (P0)
- Corte X y Z (por turno/cajero).
- Retiros y depósitos de efectivo.
- Faltantes/sobrantes.
- Propinas por mesero.

## A3. Domicilio / Central de Pedidos (P0)
- Pedidos por turno / día.
- Pedidos por **zona** (demanda por colonia).
- Ticket promedio de domicilio.
- Tiempo de entrega / estados.
- Desempeño por repartidor.

## A4. Tablero en vivo (P0) — *lo que SR cobra como Analytics*
- Ventas del día en tiempo real, top productos, horas pico, ticket promedio — **desde el celular del dueño**.

## A5. Inventario y costos (P1)
- Existencias / kardex.
- Inventario físico.
- **Explosión de insumos** (consumo de materia prima por ventas).
- Costo por platillo / margen.
- Mermas y desperdicios.
- Cuentas por pagar a proveedores.

## A6. IA de voz (P1/P2)
- Llamadas atendidas, pedidos creados sin humano (%), llamadas perdidas, escalamientos, conversión.

## A7. Fiscal / contable (P2)
- CFDI emitidos, CFDI global, notas de crédito.
- Reportes para contabilidad (departamentos de venta, formas de pago).

**Funciones transversales:** filtros por fecha/área/usuario, **exportar a Excel/PDF**, comparativos (semana vs. semana), acceso desde celular.

---

# PARTE B — Catálogo de Notificaciones (WhatsApp / correo)

Qué evento dispara qué mensaje. Canal principal **WhatsApp**; correo como respaldo. Las plantillas fuera de la ventana de 24h deben **aprobarse en Meta** (ver skill `twilio-content-template-builder`).

## B1. Al cliente final (cara al cliente)
| Evento | Mensaje | Cuándo |
|---|---|---|
| Pedido recibido | "¡Gracias por tu pedido! [resumen] Total $[x]. Llega en ~[min]." | Al crear el pedido |
| En cocina | "Tu pedido ya se está preparando 👨‍🍳" | Cambio de estado |
| En camino | "Tu pedido va en camino con [repartidor] 🛵" | Al asignar/salir |
| Entregado | "¡Entregado! Buen provecho 😋 ¿Nos calificas?" | Al entregar |
| Ticket digital | "Aquí está tu ticket de Lalo's Birria: [resumen]" | Al cobrar (opcional) |
| AutoFactura | "¿Necesitas factura? Hazla aquí: [link/QR]" | En el ticket (Fase 3) |

## B2. Al dueño / gerente (interno)
| Evento | Mensaje | Cuándo |
|---|---|---|
| Corte de caja | "Corte Z del turno: ventas $[x], efectivo $[y]. PDF adjunto." | Al cerrar turno |
| Alerta antifraude | "⚠️ [N] cancelaciones/descuentos altos en el turno." | Al detectar patrón |
| Top de ventas | "Hoy: $[x] en ventas, top: [producto]." | Cierre del día (opcional) |
| Reabasto | "⚠️ Insumo [x] por debajo del mínimo." | Stock bajo (Fase 2) |

## B3. Operativas (al equipo)
| Evento | Mensaje |
|---|---|
| Mesa olvidada | Alerta en pantalla al mesero/gerente (no WhatsApp). |
| Pedido sin asignar | Aviso en el tablero de Central de Pedidos. |

**Reglas:** el cliente puede **negarse** a promociones (finalidades voluntarias, ver aviso de privacidad); las notificaciones **operativas** del pedido son parte del servicio.

---

## Documentos relacionados
[Sitemap_y_Roles_Permisos.md](Sitemap_y_Roles_Permisos.md) · [../03-tecnico/Plan_de_Integraciones.md](../03-tecnico/Plan_de_Integraciones.md) · [../03-tecnico/IA_Voz_Diseno_Conversacional.md](../03-tecnico/IA_Voz_Diseno_Conversacional.md) · [../05-legal/Aviso_Privacidad_Cliente.md](../05-legal/Aviso_Privacidad_Cliente.md)
