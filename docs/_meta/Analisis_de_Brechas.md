# ENSOULVE Brasa — Análisis de Brechas de la Planeación (Auditoría de Preparación)

*Revisión crítica de los 20 documentos del proyecto. Fecha: 25 de junio de 2026.*
**Propósito:** antes de construir un sistema que va a **correr la caja de restaurantes reales**, asegurarnos de que no falte nada que duela en producción. Esta auditoría es honesta a propósito: lista lo sólido **y** lo que falta.

> Verdad incómoda pero útil: ningún plan está "perfecto". Lo que sí podemos garantizar es que **no haya huecos críticos sin identificar**. Abajo están todos los que encontré, ordenados por severidad.

> **✅ ACTUALIZACIÓN (25 jun 2026): TODAS las brechas cerradas. Planeación completa.**
> **Críticas (C1–C5):** C1 → `00-equipo/Equipo_y_Cronograma_Real.md` + `Hoja_de_Ruta.md` · C2+C3 → `03-tecnico/Confiabilidad_y_Soporte.md` · C4 → `05-legal/` (contrato, SLA, aviso de privacidad, acuerdo de datos — base LFPDPPP 2025) · C5 → `01-negocio/Brief_Competitivo.md`.
> **Importantes (I1–I10):** I1+I2 → `03-tecnico/Hardware_Perifericos_e_Impresion.md` · I3 → `02-producto/Criterios_de_Aceptacion.md` · I4+I5 → `02-producto/Catalogo_Reportes_y_Notificaciones.md` · I6 → `02-producto/Sistema_de_Diseno.md` · I7 → `06-entrega/Migracion_desde_SR.md` · I8 → `01-negocio/Lista_de_Precios.md` · I9 → `03-tecnico/Telemetria_y_DevOps.md` · I10 → `03-tecnico/IA_Voz_Diseno_Conversacional.md`.
> **Menores (M1–M7):** M1+M3+M4 → `06-entrega/Operacion_Detalles.md` · M2 → `02-producto/Sistema_de_Diseno.md` · M5 → `03-tecnico/Telemetria_y_DevOps.md` · M6 → `_meta/Glosario.md` · M7 → `03-tecnico/Hardware_Perifericos_e_Impresion.md`.
> **Lo único que queda no es planeación, es decisión/mundo real:** definir equipo ya está (founder + IA), cerrar stack (Supabase vs propio) y los datos reales (precio final, menú de Lalo's, números). → siguiente etapa.

---

## 1. Lo que ya está sólido (no preocuparse)

Cobertura buena y suficiente para arrancar:
- **Producto y alcance:** PRD maestro con MVP definido, especificación funcional módulo por módulo, sitemap (~50 pantallas) y roles/permisos.
- **Técnico:** arquitectura (multi-tenant, tiempo real, offline/PWA, puente de impresión), modelo de datos completo, arquitectura de la IA de voz.
- **Comercial/operativo:** plan comercial, comparativa de PACs, plan de fases, backlog/sprints, economía unitaria (con supuestos), integraciones, seguridad base, GTM/QA/riesgos, mockups (6 pantallas).

Eso es una base **muy por encima del promedio**. Lo que sigue son los huecos.

---

## 2. Brechas CRÍTICAS (resolver antes de comprometer fechas o vender en serio)

### C1. Quién construye y con qué recursos (capacidad real)
- **Falta:** el backlog asume "1–2 desarrolladores" pero **no está definido** quién, su disponibilidad real, ni el presupuesto. **Todo el cronograma de 6–7 meses es estimado hasta saber esto.**
- **Por qué importa:** es el **riesgo #1**. Un sistema de este tamaño con un solo dev a tiempo parcial puede tardar el doble. Las fechas no son reales hasta staffear.
- **Acción:** definir equipo (¿tú solo?, ¿contratas?, ¿socios?), horas/semana reales y presupuesto. **Solo tú puedes responder esto** — y cambia todo lo demás.

### C2. Disponibilidad, respaldo continuo y recuperación ante desastres (uptime, RTO/RPO)
- **Falta:** objetivos de **uptime** (ej. 99.9%), **RTO** (cuánto se tarda en volver tras una caída) y **RPO** (cuántos datos se pueden perder). Hoy decimos "respaldos diarios" — pero un respaldo diario significa que **se pueden perder hasta 24 h de ventas**. Para un POS eso es **inaceptable**.
- **Por qué importa:** este sistema **cobra dinero**. Si se cae en sábado en la noche, el restaurante no factura y pierde confianza. Una pérdida de datos de ventas es catastrófica.
- **Acción:** definir **respaldo continuo / point-in-time recovery** (no solo diario), redundancia, plan de DR con RTO/RPO objetivo, y monitoreo con alertas. El **modo offline** ayuda pero no sustituye un buen RPO en la nube.

### C3. Modelo de soporte y SLA al cliente
- **Falta:** **horario de soporte** (¿noches?, ¿domingos?), **canales**, **tiempo de respuesta** comprometido, **escalamiento** y quién contesta cuando el sistema se cae en hora pico. Hoy solo dice "soporte local incluido".
- **Por qué importa:** "seguro por dentro" y "local" se caen si nadie contesta cuando truena la caja. Es parte central de la promesa de venta.
- **Acción:** definir un **SLA de soporte** (ej. crítico = respuesta en X min, 7 días), turnos, y un canal de emergencia (WhatsApp/teléfono directo).

### C4. Legal: contrato de suscripción, SLA contractual y acuerdo de tratamiento de datos
- **Falta:** **contrato de suscripción** ENSOULVE↔restaurante (alcance, permanencia, pagos, terminación, límites de responsabilidad), **SLA por escrito**, y **acuerdo de encargado de datos** (LFPDPPP, ya que ENSOULVE procesa datos de clientes del restaurante).
- **Por qué importa:** vender a "todos los lugares de Mazatlán" **sin contrato** es exposición legal y financiera. Si hay una brecha de datos o un cliente deja de pagar, no hay marco.
- **Acción:** redactar (con abogado) contrato + SLA + aviso/acuerdo de datos. ENSOULVE ya tiene `aviso-privacidad` y `terminos` en la web — adaptarlos al producto.

### C5. Análisis competitivo de POS modernos (no solo Soft Restaurant)
- **Falta:** estudiamos a fondo a **Soft Restaurant** (el líder tradicional), pero **no a los POS de nube modernos** que ya operan en México: **Parrot, Loyverse, Toteat, BWok, Wansoft, Sr. Pago/Clip POS**, etc. Si vamos a competir en todo Mazatlán, no solo reemplazamos a SR: **competimos con estos**.
- **Por qué importa:** algunos ya son nube, multi-dispositivo y baratos. Necesitamos saber **en qué les ganamos** (IA de voz, local, a la medida) y **dónde nos ganan**, para posicionar y no quedar atrás.
- **Acción:** correr un **brief competitivo** (skill `product-management:competitive-brief`) de 4–6 competidores modernos en México.

---

## 3. Brechas IMPORTANTES (resolver antes/durante la construcción)

### I1. Guía de hardware y periféricos
- **Falta:** lista concreta de **impresoras térmicas ESC-POS compatibles** (modelos), cajón de dinero, lector, **specs mínimas** de tablet/PC, requisitos de red/WiFi.
- **Por qué importa:** la impresión de cocina/tickets es **operacionalmente crítica**; "corre en lo que ya tienes" necesita una lista real de qué sí funciona.

### I2. Formato de ticket y comanda (ESC-POS) + catálogo de impresión
- **Falta:** plantillas de ticket, comanda de producción y factura; ruteo por área; logos/branding en el ticket.

### I3. Criterios de aceptación detallados de los flujos críticos
- **Falta:** Given/When/Then **a detalle** para **cobro, corte X/Z, offline/sync, dividir cuenta** (hoy están resumidos).
- **Por qué importa:** sin criterios precisos, el QA de lo que maneja dinero queda a interpretación.

### I4. Catálogo de reportes (los 50+)
- **Falta:** lista concreta de reportes con columnas, filtros y para qué sirve cada uno (hoy es "más de 50" genérico).

### I5. Catálogo de notificaciones y plantillas de WhatsApp
- **Falta:** qué evento dispara qué mensaje; plantillas aprobables por Meta (corte, estados de pedido, alertas, ticket).

### I6. Sistema de diseño del producto (UI kit)
- **Falta:** componentes, tipografía, **tamaños táctiles**, y **estados vacío/cargando/error** para construir ~50 pantallas con consistencia (los mockups cubren 6).

### I7. Plan de migración desde Soft Restaurant (a detalle)
- **Falta:** cómo exportar de SR, **mapeo de campos**, qué se puede importar y qué no, validación. Hoy es "si se puede".

### I8. Lista de precios para clientes más allá de Lalo's
- **Falta:** el precio fundador es **solo para Lalo's**. ¿Cuánto cobramos al restaurante #2, #3…? Precio estándar, descuentos por referido, planes.

### I9. Telemetría / analítica de producto
- **Falta:** cómo medimos uso real, adopción, errores en producción (hay **Amplitude** disponible vía plugin). Sin esto, no sabemos si el producto se usa bien.

### I10. Diseño conversacional de la IA de voz (a detalle)
- **Falta:** guiones, manejo de **menú ambiguo**, ruido, acentos, qué dice cuando no entiende, confirmaciones, límites. Tenemos la **arquitectura**, no el **diálogo**.

---

## 4. Brechas MENORES (refinamientos; no bloquean)

- **M1. Impuestos:** config de **IVA en alimentos** (México), consumo en lugar vs. para llevar.
- **M2. Accesibilidad:** contraste y tamaño táctil para personal de cualquier edad; formato de moneda/fecha MX.
- **M3. Runbooks de operación:** qué hacer cuando falla X (impresora, pasarela, voz, nube).
- **M4. Materiales de capacitación:** guía rápida ilustrada (mencionada, no producida).
- **M5. Estrategia de pruebas automatizadas / CI** y versionado de API.
- **M6. Glosario unificado** de términos.
- **M7. Plan de telefonía/números** (alta, portabilidad del número del restaurante).

---

## 5. Veredicto honesto

- **¿Está "perfecto"?** No — y ningún plan lo está antes de construir. **¿Está completo a nivel estratégico/funcional?** Sí. **¿Listo para construir sin riesgo?** Aún no: faltan las brechas **críticas** (sobre todo C1 equipo, C2 uptime/DR, C3 soporte, C4 legal).
- **La buena noticia:** ninguna brecha es un callejón sin salida; todas son "producir un documento o tomar una decisión". No hay nada roto en la base.
- **La regla para que salga perfecto:** **no escribir una sola línea de código de producción hasta cerrar C1–C4.** Construir sobre fechas y soporte indefinidos es lo que hunde proyectos críticos.

---

## 6. Plan de cierre de brechas (orden recomendado)

| Prioridad | Brecha | Cómo se cierra |
|---|---|---|
| 1 | **C1 Equipo/recursos** | Decisión tuya (equipo, horas, presupuesto) → reestimar backlog |
| 2 | **C2 Uptime/DR + C3 Soporte** | Doc de Confiabilidad y Soporte (SLA, RTO/RPO, DR, turnos) |
| 3 | **C4 Legal** | Contrato + SLA + acuerdo de datos (con abogado; adaptar términos de la web) |
| 4 | **C5 Competidores modernos** | Brief competitivo (skill `competitive-brief`) |
| 5 | **I1–I3** | Guía de hardware, formatos de impresión, criterios de aceptación detallados |
| 6 | **I4–I10** | Reportes, notificaciones, UI kit, migración, precios, telemetría, diálogo IA |
| 7 | **M1–M7** | Refinamientos durante construcción |

---

## 7. La única pregunta que desbloquea todo

**¿Quién construye ENSOULVE Brasa, con cuántas horas a la semana y con qué presupuesto?** Hasta no responderla, las fechas son estimaciones. Todo lo demás puedo cerrarlo yo en documentos; esto solo lo defines tú.

---

## Documentos relacionados
Todos los de `proyectos/ensoulve-brasa/` (ver `ESTADO_DEL_PROYECTO.md`). Esta auditoría debe revisarse cada vez que se cierre una brecha.
