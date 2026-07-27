# ENSOULVE Brasa — Confiabilidad y Soporte

*Cierra las brechas críticas C2 (uptime/DR) y C3 (soporte/SLA). Fecha: 25 de junio de 2026.*
**Premisa:** este sistema **corre la caja** de un restaurante. Una caída o pérdida de datos no es un bug: es **dinero y confianza perdidos**. Aquí se definen los objetivos y el plan para que eso no pase — realistas para un founder a medio tiempo + IA.

---

## PARTE A — CONFIABILIDAD

## 1. Objetivos de servicio (los números que importan)

| Métrica | Qué significa | Objetivo v1 | Objetivo maduro |
|---|---|---|---|
| **Uptime** | % del tiempo que el sistema responde | **99.5%** (~3.6 h caída/mes) | 99.9% (~43 min/mes) |
| **RTO** (Recovery Time Objective) | Cuánto tarda en **volver** tras una caída | **≤ 1 hora** | ≤ 15 min |
| **RPO** (Recovery Point Objective) | Cuántos datos se pueden **perder** | **≤ 5 minutos** | ~0 (continuo) |

> **El cambio crítico vs. el plan anterior:** pasamos de "respaldos diarios" (RPO de 24 h = inaceptable) a **respaldo continuo / point-in-time** (RPO de minutos). En un POS, perder un día de ventas no es opción.
>
> **Etapa piloto (tienda del papá, Supabase Free):** el RPO ≤ 5 min se cumple con **PITR**, que se activa en la **etapa comercial**. Durante el piloto el respaldo es un **`pg_dump` horario a Cloudflare R2** (offsite), con **RPO ~1 h** — honesto y suficiente para una tienda de confianza, sin costo. Detalle en [Decision_Tecnica_Base_de_Datos.md](Decision_Tecnica_Base_de_Datos.md) §4.1.

---

## 2. Cómo se logra cada objetivo

### Respaldo y recuperación (RPO/RTO)
- **Point-in-Time Recovery (PITR):** la base (Postgres/Supabase administrado) con **WAL/replicación continua** → se puede restaurar a "hace 5 minutos".
- **Respaldos automáticos** diarios + retención (7–30 días) **además** del PITR.
- **Prueba de restauración** periódica (al menos 1 vez antes del go-live y luego trimestral) — un respaldo que nunca se restauró no es un respaldo.
- **Exportación periódica** de datos del tenant (por si hay que migrar o el proveedor falla).

### Disponibilidad (uptime)
- **Proveedor administrado** (Supabase + Cloudflare) con su propia redundancia → no dependemos de un solo servidor casero.
- **Modo offline (PWA):** si se cae **el internet del restaurante o la nube**, la caja **sigue vendiendo localmente** y sincroniza al volver. Esta es la red de seguridad #1 para no perder ventas. *(Detalle en `Arquitectura_Tecnica.md` §6.)*
- **Salud monitoreada:** ping/health-check del sistema; si algo se cae, **alerta inmediata** a Abraham (WhatsApp/correo) — enterarse **antes** que el cliente.

### Degradación elegante (fallbacks)
| Si falla… | El sistema… |
|---|---|
| Internet del restaurante | Sigue en **offline**, sincroniza después |
| La nube/base | Offline local aguanta; se restaura por PITR (RTO ≤ 1 h) |
| Pasarela de pago | Cae a **contra entrega / efectivo** |
| IA de voz | **Transfiere a humano** / toma recado |
| Impresora | **KDS** en pantalla como respaldo |
| PAC (CFDI) | La venta no se detiene; se timbra después |

> **Regla de oro:** **vender nunca se detiene.** Todo lo demás puede esperar; cobrar no.

---

## 3. Monitoreo y alertas
- **Health-checks** del app y la base cada minuto.
- **Alertas** a Abraham por caída, errores en aumento, fallo de respaldo, o fallo de sincronización.
- **Errores capturados** (Sentry o similar) con contexto para arreglar rápido.
- **Tablero de estado** simple para soporte.

