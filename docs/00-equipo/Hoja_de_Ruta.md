# ENSOULVE Brasa — Hoja de Ruta (orden de operaciones)

*Qué va primero, qué después. Fecha: 28 de junio de 2026 · actualizado 20-jul-2026 (refleja el avance real: Etapas 1–4 cerradas, Etapa 5 en construcción).*
**Para que el equipo siempre sepa en qué etapa estamos y qué sigue, a grandes rasgos.** Si tienes duda de "¿esto va ahora?", míralo aquí.

> ⚠️ **Este documento es el mapa de FASES (altitud alta), no el estado vivo.** Para saber exactamente qué sprint está en curso, qué se construyó esta semana y qué sigue de inmediato, **usa siempre [_meta/ESTADO_DEL_PROYECTO.md](../_meta/ESTADO_DEL_PROYECTO.md)** — esa es la fuente que se actualiza a cada sesión. Este documento solo se toca cuando cambiamos de **etapa completa**.

> **Dónde estamos hoy: ETAPA 5 (Construir el piloto de Comercio), en progreso — 13 sprints construidos, verificados y en producción** (`brasa.ensoulve.com`). Etapas 1–4 (planeación, decisión técnica, alcance de Comercio, repo/entornos) están **cerradas**. Detalle sprint a sprint en el ESTADO.
>
> **Recordatorio del cambio 28-jun-2026:** el **primer vertical que se construye es Comercio** (el negocio del papá de Abraham, abarrotes/forrajes) como **cliente real + piloto**. **Restaurante/Lalo's** sigue siendo la meta comercial pero pasa a **después** del piloto. Las etapas de abajo de "demo / MVP / go-live" se ejecutan **primero para el negocio del papá**, y luego se repiten para Lalo's.

---

## Las etapas, en orden

### ✅ ETAPA 1 — Planeación *(CERRADA)*
**Objetivo:** dejar TODO pensado y documentado antes de construir.
- Documentación de producto, técnica, negocio, legal (borradores), brechas.
- **Salida:** la carpeta de documentación completa y ordenada.
- **Estado:** cerrada. Los documentos siguen siendo **vivos** (se actualizan), pero ya no es la etapa en la que estamos.

### ✅ ETAPA 2 — Decisiones y preparación técnica *(CERRADA)*
**Objetivo:** dejar listo el terreno para construir.
- Decisión técnica cerrada: **Supabase Pro + PITR** (ver [Decision_Tecnica_Base_de_Datos.md](../03-tecnico/Decision_Tecnica_Base_de_Datos.md)).
- Repositorio, entornos (dev/staging/prod vía Cloudflare) y **respaldo continuo** (Sprint 7) construidos y probados.
- **Quién entró fuerte aquí:** Claude Code.

> **A partir de aquí van dos pistas:** primero el **piloto de Comercio** (negocio del papá), luego **Lalo's/Restaurante**. El núcleo común se construye en la pista del papá y se reutiliza para Lalo's.

### ✅ ETAPA 3 — Planear el vertical Comercio *(CERRADA)*
**Objetivo:** dejar pensado el MVP de tienda para el negocio del papá.
- Alcance del MVP-Comercio definido y desde entonces ampliado varias veces por sprints reales (mayoreo, devoluciones, crédito, movimientos de caja…) — el **backlog** es hoy la fuente viva de alcance, no el PRD original (ver nota en [PRD_Vertical_Comercio.md](../02-producto/PRD_Vertical_Comercio.md)).
- Visita a la tienda + capturas reales de Eleventa hechas (ver [Levantamiento_Tienda_Piloto.md](../06-entrega/Levantamiento_Tienda_Piloto.md)).
- **Salida:** [PRD_Vertical_Comercio.md](../02-producto/PRD_Vertical_Comercio.md) + [Backlog_Piloto_Comercio.md](../06-entrega/Backlog_Piloto_Comercio.md).

### ✅ ETAPA 4 — Decisiones y preparación técnica *(CERRADA, se fusionó con Etapa 2)*
En la práctica esta etapa y la Etapa 2 se cerraron juntas (una sola decisión técnica y un solo repo sirven a ambos verticales). Se deja el número por historial; no hay trabajo separado pendiente aquí.

