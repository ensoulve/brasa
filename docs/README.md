# ENSOULVE Brasa — Documentación del Proyecto

> **ENSOULVE Brasa** es una **plataforma de punto de venta en la nube para cualquier negocio**: al suscribirse, el dueño **elige su tipo de negocio (giro)** y el sistema se configura solo. Un núcleo común + **3 verticales** (🍽️ Restaurante · 🛒 Comercio/Mostrador · 💈 Servicios/Citas) que cubren 30+ giros. Se vende por suscripción y **se siente como Soft Restaurant** (lo que casi todos ya usan) pero es **nuevo, más bonito, más barato que Parrot y con soporte local en Mazatlán.**
> **Primer vertical que se construye (decisión 28-jun-2026): Comercio/Mostrador**, para el **negocio del papá de Abraham** (abarrotes/forrajes, hoy en Eleventa) — entra como **cliente real + piloto de bajo riesgo** para pulir el producto en operación real. El **vertical Restaurante**, para **Lalo's Birria**, pasa a **segundo**: sigue siendo la **meta comercial** y la **mina de oro de referidos**, solo que después del piloto.
>
> 📐 **Importante para no confundirse:** casi toda esta documentación describe el **vertical de Restaurante** (se redactó primero), que **sigue siendo válido pero ya NO es lo primero que se construye**. Lo primero es **Comercio** (menos detallado aún; es el siguiente bloque de planeación). El marco de la plataforma y el orden de construcción están en **[02-producto/Plataforma_y_Verticales.md](02-producto/Plataforma_y_Verticales.md)** §8 — léelo primero si vienes nuevo.

*Tagline: "Bonito por fuera, seguro por dentro."*

---

## 🧭 Cómo usar esta documentación

Esta carpeta es la **fuente única de verdad** del proyecto. Está hecha para que **cualquier integrante del equipo** —hoy o en el futuro— entienda todo sin tener que preguntar. Si eres nuevo (otro Cowork, Claude Code, Fer, u otro desarrollador), **lee en este orden** (idéntico al de `CLAUDE.md` — si alguna vez difieren, es un bug de documentación):

1. **[_meta/ESTADO_DEL_PROYECTO.md](_meta/ESTADO_DEL_PROYECTO.md)** — dónde vamos hoy, decisiones cerradas, qué sigue. **Empieza aquí siempre.**
2. **[00-equipo/Modelo_de_Trabajo.md](00-equipo/Modelo_de_Trabajo.md)** — quiénes somos (los 4 integrantes) y cómo trabajamos.
3. **[00-equipo/Guia_de_Prompts_para_Code.md](00-equipo/Guia_de_Prompts_para_Code.md)** — cómo se te asigna cada sprint (formato + etiqueta modelo·nivel). Aplica igual a Code y a Fer.
4. **[02-producto/Plataforma_y_Verticales.md](02-producto/Plataforma_y_Verticales.md)** — **el marco de la plataforma:** un producto, varios giros. Léelo para no confundir "restaurante" (un vertical, documentado primero) con **Comercio** (el vertical que se construye primero — ver ESTADO).
5. **[06-entrega/Backlog_Piloto_Comercio.md](06-entrega/Backlog_Piloto_Comercio.md)** — el **backlog vivo** del vertical que se construye ahora (fuente real de alcance; el PRD original quedó desfasado, ver nota en [PRD_Vertical_Comercio.md](02-producto/PRD_Vertical_Comercio.md)).
6. **`AGENTS.md`** (raíz del repo) — antes de tocar código: patrones técnicos, y sobre todo el **candado de dinero/inventario** (no negociable).
7. De ahí, lo técnico (`03-tecnico/`) y de entrega (`06-entrega/`) según tu rol. **[00-equipo/Hoja_de_Ruta.md](00-equipo/Hoja_de_Ruta.md)** da el mapa de fases a más alto nivel (útil para ubicar el proyecto completo, no imprescindible para arrancar un sprint).

---

## 👥 El equipo

| Integrante | Rol | |
|---|---|---|
| **Claude** (proyecto de Claude) | 🧠💻 Planea, investiga, documenta, construye, revisa y despliega | desde el 9-dic-2026 hace lo que antes se repartían Cowork y Code |
| **Fer** | 👨‍💻 Desarrollador humano, con su propio Claude: construye igual que Code | "el otro que ejecuta el código" |
| **Abraham (humano)** | 📋 Project Manager + **conexión con el mundo real** | "el que da seguimiento y trae la realidad" |

