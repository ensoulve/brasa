# Anexo B — Acuerdo de Nivel de Servicio (SLA) — BORRADOR

> Anexo del [Contrato de Suscripción](Contrato_Suscripcion.md). Formaliza los compromisos técnicos de [../03-tecnico/Confiabilidad_y_Soporte.md](../03-tecnico/Confiabilidad_y_Soporte.md). **Borrador del equipo**, realista para un prestador a medio tiempo + IA.

---

## 1. Disponibilidad del servicio
- **Disponibilidad objetivo:** **99.5%** mensual del Sistema en la nube.
- **Mecanismo de continuidad:** el **modo offline** permite a EL CLIENTE **seguir vendiendo y cobrando** aunque haya falla de internet o de la nube; los datos se sincronizan al restablecerse la conexión. Por ello, una indisponibilidad de la nube **no detiene la operación de venta** de EL CLIENTE.

## 2. Respaldo y recuperación
- **Respaldo continuo** (point-in-time) de la información de EL CLIENTE.
- **RPO (pérdida máxima de datos):** **≤ 5 minutos**.
- **RTO (tiempo máximo de recuperación):** **≤ 1 hora**.
- Respaldos **cifrados**; restauración probada periódicamente.

## 3. Soporte — niveles y tiempos de respuesta
| Severidad | Descripción | Respuesta objetivo |
|---|---|---|
| **Crítica** | EL CLIENTE no puede vender y el modo offline no resuelve | **≤ 30 min** en horario de soporte; canal de emergencia |
| **Alta** | Operando con falla relevante (impresión, sincronización, IA) | **≤ 2 horas** en horario |
| **Media** | Falla menor que no detiene la operación | **≤ 1 día hábil** |
| **Baja** | Duda o solicitud de mejora | **≤ 2–3 días hábiles** |

- **Horario de soporte:** **[definir, alineado a las horas de operación del restaurante]**.
- **Canales:** WhatsApp/teléfono **[número]** para crítica; WhatsApp/correo para el resto.
- **Soporte local en Mazatlán** incluido en la suscripción (no por bolsa de horas).

## 4. Exclusiones del SLA
No cuentan como incumplimiento: fallas de **internet, hardware o red de EL CLIENTE**; **mal uso**; **fuerza mayor**; y **mantenimientos programados** avisados con anticipación.

## 5. Mantenimientos programados
EL PRESTADOR avisará con **[24] horas** de anticipación los mantenimientos que puedan afectar el servicio, procurando horarios de bajo impacto.

## 6. Remedios por incumplimiento del SLA
Si EL PRESTADOR incumple de forma reiterada los objetivos de este SLA en un mes, EL CLIENTE tendrá derecho a un **crédito/descuento proporcional** en la siguiente mensualidad, conforme a lo que acuerden las partes. *(Mantener remedios sostenibles para el prestador; afinar montos.)*

---

## Documentos relacionados
[Contrato_Suscripcion.md](Contrato_Suscripcion.md) · [../03-tecnico/Confiabilidad_y_Soporte.md](../03-tecnico/Confiabilidad_y_Soporte.md) · [Marco_Legal.md](Marco_Legal.md)
