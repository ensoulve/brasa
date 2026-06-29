# ENSOULVE Brasa — Seguridad y Cumplimiento

**"Seguro por dentro" no es un eslogan: es un requisito de producto.** ENSOULVE es estudio de ciberseguridad; el sistema debe ser ejemplar.
*Documento de planeación. Fecha: 25 de junio de 2026.*

---

## 1. Seguridad de la aplicación

| Área | Medida | Fase |
|---|---|---|
| **Aislamiento multi-tenant** | Row-Level Security (RLS): cada restaurante solo ve sus datos | P0 |
| **Autenticación** | Sesiones seguras; contraseñas con hash fuerte (bcrypt/argon2) | P0 |
| **Autorizaciones sensibles** | **PIN/biometría (WebAuthn)** para cobrar (mesero), descuentos, cancelaciones, corte Z — equivalente a la "huella" de SR | P0 |
| **Permisos finos por rol** | Matriz rol×permiso configurable (ver `Sitemap_y_Roles_Permisos.md`) | P0 |
| **Cifrado** | TLS en tránsito; cifrado en reposo de la base y respaldos | P0 |
| **Secretos** | Fuera del código (variables de entorno / gestor de secretos); CSD y llaves cifrados | P0 |
| **Bitácora (audit log)** | Quién hizo qué (cobros, cancelaciones, cambios de menú, accesos) | P0 |
| **Respaldos** | Diarios automáticos + retención + prueba de restauración | P0 |
| **Hardening** | Rate limiting, validación de entrada, protección CSRF/XSS, headers seguros | P0 |
| **Validación de webhooks** | Firmar/verificar webhooks (Facturapi, Twilio, pasarela) | P1 |

---

## 2. Privacidad de datos — LFPDPPP (México)

El sistema maneja **datos personales** de clientes finales (nombre, teléfono, dirección, historial). Aplica la **Ley Federal de Protección de Datos Personales en Posesión de los Particulares**.

- **Aviso de privacidad** del restaurante (cara al cliente) en menú en línea y captura de datos; ENSOULVE provee plantilla.
- **Consentimiento** para tratamiento de datos y, en la **IA de voz**, **aviso de grabación/asistente** al inicio de la llamada.
- **Derechos ARCO** (acceso, rectificación, cancelación, oposición): mecanismo para atenderlos.
- **Minimización y retención:** guardar lo necesario; políticas de borrado de transcripciones/grabaciones.
- **Encargado del tratamiento:** ENSOULVE como proveedor; definir responsabilidades restaurante (responsable) vs. ENSOULVE (encargado).

---

## 3. Pagos (PCI DSS)

- **v1 (domicilio contra entrega):** la IA y el sistema **no capturan tarjetas** → se **evita el alcance PCI**.
- **Fase 2 (pago en línea):** **delegar a la pasarela** (Mercado Pago/Clip/Stripe); **no almacenar** datos de tarjeta; usar tokens/links de pago → **alcance PCI mínimo (SAQ-A)**.
- Regla dura: **el LLM de la IA de voz nunca procesa ni registra números de tarjeta.**

---

## 4. Seguridad de las integraciones

- **Twilio (voz/WhatsApp):** verificación de firma de webhooks, credenciales con API Keys (no Auth Token en producción), rotación de llaves. *(Skills `twilio-security-hardening`, `twilio-security-api-auth`.)*
- **Facturapi:** CSD del cliente cifrados; llaves de API protegidas.
- **Pasarela de pago:** tokenización; sin PAN en nuestra base.
- **Puente de impresión local:** comunicación autenticada con la nube; no exponer la red del restaurante.

---

## 5. Continuidad y resiliencia

- **Modo offline (PWA):** la venta sigue ante cortes de internet; sincroniza al volver (ver `Arquitectura_Tecnica.md` §6).
- **Respaldos diarios** y plan de **restauración probado**.
- **Fallbacks:** IA de voz cae → transferir a humano/DTMF; pasarela cae → contra entrega; nube cae → operación local con sincronización posterior.
- **Monitoreo y alertas** de caídas y errores (soporte proactivo).

---

## 6. Gobierno y operación (ENSOULVE)

- **Accesos del personal de ENSOULVE** al sistema de clientes: mínimo necesario, con bitácora.
- **Onboarding seguro** de cada cliente (alta de tenant, carga de credenciales) documentado.
- **Plan de respuesta a incidentes** (qué hacer ante una brecha o caída) — definir en Fase 1.
- **Revisión de seguridad** periódica (ventaja: ENSOULVE es ciberseguridad — puede ofrecerlo como diferenciador).

---

## 7. Checklist mínimo antes del go-live de Lalo's (MVP)
- [ ] RLS multi-tenant probado (un cliente no ve datos de otro).
- [ ] Autorizaciones por PIN/biometría en cobro, cancelación y corte Z.
- [ ] Bitácora activa y consultable.
- [ ] Respaldos diarios + una restauración de prueba exitosa.
- [ ] Cifrado TLS + en reposo; secretos fuera del código.
- [ ] Aviso de privacidad del restaurante publicado.
- [ ] Plan de respuesta a incidentes básico.
- [ ] Sin captura de tarjetas en v1 (contra entrega) → sin alcance PCI.

---

## Documentos relacionados
`Arquitectura_Tecnica.md`, `Sitemap_y_Roles_Permisos.md`, `IA_de_Voz_Arquitectura.md`, `Plan_de_Integraciones.md`, `Modelo_de_Datos.md`.