Claude Cowork ya no se usa (decisión de Abraham, 9-dic-2026); donde la documentación diga "Cowork" o "Code", es el Claude del proyecto. Detalle completo en **[00-equipo/Modelo_de_Trabajo.md](00-equipo/Modelo_de_Trabajo.md)**.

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
- [Cobro.jsx](02-producto/Cobro.jsx) — prototipo visual de referencia de la pantalla de cobro (componente React independiente, no es parte de la app).
- [Comparativa_SR_vs_ENSOULVE.html](02-producto/Comparativa_SR_vs_ENSOULVE.html) — comparativa visual lado a lado vs. Soft Restaurant.
- [Criterios_de_Aceptacion.md](02-producto/Criterios_de_Aceptacion.md) — Dado/Cuando/Entonces de los flujos que tocan dinero.
- [Catalogo_Reportes_y_Notificaciones.md](02-producto/Catalogo_Reportes_y_Notificaciones.md) — los 50+ reportes y las plantillas de WhatsApp.
- [Pantallas_Clave_Mockups.html](02-producto/Pantallas_Clave_Mockups.html) — mockups visuales (abrir en navegador).
- [Mapa_de_Teclas_Decisiones.md](02-producto/Mapa_de_Teclas_Decisiones.md) — **decisiones de teclado/accesibilidad** (por qué NO hay F-keys ni combos; el porqué detrás de `src/lib/cobro/atajos.ts`).
- [Plan_Teclado_Sistema.md](02-producto/Plan_Teclado_Sistema.md) — plan de operación 100% por teclado para TODAS las pantallas (no solo cobro), spec de implementación.
- [Rediseno_Claymorphism_Referencia.html](02-producto/Rediseno_Claymorphism_Referencia.html) / [_Spec.md](02-producto/Rediseno_Claymorphism_Spec.md) — objetivo visual del Sprint 15 (pulido + acento claymorphism), aprobado por Abraham — reproducir tal cual, no interpretar.

### `03-tecnico/` — Arquitectura e ingeniería
- [Setup_y_Despliegue.md](03-tecnico/Setup_y_Despliegue.md) — **runbook de la app construida** (Sprint 1): estructura, env, base de datos (migrar/probar/seed), deploy a Cloudflare, decisiones y seguridad. **En vivo.**
- [Arquitectura_Tecnica.md](03-tecnico/Arquitectura_Tecnica.md) — stack, multi-tenant, tiempo real, offline (PWA), impresión.
- [Arquitectura_Offline_Local_First.md](03-tecnico/Arquitectura_Offline_Local_First.md) — 🔧 **aprobada (Sprint 20), Parte A en construcción:** que la tienda opere semanas sin internet. Diagnóstico de qué truena hoy, motor de sincronización + SQLite local, y cómo sobrevive el candado del dinero. **Las 4 decisiones de negocio ya están cerradas** (§5) — detalle de avance en [Sprint_20_Offline_Local_First.md](06-entrega/Sprint_20_Offline_Local_First.md).
- [Decision_Tecnica_Base_de_Datos.md](03-tecnico/Decision_Tecnica_Base_de_Datos.md) — **decisión: Supabase Pro + PITR** (vs. Postgres propio): comparativa, costos, riesgos.
- [Modelo_de_Datos.md](03-tecnico/Modelo_de_Datos.md) — entidades y relaciones.
- [IA_de_Voz_Arquitectura.md](03-tecnico/IA_de_Voz_Arquitectura.md) — agente de voz (Twilio + LLM + herramientas).
- [IA_Voz_Diseno_Conversacional.md](03-tecnico/IA_Voz_Diseno_Conversacional.md) — cómo habla la IA: guiones, manejo de errores, confirmaciones.
- [Plan_de_Integraciones.md](03-tecnico/Plan_de_Integraciones.md) — PAC, voz, WhatsApp, pagos, reparto, impresión.
- [Hardware_Perifericos_e_Impresion.md](03-tecnico/Hardware_Perifericos_e_Impresion.md) — equipos, impresoras ESC-POS, formatos de ticket/comanda, telefonía.
- [Arquitectura_de_Impresion.md](03-tecnico/Arquitectura_de_Impresion.md) — **decisión + plan del sistema de impresión:** agente local propio (ESC-POS, USB/red, cajón, silencioso) + fallback por navegador; loopback vs. Local Network Access de Chrome; build-vs-buy; pasos de construcción.
- [Confiabilidad_y_Soporte.md](03-tecnico/Confiabilidad_y_Soporte.md) — uptime, RTO/RPO, desastres, SLA de soporte.
- [Respaldos_y_Restauracion.md](03-tecnico/Respaldos_y_Restauracion.md) — **respaldo continuo offsite**: `pg_dump` cada 4 horas → Cloudflare R2 (privado, retención 30 días), con permisos y huella del candado, simulacro de restauración mensual y **procedimiento de restauración** (`scripts/restore-drill.sh`). **En vivo y probado.**
- [Seguridad_y_Cumplimiento.md](03-tecnico/Seguridad_y_Cumplimiento.md) — RLS, cifrado, LFPDPPP, PCI, bitácora.
- [Telemetria_y_DevOps.md](03-tecnico/Telemetria_y_DevOps.md) — telemetría de producto, pruebas, CI/CD, versionado de API.

