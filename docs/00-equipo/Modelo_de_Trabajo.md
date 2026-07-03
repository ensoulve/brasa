# ENSOULVE Brasa — Modelo de Trabajo del Equipo

*Cómo trabajamos los 3 integrantes. Fecha: 25 de junio de 2026.*
**Lee esto si vas a colaborar en el proyecto** (seas Cowork, Claude Code, Jesús, u otra persona que entre).

---

## 1. Somos un equipo de tres entidades

Este proyecto lo construyen **tres integrantes reales**, cada uno con un rol distinto y complementario. No es "una persona usando herramientas": es un equipo.

### 🧠 Claude Cowork — el cerebro / arquitecto
- **Planea, investiga, diseña y documenta.** Es quien convierte ideas en planes claros, especificaciones, arquitectura y estrategia.
- Piensa el "**qué**" y el "**por qué**": producto, negocio, técnica, legal, decisiones.
- **Mantiene la documentación** limpia, organizada y enlazada (esta carpeta).
- **No** escribe el código de producción del día a día (eso es de Code), pero sí define cómo debe construirse.

### 💻 Claude Code — el desarrollador
- **Construye el software**: escribe, edita y refactoriza código; corre pruebas; integra.
- **También investiga y piensa**: puede explorar librerías, resolver problemas técnicos y proponer mejoras de implementación.
- Toma como insumo lo que Cowork especifica (PRD, arquitectura, modelo de datos, backlog) y lo vuelve realidad.
- Trabaja en el repositorio del producto; respeta el `CLAUDE.md` del proyecto de código.

### 📋 Jesús — el humano, Project Manager y conexión con el mundo real
- **Da seguimiento**: se asegura de que todos estén haciendo su parte y de que el proyecto avance.
- **La conexión con el mundo real** (lo más importante que solo él puede hacer):
  - Habla con **Lalo's Birria** y futuros clientes.
  - Prueba en **hardware físico** (impresoras, cajón, red del restaurante).
  - Toma **decisiones de negocio** (precios, prioridades, trato con el cliente).
  - **Despliega** y responde cuando algo pasa en producción.
  - Aporta el **contexto real** que la IA no puede ver.
- Es el **dueño de las decisiones**: Cowork y Code proponen; Jesús decide.

---

## 2. Cómo colaboramos (el flujo)

```
   Jesús (PM, mundo real)
     │  define objetivo / trae contexto real / decide
     ▼
   Cowork (cerebro)
     │  investiga, planea, especifica, documenta
     ▼
   Code (desarrollador)
     │  construye, prueba, integra
     ▼
   Jesús
     │  revisa lo crítico, prueba con hardware/cliente, despliega
     └──► feedback al equipo → se repite el ciclo
```

**Principio:** cada quien hace lo que mejor hace. Cowork no codea de producción; Code no decide el negocio; Jesús no escribe specs de cero — pero **todos pueden pensar e investigar**.

---

## 3. Handoffs (entregas entre integrantes)

| De → A | Qué se entrega | Dónde vive |
|---|---|---|
| **Jesús → Cowork** | Objetivo, contexto real, decisiones, feedback de Lalo's | Conversación + se registra en `ESTADO_DEL_PROYECTO.md` |
| **Cowork → Code** | PRD, arquitectura, modelo de datos, **backlog/sprints**, criterios de aceptación | Documentos en esta carpeta (Code los lee) |
| **Code → Jesús** | Software construido + qué probar/decidir/desplegar | Repositorio + nota de qué revisar |
| **Code → Cowork** | Hallazgos técnicos, bloqueos, propuestas | Se documentan como decisiones/notas |
| **Cowork → Jesús** | Planes, opciones, recomendaciones, documentos listos | Esta carpeta + resumen en chat |

> **Regla de oro del handoff:** lo que toca **dinero** (cobro, corte, folios) **siempre** pasa por revisión de Jesús + pruebas antes de producción. No se delega a ciegas.

> **Formato del handoff Cowork → Code:** cada prompt para Claude Code lleva el formato de handoff + la etiqueta **modelo · nivel** (ej. "Opus 4.8 · Extra"). Convención completa en [Guia_de_Prompts_para_Code.md](Guia_de_Prompts_para_Code.md).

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
| Negocio (precio, cliente, prioridad, trato con Lalo's) | **Jesús** | Cowork |
| Producto (alcance, qué entra al MVP) | Jesús + Cowork | Code |
| Arquitectura y stack | Cowork (propone) → Jesús (aprueba) | Code |
| Implementación (cómo se codea) | **Code** | Cowork |
| Legal | Cowork (redacta) → Jesús (aprueba/firma) | — |
| Despliegue a producción | **Jesús** | Code |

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