### ▶ ETAPA 5 — Construir el piloto de Comercio (núcleo + tienda) *(AQUÍ ESTAMOS)*
**Objetivo:** el sistema que **sí maneja dinero** en la tienda del papá, con rigor.
- Núcleo común (cobro, corte, inventario, offline, respaldo) + módulos de Comercio (escáner, peso/bulto, fiado, crédito, mayoreo, devoluciones, movimientos de caja…) — **13 sprints construidos y en producción** al 20-jul-2026.
- El papá es **cliente real + piloto**: entorno real, riesgo bajo. Se prueba y se pule con su operación diaria.
- **Quién entra fuerte aquí:** Code/Fer (construyen) + Cowork (revisa todo) + Abraham (decide, prueba en sitio).
- **Sigue:** Sprint 14 (Producto común + Verificador de precios) y en cola: rediseño visual (15), catálogo real del papá (16). Detalle vivo en el ESTADO.

### ETAPA 6 — Go-live del papá y aprendizaje
**Objetivo:** la tienda operando de verdad y el producto endurecido.
- Carga de catálogo, capacitación, arranque acompañado, **aviso de privacidad activo**, soporte real.
- Se recogen aprendizajes para corregir antes de salir a vender.

### ETAPA 7 — Demo Ganador de Lalo's (vertical Restaurante)
**Objetivo:** construir algo **impresionante** para enseñarle a Lalo's (reutilizando el núcleo ya probado).
- Pantallas core con el **menú real y branding de Lalo's** + muestra de **IA de voz**.
- **Para enamorar** — no requiere contrato todavía.

### ETAPA 8 — Presentar y ganar a Lalo's  ← *aquí entra lo legal*
**Objetivo:** cerrar el trato.
- Demo en vivo + cotización. **Se negocian términos** y **se firma el contrato** (plantilla que ya tenemos).
- **Quién entra fuerte aquí:** Abraham (mundo real / cliente).

### ETAPA 9 — Go-live de Lalo's y crecer (referidos)
**Objetivo:** Lalo's operando y convertido en mina de oro.
- Construcción del vertical Restaurante sobre el núcleo probado, go-live, testimonio, referidos.
- Aquí se define el **precio estándar** (debajo de Parrot) y se abre el embudo de tiendas (referidos del papá) + restaurantes (referidos de Lalo's).

---

## Dónde encaja cada cosa que ya hicimos o haremos

| Cosa | ¿Cuándo se usa? |
|---|---|
| Documentación de planeación | Etapa 1 — guía todo lo demás |
| **Plan del vertical Comercio (MVP tienda)** | Etapa 3 — cerrado, ahora vive y se amplía en el backlog |
| Decisión Supabase vs propio | Etapa 2/4 — cerrada |
| MVP-Core + módulos Comercio (papá) | **Etapa 5 (ahora)** — 13 sprints en producción |
| Aviso de privacidad (papá) | Etapa 6 — al salir en vivo la tienda |
| Mockups → Demo Ganador (Lalo's) | Etapa 7 |
| **Contrato / SLA (borradores)** | **Etapa 8** — se finalizan al firmar con Lalo's |
| Precio estándar para otros clientes | Etapa 9 |

---

## Qué puede cambiar (y está bien)
Lo que todavía es planeación (Lalo's/Restaurante, aún no arranca) sigue teniendo huecos o rangos a propósito:
- **Precio** (Lalo's fundador vs. estándar) — se cierra al negociar (Etapa 8).
- **Alcance del demo de Lalo's** — se afina según lo que más impresione/sirva (Etapa 7).
- **Números del SLA y del contrato con Lalo's** — se llenan al negociar (Etapa 8).

Lo del piloto de Comercio (Etapa 5, en curso) **ya no es hipótesis**: el stack, el MVP y el alcance están construidos y operando; lo que cambia ahí es alcance incremental (nuevos sprints), no la base.

**Regla:** los documentos de planeación son **vivos**. No son promesas firmadas; son el mejor plan de hoy, y se actualizan cuando la realidad nos dé datos nuevos.

---

## Documentos relacionados
[README](../README.md) · [Estado del proyecto](../_meta/ESTADO_DEL_PROYECTO.md) · [Estrategia_Ganar_Lalos.md](../01-negocio/Estrategia_Ganar_Lalos.md) · [Modelo_de_Trabajo.md](Modelo_de_Trabajo.md) · [Backlog_y_Sprints.md](../06-entrega/Backlog_y_Sprints.md)