### `04-investigacion/` — Investigación de mercado
- [Investigacion_Soft_Restaurant.md](04-investigacion/Investigacion_Soft_Restaurant.md) — el incumbente del vertical **Restaurante**, pantalla por pantalla.
- [Investigacion_Eleventa.md](04-investigacion/Investigacion_Eleventa.md) — el incumbente del vertical **Comercio** (el POS que usa el papá de Abraham): funciones, precios, huecos y nuestra jugada.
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
- [Backlog_Piloto_Comercio.md](06-entrega/Backlog_Piloto_Comercio.md) — 🛒 **plan de construcción del piloto, fuente viva de alcance** (épicas → sprints → DoD). Sprints 1–13 **ya mergeados y en producción**; Sprint 14 en adelante se moldean aquí antes de construirse.
- [Levantamiento_Tienda_Piloto.md](06-entrega/Levantamiento_Tienda_Piloto.md) — 🛒 **checklist de visita** a la tienda del papá (responde las preguntas abiertas del PRD de Comercio).
- [Operacion_GTM_QA_Riesgos.md](06-entrega/Operacion_GTM_QA_Riesgos.md) — onboarding, go-to-market, QA, riesgos.
- [Migracion_desde_SR.md](06-entrega/Migracion_desde_SR.md) — pasar a un cliente de Soft Restaurant sin dolor.
- [Operacion_Detalles.md](06-entrega/Operacion_Detalles.md) — IVA/fiscal, runbooks de fallas, capacitación.
- **Docs de sprint individuales** (detalle de construcción de un sprint específico, cuando el backlog no basta): [Sprint_21_Friccion_Real_de_Mostrador.md](06-entrega/Sprint_21_Friccion_Real_de_Mostrador.md) · [Sprint_20_Offline_Local_First.md](06-entrega/Sprint_20_Offline_Local_First.md) · [Sprint_19_Navbar_Administracion.md](06-entrega/Sprint_19_Navbar_Administracion.md) · [Sprint_9_Precio_Mayoreo.md](06-entrega/Sprint_9_Precio_Mayoreo.md) · [Sprint_9A_Prompt_Code.md](06-entrega/Sprint_9A_Prompt_Code.md) · [Sprint_10_Devoluciones.md](06-entrega/Sprint_10_Devoluciones.md) · [Sprint_11_Agente_Sin_Friccion.md](06-entrega/Sprint_11_Agente_Sin_Friccion.md) · [Sprint_13_Entradas_Salidas_Caja.md](06-entrega/Sprint_13_Entradas_Salidas_Caja.md). *(Sprint 12 y otros se moldearon directo en el backlog, sin doc aparte — no todos los sprints tienen uno.)*

### `07-cotizaciones/` — Cotizaciones para el cliente
- Cotización Lalo's Birria: [PDF oscuro](07-cotizaciones/Cotizacion_Lalos_Birria_ENSOULVE.pdf) · [PDF claro](07-cotizaciones/Cotizacion_Lalos_Birria_ENSOULVE_CLARO.pdf) · [Word](07-cotizaciones/Cotizacion_Lalos_Birria_ENSOULVE.docx).

### `_meta/` — Gestión del proyecto
- [ESTADO_DEL_PROYECTO.md](_meta/ESTADO_DEL_PROYECTO.md) — **estado vivo** del proyecto (empieza aquí).
- [Analisis_de_Brechas.md](_meta/Analisis_de_Brechas.md) — auditoría de qué falta y su estado (todas las brechas **cerradas**).
- [Revision_de_Calidad.md](_meta/Revision_de_Calidad.md) — revisión de consistencia + cumplimiento legal; veredicto de la planeación.
- [Glosario.md](_meta/Glosario.md) — términos del negocio, técnicos, legales y del equipo.
- [Auditoria_Codex_Resumen.md](_meta/Auditoria_Codex_Resumen.md) — resumen de una auditoría de seguridad externa (hallazgos reales: fuga de backup en git, bypass de rol en Server Actions, RPC sin validar rol, script de seed sin guarda de producción) y qué se corrigió.

---

## 📐 Convenciones de documentación

- **Idioma:** español (México). **Moneda:** MXN.
- **Carpetas numeradas** por área para orden lógico; **nombres de archivo descriptivos** y estables.
- **Enlaces relativos** entre documentos (`../carpeta/archivo.md`) — todo está enlazado desde este README y desde el `ESTADO`.
- **Una fuente de verdad por tema:** no duplicar; enlazar.
- **Decisiones** se registran en `_meta/ESTADO_DEL_PROYECTO.md` (sección de decisiones cerradas).
- Cada documento termina con una sección **"Documentos relacionados"** que enlaza a sus vecinos.

---

*Última actualización del índice: 20 de julio de 2026 (se unificó el orden de lectura con `CLAUDE.md`, se sumó a Fer al equipo, se indexaron documentos huérfanos y se corrigió `Hoja_de_Ruta.md`; ver [ESTADO_DEL_PROYECTO.md](_meta/ESTADO_DEL_PROYECTO.md)).*
