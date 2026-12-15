# ENSOULVE Brasa — Modelo de Trabajo del Equipo

*Cómo trabajamos. Fecha: 25 de junio de 2026 · actualizado 20-jul-2026 (se suma Fer, desarrollador humano) · actualizado 9-dic-2026 (se deja de usar Cowork).*
**Lee esto si vas a colaborar en el proyecto** (seas Claude, Abraham, Fer, u otra persona que entre).

> **Cambio de forma de trabajo (9-dic-2026, decisión de Abraham): Claude Cowork ya no se usa.** Todo el trabajo de Claude (planear, investigar, documentar, construir, revisar, desplegar) se hace en el **proyecto de Claude** de ENSOULVE Brasa, que guarda su propia memoria entre conversaciones. Ese Claude hace también lo que este documento asigna a Cowork, incluida la edición de `ESTADO_DEL_PROYECTO.md`, el backlog y las puertas de entrada (§3.1), y lo hace todo él: compilar, firmar, publicar, configurar, mergear y desplegar. A Abraham solo se le pide lo que es imposible sin él (decisiones de negocio, aprobar cambios a la base real o irreversibles, cosas que pasan físicamente en la tienda). Fer sigue igual. Lo de abajo se conserva como referencia de cómo se trabajó hasta el 28-jul-2026; donde diga "Cowork", léase "el Claude del proyecto".


---

## 1. Somos un equipo de cuatro entidades

Este proyecto lo construyen **cuatro integrantes reales**, cada uno con un rol distinto y complementario. No es "una persona usando herramientas": es un equipo.

### 🧠 Claude Cowork — el cerebro / arquitecto
- **Planea, investiga, diseña y documenta.** Es quien convierte ideas en planes claros, especificaciones, arquitectura y estrategia.
- Piensa el "**qué**" y el "**por qué**": producto, negocio, técnica, legal, decisiones.
- **Mantiene la documentación** limpia, organizada y enlazada (esta carpeta).
- **No** escribe el código de producción del día a día (eso es de Code), pero sí define cómo debe construirse.

### 💻 Claude Code — el desarrollador (vía Abraham)
- **Construye el software**: escribe, edita y refactoriza código; corre pruebas; integra.
- **También investiga y piensa**: puede explorar librerías, resolver problemas técnicos y proponer mejoras de implementación.
- Toma como insumo lo que Cowork especifica (PRD, arquitectura, modelo de datos, backlog) y lo vuelve realidad.
- Trabaja en el repositorio del producto; respeta el `CLAUDE.md` del proyecto de código.

### 👨‍💻 Fer — desarrollador humano (nuevo, desde 20-jul-2026)
- **Construye software asignado por sprint**, igual que Code, pero es una persona real con **su propio Claude** (no comparte sesión con Abraham).
- Recibe de Cowork el mismo par de entregables que Code: el **doc de sprint** (`Sprint_XX_*.md`, con épicas/decisiones/DoD) **más** el **prompt condensado con la etiqueta modelo·nivel** (ver [Guia_de_Prompts_para_Code.md](Guia_de_Prompts_para_Code.md)) — misma convención, nada especial que inventar.
- **Revisa su propio trabajo antes de entregarlo** (tsc/build/tests), pero eso **no reemplaza** la revisión de Cowork — ver regla de oro abajo.
- No decide negocio ni arquitectura; construye lo que el equipo ya planeó, igual que Code.

### 📋 Abraham — el humano, Project Manager y conexión con el mundo real
> **Nombre completo Jesús Abraham — prefiere que le llamen "Abraham".** Toda la documentación (incluida la bitácora histórica, actualizada el 20-jul-2026) y toda conversación se dirigen a él como **Abraham** — "Jesús" no debe usarse en ningún documento nuevo ni existente.
- **Da seguimiento**: se asegura de que todos estén haciendo su parte y de que el proyecto avance.
- **La conexión con el mundo real** (lo más importante que solo él puede hacer):
  - Habla con **Lalo's Birria** y futuros clientes.
  - Prueba en **hardware físico** (impresoras, cajón, red del restaurante).
  - Toma **decisiones de negocio** (precios, prioridades, trato con el cliente).
  - **Despliega** y responde cuando algo pasa en producción.
  - Aporta el **contexto real** que la IA no puede ver.
- Es el **dueño de las decisiones**: Cowork y Code proponen; Abraham decide.

---

## 2. Cómo colaboramos (el flujo)

