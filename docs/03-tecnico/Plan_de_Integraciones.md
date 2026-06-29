# ENSOULVE Brasa — Plan de Integraciones

*Documento de planeación. Fecha: 25 de junio de 2026.*
**Principio:** cada integración vive detrás de un **adaptador** intercambiable (`Facturacion`, `AgenteVoz`, `Mensajeria`, `Pagos`, `Reparto`, `Impresion`) para cambiar de proveedor sin reescribir el sistema (ver `Arquitectura_Tecnica.md` §8).

---

## 1. Resumen de integraciones

| Integración | Proveedor base | Alternativas | Quién paga el consumo | Fase |
|---|---|---|---|---|
| **Facturación CFDI** | Facturapi | Facturama, Finkok | Cliente (timbres SAT) | 3 |
| **IA de voz / telefonía** | Twilio (ConversationRelay) | — | Cliente (minutos/voz) | 2–3 |
| **WhatsApp** | Twilio / WhatsApp Business | — | Cliente (conversaciones) | 1–2 |
| **Pagos en línea** | Mercado Pago / Clip / Stripe | — | Cliente (comisión %) | 2 |
| **Apps de reparto** | Channel manager | directo por app | Según app | 3 |
| **Impresión ESC-POS** | Puente local | — | Hardware del cliente | 1 |

---

## 2. Facturación CFDI — Facturapi (detalle en `Comparativa_PACs_Facturacion.md`)
- **Por qué:** API multi-RFC (clave para multi-tenant), la mejor documentada, postpago sin folios caducos.
- **Qué hacemos:** adaptador `Facturacion` con `emitirCFDI`, `cfdiGlobal`, `complementoPago`, `cancelar`, `autofactura`.
- **AutoFactura por QR** en el ticket. El cliente carga sus **CSD**; paga sus timbres.
- **Plan B:** Finkok si un cliente factura mucho volumen (timbre más barato).

## 3. IA de voz / telefonía — Twilio (detalle en `IA_de_Voz_Arquitectura.md`)
- **Voz:** ConversationRelay (STT/TTS) + WebSocket + LLM con herramientas del sistema.
- **Número:** local 669 o desvío del número del restaurante.
- **Adaptador `AgenteVoz`** para poder cambiar de proveedor de voz a futuro.

## 4. WhatsApp — Twilio / WhatsApp Business
- **Usos:** ticket digital, confirmación de pedido, **estados** (recibido → cocina → en camino → entregado), alertas de corte al dueño, top de ventas.
- **Plantillas** aprobadas por Meta para mensajes fuera de la ventana de 24 h (`twilio-content-template-builder`).
- **Adaptador `Mensajeria`** (WhatsApp + correo como respaldo).

## 5. Pagos en línea — pasarela MX
- **Cuándo:** menú en línea Fase 2 (v1 es contra entrega).
- **Candidatas:** **Mercado Pago**, **Clip**, **Stripe** — elegir por comisión, soporte local y experiencia (link de pago, tarjeta, transferencia/SPEI).
- **Seguridad:** no almacenar datos de tarjeta; **delegar a la pasarela** (alcance PCI mínimo). Links de pago por WhatsApp.
- **Adaptador `Pagos`** con `cobrarEnLinea`, `linkDePago`, `reembolso`.

## 6. Apps de reparto / channel managers
- **Cuándo:** Fase 3.
- **Qué:** recibir pedidos de apps externas en la Central de Pedidos (no recapturar), o publicar el menú.
- **Vía:** channel manager (agregador) o integración directa por app, según lo que use la zona de Mazatlán.

## 7. Impresión ESC-POS — puente local
- **Puente** en un equipo del restaurante traduce trabajos de la nube a térmicas (cocina/tickets), con **ruteo por área**.
- **Adaptador `Impresion`**; respaldo del KDS.

---

## 8. Orden de implementación
1. **Fase 1:** Impresión (puente) + WhatsApp básico (ticket/estados).
2. **Fase 2:** IA de voz (arranque) + Pagos en línea (menú).
3. **Fase 3:** CFDI (Facturapi) + IA de voz completa + apps de reparto.

## 9. Riesgos de integración
- **Aprobación de WhatsApp/Meta** y de números de telefonía toma tiempo → iniciar trámites con anticipación.
- **Comisiones de pasarela** afectan el margen del cliente → comparar antes de Fase 2.
- **CSD/credenciales fiscales** del cliente: manejarlas de forma segura (cifradas).

---

## Documentos relacionados
`Comparativa_PACs_Facturacion.md`, `IA_de_Voz_Arquitectura.md`, `Arquitectura_Tecnica.md`, `Seguridad_y_Cumplimiento.md`.
