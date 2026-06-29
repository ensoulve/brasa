# ENSOULVE Brasa — Hoja de Ruta (orden de operaciones)

*Qué va primero, qué después. Fecha: 28 de junio de 2026.*
**Para que el equipo siempre sepa en qué etapa estamos y qué sigue.** Si tienes duda de "¿esto va ahora?", míralo aquí.

> **Dónde estamos hoy: ETAPA 1 (Planeación), casi terminada.** Todo lo demás es "después".
>
> ⚠️ **Cambio 28-jun-2026:** el **primer vertical que se construye es Comercio** (el negocio del papá de Jesús, abarrotes/forrajes) como **cliente real + piloto**. **Restaurante/Lalo's** sigue siendo la meta comercial pero pasa a **después** del piloto. Las etapas de abajo de "demo / MVP / go-live" se ejecutan **primero para el negocio del papá**, y luego se repiten para Lalo's. Razón en [../_meta/ESTADO_DEL_PROYECTO.md](../_meta/ESTADO_DEL_PROYECTO.md).

---

## Las etapas, en orden

### ▶ ETAPA 1 — Planeación *(AQUÍ ESTAMOS)*
**Objetivo:** dejar TODO pensado y documentado antes de construir.
- Documentación de producto, técnica, negocio, legal (borradores), brechas.
- **Salida:** la carpeta de documentación completa y ordenada.
- **Estado:** casi lista. Falta cerrar brechas importantes/menores y afinar detalles.
- ⚠️ Aquí **no se firma nada ni se construye producción todavía.**

### ETAPA 2 — Decisiones y preparación técnica
**Objetivo:** dejar listo el terreno para construir.
- Cerrar la **decisión técnica** (Supabase vs. Postgres propio).
- Configurar repositorio, entornos (dev/staging/prod), respaldo continuo.
- **Quién entra fuerte aquí:** Claude Code.

> **A partir de aquí van dos pistas:** primero el **piloto de Comercio** (negocio del papá), luego **Lalo's/Restaurante**. El núcleo común se construye en la pista del papá y se reutiliza para Lalo's.

### ETAPA 3 — Planear el vertical Comercio
**Objetivo:** dejar pensado el MVP de tienda para el negocio del papá (lo que la doc actual NO cubre, porque describe Restaurante).
- Alcance del MVP-Comercio: **cobro con escáner, venta por pieza/peso/bulto, fiado/libreta, catálogo precargado, recargas/pago de servicios, inventario, offline**.
- Visita a la tienda + capturas reales de Eleventa (el "antes").
- **Salida:** PRD/alcance del piloto de Comercio.

### ETAPA 4 — Decisiones y preparación técnica
**Objetivo:** dejar listo el terreno para construir.
- Cerrar la **decisión técnica** (Supabase vs. Postgres propio), repositorio, entornos, **respaldo continuo**.
- **Quién entra fuerte aquí:** Claude Code.

### ETAPA 5 — Construir el piloto de Comercio (núcleo + tienda)
**Objetivo:** el sistema que **sí maneja dinero** en la tienda del papá, con rigor.
- Núcleo común (cobro, corte, inventario, offline, respaldo) + módulos de Comercio (escáner, peso/bulto, fiado).
- El papá es **cliente real + piloto**: entorno real, riesgo bajo. Se prueba y se pule con su operación diaria.
- **Quién entra fuerte aquí:** Claude Code + revisión de Jesús.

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
- **Quién entra fuerte aquí:** Jesús (mundo real / cliente).

### ETAPA 9 — Go-live de Lalo's y crecer (referidos)
**Objetivo:** Lalo's operando y convertido en mina de oro.
- Construcción del vertical Restaurante sobre el núcleo probado, go-live, testimonio, referidos.
- Aquí se define el **precio estándar** (debajo de Parrot) y se abre el embudo de tiendas (referidos del papá) + restaurantes (referidos de Lalo's).

---

## Dónde encaja cada cosa que ya hicimos o haremos

| Cosa | ¿Cuándo se usa? |
|---|---|
| Documentación de planeación | Etapa 1 (ahora) — guía todo lo demás |
| **Plan del vertical Comercio (MVP tienda)** | **Etapa 3** — el bloque grande que sigue |
| Decisión Supabase vs propio | Etapa 4 |
| MVP-Core + módulos Comercio (papá) | Etapa 5 |
| Aviso de privacidad (papá) | Etapa 6 — al salir en vivo la tienda |
| Mockups → Demo Ganador (Lalo's) | Etapa 7 |
| **Contrato / SLA (borradores)** | **Etapa 8** — se finalizan al firmar con Lalo's |
| Precio estándar para otros clientes | Etapa 9 |

---

## Qué puede cambiar (y está bien)
Estamos en planeación: **muchos detalles van a cambiar** y por eso los documentos tienen huecos o rangos a propósito:
- **Precio** (Lalo's fundador vs. estándar) — se cierra al negociar.
- **Alcance del demo y del MVP** — se afina según lo que más impresione/sirva.
- **Stack técnico** — se decide en Etapa 2.
- **Números del SLA y del contrato** — se llenan en Etapa 4.

**Regla:** los documentos de planeación son **vivos**. No son promesas firmadas; son el mejor plan de hoy, y se actualizan cuando la realidad nos dé datos nuevos.

---

## Documentos relacionados
[README](../README.md) · [Estado del proyecto](../_meta/ESTADO_DEL_PROYECTO.md) · [Estrategia_Ganar_Lalos.md](../01-negocio/Estrategia_Ganar_Lalos.md) · [Modelo_de_Trabajo.md](Modelo_de_Trabajo.md) · [Backlog_y_Sprints.md](../06-entrega/Backlog_y_Sprints.md)