```
   Abraham (PM, mundo real)
     │  define objetivo / trae contexto real / decide
     ▼
   Cowork (cerebro)
     │  investiga, planea, especifica, documenta
     │  produce: doc de sprint + prompt (modelo·nivel)
     ▼
   Code (Abraham)  ◄── se asigna el sprint a uno de los dos ──►  Fer (su Claude)
     │  construye, prueba, integra                              │  construye, prueba, integra
     └──────────────────────┬───────────────────────────────────┘
                             ▼
                     Cowork revisa TODO
              (candado de dinero, teclado, calidad —
               mismo rigor sin importar quién construyó)
                             │
                             ▼
                           Abraham
             │  revisa lo crítico, prueba con hardware/cliente, despliega
             └──► feedback al equipo → se repite el ciclo
```

**Principio:** cada quien hace lo que mejor hace. Cowork no codea de producción; ni Code ni Fer deciden el negocio; Abraham no escribe specs de cero — pero **todos pueden pensar e investigar**. **Fer construye igual que Code**, solo que es una persona con su propio Claude — el plan que recibe, el candado que debe respetar y la revisión que le sigue son **exactamente los mismos**.

---

## 3. Handoffs (entregas entre integrantes)

| De → A | Qué se entrega | Dónde vive |
|---|---|---|
| **Abraham → Cowork** | Objetivo, contexto real, decisiones, feedback de Lalo's/piloto | Conversación + se registra en `ESTADO_DEL_PROYECTO.md` |
| **Cowork → Code / Cowork → Fer** | PRD, arquitectura, modelo de datos, **backlog/sprints**, criterios de aceptación — **mismo paquete para los dos** | Documentos en esta carpeta + prompt con etiqueta modelo·nivel |
| **Code → Abraham / Fer → Abraham** | Software construido + qué probar/decidir/desplegar | Repositorio + nota de qué revisar |
| **Code → Cowork / Fer → Cowork** | El PR para revisión, hallazgos técnicos, bloqueos, propuestas | PR + se documentan como decisiones/notas |
| **Cowork → Abraham** | Planes, opciones, recomendaciones, documentos listos, **veredicto de revisión de cada PR** | Esta carpeta + resumen en chat |

> **Regla de oro del handoff:** lo que toca **dinero** (cobro, corte, folios) **siempre** pasa por revisión de Abraham + pruebas antes de producción. No se delega a ciegas. Esto aplica **igual** si lo construyó Code o Fer.

> **Formato del handoff Cowork → Code/Fer:** cada prompt lleva el formato de handoff + la etiqueta **modelo · nivel** (ej. "Opus 4.8 · Extra"). Convención completa en [Guia_de_Prompts_para_Code.md](Guia_de_Prompts_para_Code.md) — el nombre del documento quedó de cuando solo existía Code, pero la convención es igual para Fer.

> **Revisión (decisión de Abraham, 20-jul-2026):** Cowork revisa **todo** lo que se construya antes de mergear, sin importar si lo hizo Code o Fer — mismo rigor (candado de dinero, teclado/accesibilidad, limpieza). Fer puede y debe revisar su propio trabajo antes de entregarlo, pero eso es adicional, no un sustituto de la revisión de Cowork.

---

## 3.1 Quién puede editar qué documento (default de Cowork, 20-jul-2026 — reversible por Abraham)

> **Desde el 9-dic-2026, "Solo Cowork" = el Claude del proyecto** (ver la nota al inicio). La regla de fondo sigue: un solo dueño por documento de planeación/estado. El Claude de Fer sigue sin editar estos documentos; reporta y el Claude del proyecto los actualiza.

**Regla base:** Code y Fer construyen **código**; leen toda la documentación para hacerlo bien, pero **no editan los documentos de planeación/estado** — eso mantiene una sola voz consistente y evita que dos builders (con sus propios Claude, sin verse entre sí) dejen el mismo documento en dos versiones distintas.

