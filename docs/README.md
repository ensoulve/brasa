# ENSOULVE Brasa — Documentación del Proyecto

> **ENSOULVE Brasa** es una **plataforma de punto de venta en la nube para cualquier negocio**: al suscribirse, el dueño **elige su tipo de negocio (giro)** y el sistema se configura solo. Un núcleo común + **3 verticales** (🍽️ Restaurante · 🛒 Comercio/Mostrador · 💈 Servicios/Citas) que cubren 30+ giros. Se vende por suscripción y **se siente como Soft Restaurant** (lo que casi todos ya usan) pero es **nuevo, más bonito, más barato que Parrot y con soporte local en Mazatlán.**
> **Primer vertical que se construye (decisión 28-jun-2026): Comercio/Mostrador**, para el **negocio del papá de Jesús** (abarrotes/forrajes, hoy en Eleventa) — entra como **cliente real + piloto de bajo riesgo** para pulir el producto en operación real. El **vertical Restaurante**, para **Lalo's Birria**, pasa a **segundo**: sigue siendo la **meta comercial** y la **mina de oro de referidos**, solo que después del piloto.
>
> 📐 **Importante para no confundirse:** casi toda esta documentación describe el **vertical de Restaurante** (se redactó primero), que **sigue siendo válido pero ya NO es lo primero que se construye**. Lo primero es **Comercio** (menos detallado aún; es el siguiente bloque de planeación). El marco de la plataforma y el orden de construcción están en **[02-producto/Plataforma_y_Verticales.md](02-producto/Plataforma_y_Verticales.md)** §8 — léelo primero si vienes nuevo.

*Tagline: "Bonito por fuera, seguro por dentro."*

---

## 🧭 Cómo usar esta documentación

Esta carpeta es la **fuente única de verdad** del proyecto. Está hecha para que **cualquier integrante del equipo** —hoy o en el futuro— entienda todo sin tener que preguntar. Si eres nuevo (otro Cowork, otro Claude Code, un desarrollador, o tú mismo retomando), **lee en este orden:**

1. **[_meta/ESTADO_DEL_PROYECTO.md](_meta/ESTADO_DEL_PROYECTO.md)** — dónde vamos hoy, decisiones cerradas, qué sigue. **Empieza aquí siempre.**
2. **[00-equipo/Hoja_de_Ruta.md](00-equipo/Hoja_de_Ruta.md)** — el **orden de operaciones** (qué va primero y después). Si dudas "¿esto va ahora?", míralo aquí.
3. **[00-equipo/Modelo_de_Trabajo.md](00-equipo/Modelo_de_Trabajo.md)** — quiénes somos y cómo trabajamos (los 3 integrantes).
3. **[01-negocio/Estrategia_Ganar_Lalos.md](01-negocio/Estrategia_Ganar_Lalos.md)** — el objetivo #1 y cómo lo logramos.
4. **[02-producto/Plataforma_y_Verticales.md](02-producto/Plataforma_y_Verticales.md)** — **el marco de la plataforma:** un producto, varios giros. Léelo para no confundir "restaurante" (un vertical) con la plataforma completa.
5. **[02-producto/PRD_ENSOULVE_Brasa.md](02-producto/PRD_ENSOULVE_Brasa.md)** — qué es el producto y su MVP.
6. De ahí, lo técnico (`03-tecnico/`) y de entrega (`06-entrega/`) según tu rol.

---

## 👥 El equipo (3 integrantes)

| Integrante | Rol | |
|---|---|---|
| **Claude Cowork** | 🧠 Cerebro / arquitecto: planea, investiga, documenta, diseña | "el genio que planea" |
| **Claude Code** | 💻 Desarrollador: construye, investiga y piensa también | "el que ejecuta el código" |
| **Jesús (humano)** | 📋 Project Manager + **conexión con el mundo real** | "el que da seguimiento y trae la realidad" |

