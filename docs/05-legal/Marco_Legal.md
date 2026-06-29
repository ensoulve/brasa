# ENSOULVE Brasa — Marco Legal (BORRADOR para revisión de abogado)

*Cierra la brecha crítica C4. Fecha: 25 de junio de 2026.*

> ⚠️ **AVISO IMPORTANTE:** Este documento **NO es asesoría legal** y **no fue redactado por un abogado**. Es un **borrador estructurado** que enumera los elementos que el marco legal debe cubrir, para que un **abogado con cédula en México** lo convierta en contratos válidos y a la medida. No usar tal cual con clientes sin revisión profesional. ENSOULVE ya tiene `aviso-privacidad` y `terminos` en su sitio — el abogado puede partir de ahí.

---

## 0. Por qué esto es crítico

ENSOULVE Brasa va a (1) **cobrar suscripciones** a negocios, (2) **manejar datos personales** de los clientes de esos negocios, y (3) **operar la caja** de la que depende su ingreso. Sin contrato, SLA y acuerdo de datos: no hay reglas si un cliente deja de pagar, si hay una caída, o si hay una brecha de datos. **Vender a muchos negocios sin esto es exposición legal y financiera real.**

Se necesitan **tres instrumentos**:
1. **Contrato de Suscripción de Servicio (SaaS).**
2. **Acuerdo de Nivel de Servicio (SLA)** — anexo del contrato.
3. **Acuerdo de Tratamiento de Datos** (LFPDPPP) — anexo del contrato.

---

## 1. Contrato de Suscripción de Servicio (elementos a cubrir)

**Partes:** ENSOULVE (prestador) y el restaurante (cliente).

**Objeto:** licencia de uso del software ENSOULVE Brasa en la nube (SaaS), no venta del software; ENSOULVE conserva la **propiedad intelectual**.