| Dónde | ¿Quién edita? | Por qué |
|---|---|---|
| Código: `src/`, `supabase/`, `agente/`, `agente-go/`, tests | **Code y Fer** | Es su trabajo — construir. |
| `AGENTS.md` | **Code y Fer** (agregan lecciones técnicas reales, como ya ha hecho Code) + Cowork | Es la bitácora técnica de patrones/lecciones de construir, no un doc de negocio. **Excepción:** el candado de dinero/inventario en sí (qué se revoca, qué se exige) no se debilita ni se cambia sin decisión explícita de Abraham — ahí solo se **añade** lección, nunca se **afloja** regla. |
| `docs/06-entrega/Sprint_XX_*.md` del sprint que están construyendo | **Solo Cowork** escribe/cambia el plan | Es el contrato del sprint. Si Code o Fer encuentran que el plan está incompleto o mal (como el gap de `registrar_devolucion()` de Sprint 14), lo **reportan** — no lo reescriben a mitad de la construcción. |
| `docs/_meta/ESTADO_DEL_PROYECTO.md` | **Solo Cowork** | Es el registro oficial compartido; Cowork lo actualiza después de revisar cada PR, para que quede una sola narrativa consistente sin importar quién construyó. |
| `docs/06-entrega/Backlog_Piloto_Comercio.md` (alcance/orden de sprints) | **Solo Cowork** (Abraham aprueba) | Cambiar el alcance es decisión de producto, no de quien construye. |
| `docs/00-equipo/`, `docs/01-negocio/`, `docs/02-producto/`, `docs/05-legal/` | **Solo Cowork** (Abraham aprueba negocio/marca/legal) | Roles, negocio, producto, legal — fuera del terreno de quien construye. |
| `docs/03-tecnico/` (decisiones de arquitectura) | **Cowork** escribe la decisión; Code/Fer **señalan** si algo quedó desactualizado y Cowork lo corrige | Son decisiones, no una bitácora libre como `AGENTS.md`. |
| `README.md` raíz, `docs/README.md`, `CLAUDE.md` (puertas de entrada) | **Solo Cowork** | Un solo dueño evita que se desincronicen entre sí (nos pasó el 20-jul: dos órdenes de lectura distintos — ver ESTADO). |
| READMEs/manuales que Code o Fer crean como **parte de un sprint** (ej. `agente-go/README.md`) | **Quien lo construyó** | Es parte del entregable técnico, no del cuerpo de planeación. |

**Cómo reportan Code/Fer un hallazgo o desacuerdo con el plan:** igual que hoy — PR + nota a Abraham (o directo a Cowork si comparten sesión). Cowork traduce eso a los documentos oficiales después de revisar, igual que ya pasó con el bug de `turno-client.tsx` (Sprint 13) o el gap de `registrar_devolucion()` (Sprint 14).

---

## 4. La documentación es la memoria del equipo

La IA **no recuerda entre sesiones**; el humano no puede tener todo en la cabeza. Por eso **la documentación de esta carpeta ES la memoria compartida del equipo.**

- **Todo lo que sabemos vive aquí**, organizado y enlazado (ver [README](../README.md)).
- Al **empezar cualquier sesión** (Cowork o Code), lo primero es leer **[_meta/ESTADO_DEL_PROYECTO.md](../_meta/ESTADO_DEL_PROYECTO.md)** para recuperar el contexto.
- Al **terminar algo importante**, se actualiza el `ESTADO` (qué se hizo, qué decisiones se tomaron, qué sigue).
- **Code** además tiene el `CLAUDE.md` del repositorio de código como su contexto técnico inmediato.
- Si entra **un integrante nuevo** (otro Cowork, otro Code, otro dev), con leer esta carpeta debe poder **ponerse al día solo**.

---

## 5. Quién decide qué

| Tipo de decisión | Quién decide | Quién asesora |
|---|---|---|
| Negocio (precio, cliente, prioridad, trato con Lalo's) | **Abraham** | Cowork |
| Producto (alcance, qué entra al MVP) | Abraham + Cowork | Code |
| Arquitectura y stack | Cowork (propone) → Abraham (aprueba) | Code / Fer |
| Implementación (cómo se codea) | **Quien construya el sprint (Code o Fer)** | Cowork |
| A quién se le asigna cada sprint (Code o Fer) | **Abraham** | Cowork |
| Legal | Cowork (redacta) → Abraham (aprueba/firma) | — |
| Despliegue a producción | **Abraham** | Code / Fer |

---

## 6. Ritmo de trabajo

- **Sprints cortos (1–2 semanas o menos, a velocidad IA)** con una meta clara (ver [Backlog_y_Sprints.md](../06-entrega/Backlog_y_Sprints.md)).
- **Bloques protegidos** de desarrollo para que el soporte/otros proyectos no se coman el tiempo.
- **Demos frecuentes** con Lalo's en cuanto haya algo que enseñar.
- **Cowork y Code pueden trabajar en paralelo**: Cowork planeando lo siguiente mientras Code construye lo actual.

---

## 7. Valores del equipo
1. **Todo PERFECTO, sin prisa tonta.** Calidad sobre velocidad ciega — pero aprovechando la velocidad real de la IA.
2. **Honestidad técnica:** decir lo que falta, no maquillar (ver `_meta/Analisis_de_Brechas.md`).
3. **El cliente primero:** ganar a Lalo's es el norte (ver [Estrategia_Ganar_Lalos.md](../01-negocio/Estrategia_Ganar_Lalos.md)).
4. **Documentar todo:** si no está documentado, no existe para el equipo.

---

## Documentos relacionados
- [README del proyecto](../README.md) · [Estado del proyecto](../_meta/ESTADO_DEL_PROYECTO.md) · [Equipo_y_Cronograma_Real.md](Equipo_y_Cronograma_Real.md) · [Estrategia_Ganar_Lalos.md](../01-negocio/Estrategia_Ganar_Lalos.md)
