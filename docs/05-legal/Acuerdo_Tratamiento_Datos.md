# Anexo C — Acuerdo de Tratamiento de Datos Personales (Encargado) — BORRADOR

> Anexo del [Contrato de Suscripción](Contrato_Suscripcion.md). Regula la relación **Responsable–Encargado** conforme a la **LFPDPPP vigente (2025)**. **Borrador del equipo**; usable, revisable por abogado a futuro.

---

**EL CLIENTE** (el restaurante) actúa como **RESPONSABLE** de los datos personales de sus clientes finales. **EL PRESTADOR** (ENSOULVE) actúa como **ENCARGADO**, tratando dichos datos **únicamente por cuenta y bajo instrucciones** de EL CLIENTE.

## 1. Objeto
Establecer las condiciones bajo las cuales EL PRESTADOR trata los datos personales que EL CLIENTE recaba de sus clientes finales a través del Sistema ENSOULVE Brasa.

## 2. Datos y finalidad
- **Datos tratados:** identificación y contacto (nombre, teléfono, correo), domicilio de entrega, historial de pedidos y, en su caso, **grabación/transcripción** de llamadas atendidas por el asistente de voz.
- **Finalidad:** **operar el servicio** (tomar pedidos, domicilio, CRM, facturación, soporte) por cuenta de EL CLIENTE. EL PRESTADOR **no usará** los datos para fines propios ni distintos.

## 3. Obligaciones del ENCARGADO (EL PRESTADOR)
a) Tratar los datos **solo conforme a las instrucciones** de EL CLIENTE.
b) **No transferir** ni usar los datos para finalidades propias.
c) Implementar **medidas de seguridad** administrativas, técnicas y físicas (cifrado, control de accesos por rol, bitácora, RLS multi-tenant) — ver [../03-tecnico/Seguridad_y_Cumplimiento.md](../03-tecnico/Seguridad_y_Cumplimiento.md).
d) Guardar **confidencialidad** y obligar a que toda persona involucrada en el tratamiento la mantenga (conforme al deber reforzado de la ley vigente).
e) **Suprimir o devolver** los datos al terminar la relación, salvo obligación legal de conservación.
f) **Notificar** a EL CLIENTE, sin demora, cualquier **vulneración de seguridad** que afecte los datos, para que EL CLIENTE cumpla sus deberes ante los titulares y la autoridad.
g) Apoyar a EL CLIENTE en la atención de **solicitudes ARCO** y de **revocación** de los titulares.

## 4. Subencargados
EL PRESTADOR podrá apoyarse en **subencargados** (proveedores de infraestructura/servicios) que cumplan medidas equivalentes de seguridad y confidencialidad. A la fecha:
| Subencargado | Servicio | Datos que toca |
|---|---|---|
| **[Proveedor de hosting/base — ej. Supabase/Postgres administrado]** | Almacenamiento en la nube y respaldos | Todos los del Sistema |
| **Twilio** | Telefonía/voz (IA) y WhatsApp | Teléfono, contenido de la llamada/mensaje |
| **Facturapi** | Timbrado CFDI | Datos fiscales de quien factura |
| **[Pasarela de pago]** | Cobro en línea (Fase 2) | Tokens de pago (sin datos de tarjeta en nuestra base) |

EL CLIENTE **autoriza** estos subencargados al firmar; EL PRESTADOR informará cambios relevantes.

## 5. Responsabilidades del RESPONSABLE (EL CLIENTE)
a) Publicar su **aviso de privacidad** (plantilla en [Aviso_Privacidad_Cliente.md](Aviso_Privacidad_Cliente.md)) y recabar el consentimiento que corresponda.
b) Atender las **solicitudes ARCO** de sus clientes (con apoyo del Encargado).
c) Dar instrucciones lícitas sobre el tratamiento.

## 6. Asistente de voz (IA)
- Las llamadas atendidas por la IA pueden **grabarse/transcribirse**; debe sonar el **aviso al inicio** de la llamada.
- Retención y borrado de grabaciones/transcripciones según política configurada; minimizar datos.

## 7. Vigencia
Este acuerdo dura lo mismo que el Contrato de Suscripción. Sus obligaciones de confidencialidad y de supresión **sobreviven** a su terminación.

---

## Documentos relacionados
[Contrato_Suscripcion.md](Contrato_Suscripcion.md) · [Aviso_Privacidad_Cliente.md](Aviso_Privacidad_Cliente.md) · [../03-tecnico/Seguridad_y_Cumplimiento.md](../03-tecnico/Seguridad_y_Cumplimiento.md) · [Marco_Legal.md](Marco_Legal.md)

## Fuentes
- [LFPDPPP vigente (2025)](http://www.diputados.gob.mx/LeyesBiblio/pdf/LFPDPPP.pdf) · [Análisis EY](https://www.ey.com/es_mx/technical/tax/boletines-fiscales/nueva-ley-federal-proteccion-datos-personal-posesion-particulares)