---

## 4. Seguridad de la continuidad (liga con `Seguridad_y_Cumplimiento.md`)
- Respaldos **cifrados**.
- Acceso a producción **mínimo y con bitácora**.
- **Plan de respuesta a incidentes** (sección B abajo cubre el lado operativo).

---

## PARTE B — SOPORTE Y SLA

## 5. Realidad del soporte (founder a medio tiempo)

No podemos prometer "24/7 con respuesta en 5 minutos" siendo una persona a medio tiempo — **prometer lo que no se cumple es peor que no prometerlo.** Definimos un SLA **honesto y escalonado**, con la **red de seguridad del modo offline** que reduce la urgencia real (porque aunque haya un problema, el restaurante puede seguir vendiendo).

## 6. Niveles de severidad y tiempos de respuesta

| Severidad | Ejemplo | Respuesta objetivo | Cómo |
|---|---|---|---|
| **Crítica** (no puede vender) | Sistema caído sin que offline ayude; no puede cobrar | **≤ 30 min** en horario de operación; canal de emergencia | WhatsApp/teléfono directo |
| **Alta** (operando con falla) | Impresora no imprime, sync atorada, IA caída | **≤ 2 h** en horario | WhatsApp |
| **Media** (molesto, no para) | Un reporte mal, una pantalla con bug menor | **≤ 1 día hábil** | WhatsApp/correo |
| **Baja** (mejora/duda) | "¿cómo hago X?", sugerencia | **≤ 2–3 días** | correo |

## 7. Horario y canales
- **Horario de soporte recomendado v1:** lo más alineado posible a las horas de operación del restaurante (ej. comidas/cenas), no literal 24/7.
- **Canal de emergencia (crítica):** WhatsApp/teléfono directo a Abraham — pero **solo para crítica**, para proteger el tiempo de desarrollo.
- **Canal normal:** WhatsApp/correo para alta/media/baja.
- **Autoservicio:** guía rápida ilustrada + FAQ → reduce tickets (brecha M4 a producir).

## 8. Cómo el soporte no se come el desarrollo
Este es el riesgo #1 del founder solo (ver `Equipo_y_Cronograma_Real.md`):
- **Modo offline** baja la urgencia real (la venta no para aunque haya un bug).
- **Onboarding bien hecho** (capacitación + guía) reduce dudas.
- **Bloques de desarrollo protegidos**; soporte no-crítico se atiende en ventanas, no al instante.
- **Automatizar lo repetible** (alta de cliente, FAQ, mensajes).
- A futuro: si crecen los clientes, **el soporte es lo primero que se delega/contrata** (no el desarrollo).

## 9. Plan de respuesta a incidentes (cuando algo truena)
1. **Detectar:** alerta automática → Abraham se entera primero.
2. **Contener:** ¿el cliente puede seguir vendiendo (offline)? Si sí, baja la urgencia.
3. **Comunicar:** avisar al cliente afectado (honesto: "estamos en ello, sigue cobrando en offline").
4. **Resolver:** arreglar; si es pérdida de datos, **restaurar por PITR** (RTO ≤ 1 h).
5. **Postmortem:** anotar qué pasó y cómo evitarlo (mejora continua).

## 10. Compromisos que SÍ podemos cumplir (para el contrato/SLA)
- Uptime objetivo **99.5%** (con offline como respaldo de venta).
- **RPO ≤ 5 min, RTO ≤ 1 h** (PITR).
- Respuesta a **crítica ≤ 30 min** en horario; offline siempre disponible.
- Respaldos cifrados + restauración probada.
- Soporte **local en Mazatlán**.

*(Estos compromisos alimentan el SLA del `Marco_Legal.md`.)*

---

## Documentos relacionados
`Arquitectura_Tecnica.md` (offline, infra), `Seguridad_y_Cumplimiento.md`, `Equipo_y_Cronograma_Real.md`, `Marco_Legal.md` (el SLA contractual sale de aquí).