**Cláusulas clave a redactar:**
- **Servicios incluidos:** módulos del plan Todo Incluido (referir a `ENSOULVE_Plan_Todo_Incluido.md`).
- **Precios y pagos:** instalación ($2,500, anticipo 50%), suscripción ($1,090/mes), **mes gratis** (solo Lalo's como fundador), forma y fecha de pago, **consecuencias de falta de pago** (suspensión tras X días).
- **Permanencia mínima** (6 meses tras la prueba) y **renovación** automática mensual.
- **Consumo de terceros por cuenta del cliente:** timbres SAT (PAC), minutos de telefonía/IA de voz, WhatsApp, comisiones de pasarela. Dejar claro que **no** están en la mensualidad (o el tope si se incluye).
- **Obligaciones del cliente:** hardware/red adecuados, uso lícito, no compartir accesos, datos veraces.
- **Obligaciones de ENSOULVE:** prestar el servicio según el SLA, soporte, respaldos, confidencialidad.
- **Propiedad de los datos:** **los datos del negocio y de sus clientes son del restaurante**; ENSOULVE los procesa como **encargado**. A la terminación, ENSOULVE **entrega/exporta** los datos y luego los borra (plazo).
- **Propiedad intelectual:** el software, marca y código son de ENSOULVE; el cliente no puede copiarlo, revenderlo ni hacer ingeniería inversa.
- **Limitación de responsabilidad:** tope de responsabilidad (ej. monto pagado en los últimos N meses); exclusión de daños indirectos/lucro cesante. **Esto es vital** dado que el sistema toca dinero.
- **Garantías y descargos:** el servicio se presta "según SLA"; sin garantía de "cero caídas"; el **modo offline** como mitigación.
- **Confidencialidad** mutua.
- **Terminación:** por incumplimiento, falta de pago, o voluntad tras permanencia; **portabilidad/exportación** de datos al salir.
- **Fuerza mayor.**
- **Jurisdicción:** leyes mexicanas; tribunales competentes (ej. Mazatlán/Sinaloa).
- **Modificaciones** del servicio/precio con aviso previo.

---

## 2. Acuerdo de Nivel de Servicio (SLA) — anexo

Basado en `Confiabilidad_y_Soporte.md`. Compromisos a formalizar:
- **Uptime objetivo:** 99.5% (con **modo offline** como respaldo de venta).
- **RPO ≤ 5 min, RTO ≤ 1 h** (recuperación point-in-time).
- **Tiempos de respuesta de soporte por severidad** (crítica ≤ 30 min en horario; alta ≤ 2 h; media ≤ 1 día; baja ≤ 2–3 días).
- **Horario de soporte** y **canal de emergencia** (solo crítica).
- **Exclusiones:** fallas por internet/hardware/red del cliente, mal uso, fuerza mayor, mantenimientos avisados.
- **Remedios** si se incumple el SLA (ej. crédito/descuento proporcional) — definir con el abogado; mantenerlos sostenibles para un founder a medio tiempo.
- **Mantenimientos programados** con aviso previo.

---

## 3. Acuerdo de Tratamiento de Datos (LFPDPPP) — anexo

El restaurante es **responsable** de los datos de sus clientes; ENSOULVE es **encargado** del tratamiento.

**Elementos a cubrir:**
- **Datos tratados:** de los clientes del restaurante (nombre, teléfono, dirección, historial de pedidos) y del personal (usuarios).
- **Finalidad:** operar el sistema (pedidos, domicilio, CRM, IA de voz); **prohibido** usarlos para otra cosa.
- **Medidas de seguridad:** cifrado, control de accesos, bitácora, respaldos (referir a `Seguridad_y_Cumplimiento.md`).
- **Subencargados:** terceros que procesan datos (Supabase/hosting, Twilio para voz/WhatsApp, Facturapi, pasarela) — listarlos y sus garantías.
- **IA de voz:** **aviso de grabación/asistente** al inicio de la llamada; consentimiento; retención y borrado de grabaciones/transcripciones.
- **Derechos ARCO:** mecanismo para que los titulares ejerzan acceso/rectificación/cancelación/oposición a través del restaurante.
- **Notificación de brechas:** plazo y forma de avisar al restaurante si hay un incidente de seguridad.
- **Devolución/borrado** de datos al terminar el contrato.
- **Aviso de privacidad** del restaurante (cara a sus clientes) — ENSOULVE provee **plantilla**, pero el responsable es el restaurante.

---

## 4. Otros temas legales a validar con el abogado
- **Régimen fiscal de ENSOULVE** para facturar la suscripción (CFDI propio de ENSOULVE al cliente).
- **Términos del menú digital / pedidos en línea** (cara al consumidor final): condiciones de compra, PROFECO si aplica a pedidos en línea.
- **Propiedad del número telefónico** de la IA de voz y portabilidad.
- **Contrato laboral/colaboración** si entra un segundo desarrollador o soporte.
- **Marca registrada "ENSOULVE Brasa"** (IMPI) para proteger el nombre del producto.

---

## 5. Prioridad y siguiente paso
- **Antes de vender al 2.º cliente** (más allá de Lalo's, que es fundador/confianza): tener el **contrato + SLA + acuerdo de datos** revisados por abogado.
- Con Lalo's se puede arrancar con un **convenio simple** (incluso de confianza) mientras el abogado formaliza el marco, **pero el acuerdo de datos y el aviso de privacidad sí deben existir desde el día 1** porque se manejan datos de sus clientes.
- **Acción:** llevar este borrador a un abogado mexicano especializado en SaaS/datos; presupuestar el costo.

---

## Documentos relacionados
`Confiabilidad_y_Soporte.md` (alimenta el SLA), `Seguridad_y_Cumplimiento.md` (alimenta el acuerdo de datos), `ENSOULVE_Plan_Todo_Incluido.md` (precios/alcance), `Economia_Unitaria.md`. En la web de ENSOULVE: `aviso-privacidad`, `terminos`.