Detalle completo en **[00-equipo/Modelo_de_Trabajo.md](00-equipo/Modelo_de_Trabajo.md)**.

---

## 📁 Índice por carpeta

### `00-equipo/` — Equipo y forma de trabajo
- [Hoja_de_Ruta.md](00-equipo/Hoja_de_Ruta.md) — **orden de operaciones** (qué va primero y después).
- [Modelo_de_Trabajo.md](00-equipo/Modelo_de_Trabajo.md) — los 3 integrantes, roles, colaboración y handoffs.
- [Guia_de_Prompts_para_Code.md](00-equipo/Guia_de_Prompts_para_Code.md) — **cómo Cowork le entrega trabajo a Claude Code**: formato de handoff + etiqueta **modelo · nivel** por tarea.
- [Equipo_y_Cronograma_Real.md](00-equipo/Equipo_y_Cronograma_Real.md) — recursos reales y cómo afecta el cronograma.

### `01-negocio/` — Estrategia y negocio
- [Estrategia_Ganar_Lalos.md](01-negocio/Estrategia_Ganar_Lalos.md) — **el plan para ganar a Lalo's Birria** y disparar referidos.
- [ENSOULVE_Plan_Todo_Incluido.md](01-negocio/ENSOULVE_Plan_Todo_Incluido.md) — modelo comercial, qué incluye.
- [Lista_de_Precios.md](01-negocio/Lista_de_Precios.md) — precios (Lalo's fundador + estándar debajo de Parrot).
- [Economia_Unitaria.md](01-negocio/Economia_Unitaria.md) — ingreso vs. costo por cliente, margen, punto de equilibrio.
- [Brief_Competitivo.md](01-negocio/Brief_Competitivo.md) — vs. Parrot, Loyverse, Soft Restaurant; posicionamiento.

### `02-producto/` — Producto
- [Plataforma_y_Verticales.md](02-producto/Plataforma_y_Verticales.md) — **marco de la plataforma:** un producto, varios giros (Restaurante · Comercio · Servicios). **Léelo primero.**
- [PRD_Vertical_Comercio.md](02-producto/PRD_Vertical_Comercio.md) — 🛒 **alcance del MVP del primer vertical que se construye** (piloto en la tienda del papá): v1 (cobro escáner + catálogo) y fast-follow (peso, fiado, recargas).
- [PRD_ENSOULVE_Brasa.md](02-producto/PRD_ENSOULVE_Brasa.md) — visión, objetivos, requisitos P0/P1/P2, **MVP** (describe el vertical Restaurante).
- [ENSOULVE_Especificacion_Funcional.md](02-producto/ENSOULVE_Especificacion_Funcional.md) — sistema módulo por módulo (vocabulario SR + mejoras).
- [Sitemap_y_Roles_Permisos.md](02-producto/Sitemap_y_Roles_Permisos.md) — todas las pantallas + matriz rol×permiso.
- [Sistema_de_Diseno.md](02-producto/Sistema_de_Diseno.md) — UI kit (colores, tipografía, componentes, estados, accesibilidad).
- [Anti_Look_IA.md](02-producto/Anti_Look_IA.md) — **principio de marca:** cómo NO vernos genéricos/"hechos con IA" (clichés prohibidos).
- [Critica_de_Diseno.md](02-producto/Critica_de_Diseno.md) — crítica de diseño profesional de las pantallas.
- [Norte_Visual_Cobro.html](02-producto/Norte_Visual_Cobro.html) — **norte visual** del diseño (cobro con oficio, interactivo).
- [Criterios_de_Aceptacion.md](02-producto/Criterios_de_Aceptacion.md) — Dado/Cuando/Entonces de los flujos que tocan dinero.
- [Catalogo_Reportes_y_Notificaciones.md](02-producto/Catalogo_Reportes_y_Notificaciones.md) — los 50+ reportes y las plantillas de WhatsApp.
- [Pantallas_Clave_Mockups.html](02-producto/Pantallas_Clave_Mockups.html) — mockups visuales (abrir en navegador).

### `03-tecnico/` — Arquitectura e ingeniería
- [Setup_y_Despliegue.md](03-tecnico/Setup_y_Despliegue.md) — **runbook de la app construida** (Sprint 1): estructura, env, base de datos (migrar/probar/seed), deploy a Cloudflare, decisiones y seguridad. **En vivo.**
- [Arquitectura_Tecnica.md](03-tecnico/Arquitectura_Tecnica.md) — stack, multi-tenant, tiempo real, offline (PWA), impresión.
- [Decision_Tecnica_Base_de_Datos.md](03-tecnico/Decision_Tecnica_Base_de_Datos.md) — **decisión: Supabase Pro + PITR** (vs. Postgres propio): comparativa, costos, riesgos.
- [Modelo_de_Datos.md](03-tecnico/Modelo_de_Datos.md) — entidades y relaciones.
- [IA_de_Voz_Arquitectura.md](03-tecnico/IA_de_Voz_Arquitectura.md) — agente de voz (Twilio + LLM + herramientas).
- [IA_Voz_Diseno_Conversacional.md](03-tecnico/IA_Voz_Diseno_Conversacional.md) — cómo habla la IA: guiones, manejo de errores, confirmaciones.
- [Plan_de_Integraciones.md](03-tecnico/Plan_de_Integraciones.md) — PAC, voz, WhatsApp, pagos, reparto, impresión.
- [Hardware_Perifericos_e_Impresion.md](03-tecnico/Hardware_Perifericos_e_Impresion.md) — equipos, impresoras ESC-POS, formatos de ticket/comanda, telefonía.
- [Arquitectura_de_Impresion.md](03-tecnico/Arquitectura_de_Impresion.md) — **decisión + plan del sistema de impresión:** agente local propio (ESC-POS, USB/red, cajón, silencioso) + fallback por navegador; loopback vs. Local Network Access de Chrome; build-vs-buy; pasos de construcción.
- [Confiabilidad_y_Soporte.md](03-tecnico/Confiabilidad_y_Soporte.md) — uptime, RTO/RPO, desastres, SLA de soporte.
- [Respaldos_y_Restauracion.md](03-tecnico/Respaldos_y_Restauracion.md) — **respaldo continuo offsite** (Sprint 7): workflow horario `pg_dump` → Cloudflare R2 (privado, retención 30 días) + **procedimiento de restauración** (`scripts/restore-drill.sh`). **En vivo y probado.**
- [Seguridad_y_Cumplimiento.md](03-tecnico/Seguridad_y_Cumplimiento.md) — RLS, cifrado, LFPDPPP, PCI, bitácora.
- [Telemetria_y_DevOps.md](03-tecnico/Telemetria_y_DevOps.md) — telemetría de producto, pruebas, CI/CD, versionado de API.

### `04-investigacion/` — Investigación de mercado
- [Investigacion_Soft_Restaurant.md](04-investigacion/Investigacion_Soft_Restaurant.md) — el incumbente del vertical **Restaurante**, pantalla por pantalla.
- [Investigacion_Eleventa.md](04-investigacion/Investigacion_Eleventa.md) — el incumbente del vertical **Comercio** (el POS que usa el papá de Jesús): funciones, precios, huecos y nuestra jugada.
- [Comparativa_PACs_Facturacion.md](04-investigacion/Comparativa_PACs_Facturacion.md) — Facturapi vs Facturama vs Finkok.

### `05-legal/` — Legal *(borradores del equipo, base LFPDPPP 2025; revisar con abogado si hay presupuesto)*
- [Marco_Legal.md](05-legal/Marco_Legal.md) — marco general de los instrumentos legales.
- [Contrato_Suscripcion.md](05-legal/Contrato_Suscripcion.md) — contrato SaaS (declaraciones + cláusulas), jurisdicción Mazatlán/Sinaloa.
- [SLA.md](05-legal/SLA.md) — Anexo B: nivel de servicio (uptime, RTO/RPO, soporte).
- [Acuerdo_Tratamiento_Datos.md](05-legal/Acuerdo_Tratamiento_Datos.md) — Anexo C: encargado de datos (LFPDPPP).
- [Aviso_Privacidad_Cliente.md](05-legal/Aviso_Privacidad_Cliente.md) — plantilla de aviso de privacidad para el restaurante.

### `06-entrega/` — Entrega y ejecución
- [Plan_de_Fases_y_Tiempos.md](06-entrega/Plan_de_Fases_y_Tiempos.md) — fases y cronograma.
- [Backlog_y_Sprints.md](06-entrega/Backlog_y_Sprints.md) — épicas, sprints, DoD del vertical **Restaurante** (aún no arranca — ver nota al inicio del documento).
- [Backlog_Piloto_Comercio.md](06-entrega/Backlog_Piloto_Comercio.md) — 🛒 **plan de construcción del piloto v1** (épicas → sprints → DoD) para Claude Code. Sprints 1–7 del MVP + la ola fast-follow (Crédito, Reportes, Proveedores/Compras) **ya mergeados y en producción**.
- [Levantamiento_Tienda_Piloto.md](06-entrega/Levantamiento_Tienda_Piloto.md) — 🛒 **checklist de visita** a la tienda del papá (responde las preguntas abiertas del PRD de Comercio).
- [Operacion_GTM_QA_Riesgos.md](06-entrega/Operacion_GTM_QA_Riesgos.md) — onboarding, go-to-market, QA, riesgos.
- [Migracion_desde_SR.md](06-entrega/Migracion_desde_SR.md) — pasar a un cliente de Soft Restaurant sin dolor.
- [Operacion_Detalles.md](06-entrega/Operacion_Detalles.md) — IVA/fiscal, runbooks de fallas, capacitación.

### `07-cotizaciones/` — Cotizaciones para el cliente
- Cotización Lalo's Birria: [PDF oscuro](07-cotizaciones/Cotizacion_Lalos_Birria_ENSOULVE.pdf) · [PDF claro](07-cotizaciones/Cotizacion_Lalos_Birria_ENSOULVE_CLARO.pdf) · [Word](07-cotizaciones/Cotizacion_Lalos_Birria_ENSOULVE.docx).

### `_meta/` — Gestión del proyecto
- [ESTADO_DEL_PROYECTO.md](_meta/ESTADO_DEL_PROYECTO.md) — **estado vivo** del proyecto (empieza aquí).
- [Analisis_de_Brechas.md](_meta/Analisis_de_Brechas.md) — auditoría de qué falta y su estado (todas las brechas **cerradas**).
- [Revision_de_Calidad.md](_meta/Revision_de_Calidad.md) — revisión de consistencia + cumplimiento legal; veredicto de la planeación.
- [Glosario.md](_meta/Glosario.md) — términos del negocio, técnicos, legales y del equipo.

---

## 📐 Convenciones de documentación

- **Idioma:** español (México). **Moneda:** MXN.
- **Carpetas numeradas** por área para orden lógico; **nombres de archivo descriptivos** y estables.
- **Enlaces relativos** entre documentos (`../carpeta/archivo.md`) — todo está enlazado desde este README y desde el `ESTADO`.
- **Una fuente de verdad por tema:** no duplicar; enlazar.
- **Decisiones** se registran en `_meta/ESTADO_DEL_PROYECTO.md` (sección de decisiones cerradas).
- Cada documento termina con una sección **"Documentos relacionados"** que enlaza a sus vecinos.

---

*Última actualización del índice: 7 de julio de 2026 (ola fast-follow de Comercio — Crédito, Reportes, Proveedores/Compras — mergeada a `main` y en producción; ver [ESTADO_DEL_PROYECTO.md](_meta/ESTADO_DEL_PROYECTO.md)).*
