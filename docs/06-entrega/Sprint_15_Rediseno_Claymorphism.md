# Sprint 15 — Rediseño: pulido plano en operación + acento claymorphism en deleite

*Plan de construcción para Code o Fer. Planeación: 20 de julio de 2026 (Cowork + Abraham).*
**Estado:** ✅ **CONSTRUIDO Y MERGEADO** ([PR #48](https://github.com/ensoulve/brasa/pull/48), commit `00f1cb4` en `main`). **Superado por [Sprint 16](Sprint_16_Clay_Completo_Operacion.md)** (23-jul-2026): la decisión cambió de "deleite sí / operación no" a **clay completo en todo el sistema** — el "pulido plano" de la Parte A de este sprint se extiende con sombra en el Sprint 16, no se descarta el trabajo, se construye encima. El botón "Abrir turno" (§0.1 de este doc) también se resuelve ahí: sube a clay completo, no a plano. Historial completo en [Anti_Look_IA.md §1.1](../02-producto/Anti_Look_IA.md). **No toca dinero ni inventario** — es CSS/componentes, cero migraciones/RPCs. Dos partes independientes (se pueden asignar juntas o separadas, a Code o a Fer, en cualquier orden):
- **Parte A — Pulido plano en operación:** auditoría + corrección contra las reglas ya escritas en `Sistema_de_Diseno.md`.
- **Parte B — Acento claymorphism en deleite:** extraer un componente `EstadoVacio` compartido (hoy duplicado 8 veces) y aplicarle el acento clay.

---

## 0. Objetivo visual y qué cambió desde que se congeló (7-jul → 20-jul)

**Referencia congelada:** [Rediseno_Claymorphism_Referencia.html](../02-producto/Rediseno_Claymorphism_Referencia.html) (ábrelo en el navegador, claro+oscuro) + receta exacta en [Rediseno_Claymorphism_Spec.md](../02-producto/Rediseno_Claymorphism_Spec.md). Regla de alcance: [Anti_Look_IA.md §1.1](../02-producto/Anti_Look_IA.md).

### 0.1 El botón CTA — decisión final (revertida 22-jul-2026)
Al revisar el mockup, Abraham notó que el botón "Comenzar" (relieve completo) y "Cobrar" (plano) se sentían como **dos sistemas distintos**. Se probó suavizarlo (sombra suave sin brillo interior) — **se revirtió**: un botón "a medias" resultaba más inconsistente que la separación completa. **Decisión final:** el botón sigue la superficie en la que vive, sin medias tintas — en deleite, plastilina completa (igual que el resto del onboarding); en operación, plano total. Receta exacta: [Spec §2.1](../02-producto/Rediseno_Claymorphism_Spec.md).

⚠️ **Impacto en lo ya construido:** `EstadoVacio` (PR #48) exporta `SOMBRA_CLAY_BOTON` (la versión suavizada, ya revertida) y la usa en el botón "Abrir turno". Ese botón vive en una pantalla **operativa** (turno/cobro), no en deleite real — el arreglo correcto es que se quede **plano, sin sombra**, no que se le ponga el clay completo. Ver seguimiento en el ESTADO.

### 0.2 Corrección de alcance real (importante — evita construir algo que no aplica todavía)
El mockup de referencia muestra una pantalla **"Elige tu giro"** (onboarding de un nuevo suscriptor eligiendo su tipo de negocio) — esa pantalla **no existe en el producto todavía**: el piloto de Comercio es un solo tenant (la tienda del papá) dado de alta a mano, no un flujo de auto-registro. **Construir esa pantalla ahora sería trabajo especulativo, no parte de este sprint.** Se deja como **referencia visual para cuando se construya el auto-onboarding "elige tu giro"** (P2 del PRD de Comercio) — no es una decisión de "dejar a medias", es que el destino de esa plastilina todavía no tiene pantalla real que la reciba.

**Las superficies de deleite que SÍ existen hoy y entran en este sprint son los estados vacíos** ("no hay ventas todavía", "el catálogo está vacío"…) — confirmado por código, 8 ocurrencias del mismo patrón repetido (§Parte B). El login (`src/app/login/page.tsx`) es una pantalla que se usa **todos los días** (no es un momento de bienvenida único) — se trata como **operación** (Parte A), no como deleite.

---

## Parte A — Pulido plano en operación

### A.1 Qué es (y qué NO es)
**No es un rediseño desde cero.** `Sistema_de_Diseno.md` (§1, §2, §4, §6, §7) ya define las reglas correctas — botones sólidos sin gradiente, hairlines en vez de sombras flotantes, jerarquía tipográfica fuerte, contraste WCAG AA en los dos temas, estados de presión reales. Este sprint es una **auditoría + corrección**: revisar cada pantalla operativa contra esas reglas ya escritas y corregir donde se haya desviado — no inventar un lenguaje visual nuevo.

### A.2 Pantallas en alcance (todas las de `src/app/(app)/` + login)
`cobro`, `turno`, `catalogo`, `panel`, `reportes`, `clientes`, `proveedores` (+ `[id]`), `ventas`, `configuracion`, `login`.

### A.3 Checklist de auditoría (por pantalla, en los DOS temas)
1. **Sin gradiente/glow/brillo en botones** — color sólido, un cambio real al presionar (`active:` con escala/oscurecimiento, no solo `hover:`). Ver Anti_Look_IA §1/§3.
2. **Hairlines, no sombras flotantes** — una tarjeta usa `border` + `--line`/`--border`, no `shadow-md` genérico de Tailwind. Sombra solo donde hay elevación real (un modal, un dropdown flotante).
3. **Jerarquía tipográfica deliberada** — títulos con peso/tamaño distinto del cuerpo (Space Grotesk donde aplique), no todo en el mismo peso. Montos/totales con tamaño ≥18px, números tabulares donde se lean cantidades.
4. **Radios deliberados, no el mismo en todo** — tarjeta 10–14px, controles 8–11px (per §4 de Sistema_de_Diseno), no copiar el radio de un componente a otro sin pensar.
5. **Un solo acento por pantalla** — el ámbar de la acción principal; el resto de los botones, fantasma/secundario.
6. **Los 5 estados obligatorios** (§5 Sistema_de_Diseno) presentes y correctos: normal, vacío, cargando, error, sin conexión — donde aplique a esa pantalla.
7. **Contraste WCAG AA verificado en los DOS temas** — no solo en el que se probó primero; los valores exactos de contraste ya están en Sistema_de_Diseno §7, úsalos para verificar, no repitas la medición desde cero.
8. **Touch targets ≥44×44px** en controles operativos (ya es regla del proyecto — confirmar que no se coló un `size="sm"`/`size="icon"` compacto de shadcn en una pantalla operativa).

### A.4 Cómo se reporta el hallazgo
Por cada desviación encontrada: qué pantalla, qué regla del Sistema de Diseño no se cumplía, y el fix aplicado — como un changelog corto en el PR (no hace falta un documento nuevo; si el hallazgo es un patrón repetido en varias pantallas, se corrige en el componente compartido, no pantalla por pantalla).

### A.5 Verificación
Sin dinero de por medio — verificación por **revisión visual** (Abraham aprueba el look sobre las pantallas reales, per §0 de Sistema_de_Diseno) + `tsc`/`build` verdes. Capturas **≤5** por pantalla tocada, enfocadas en el antes/después de cada corrección (no una captura de cada estado de cada pantalla — eso es fotografiar de más, ver `AGENTS.md` protocolo de verificación).

---

## Parte B — Acento claymorphism en deleite (estados vacíos)

### B.1 Qué construye
1. **Extraer un componente compartido `EstadoVacio`** (`src/components/ui/estado-vacio.tsx` o similar) a partir del patrón hoy **duplicado 8 veces**: `cobro-client.tsx`, `cobro/page.tsx`, `turno-client.tsx`, `catalogo-client.tsx`, `proveedores-client.tsx`, `proveedor-detalle-client.tsx`, `clientes-client.tsx` — todos con el mismo bloque (`size-12 rounded-full border border-border text-muted-foreground` + ícono + texto). Props: ícono (Lucide), mensaje, acción opcional (botón).
2. **Aplicar el acento clay** (receta [Spec §2](../02-producto/Rediseno_Claymorphism_Spec.md)) a la insignia circular del componente — el resto (texto, layout) se queda igual, sobrio, per los guardarraíles. **El botón de acción (si el `EstadoVacio` incluye uno) NO lleva clay**: sigue la regla de superficie del [Spec §2.1](../02-producto/Rediseno_Claymorphism_Spec.md) (revertida 22-jul-2026) — un botón dentro de un estado vacío vive en una pantalla operativa (cobro, turno, catálogo…), así que se queda **plano, sin sombra**, igual que cualquier otro botón de esa pantalla. La plastilina completa es solo para el botón de una pantalla 100% de deleite (ej. "Comenzar" del onboarding), que no es el caso aquí.
3. **Migrar los 7 call-sites reales** (no `error.tsx`, ver B.2) a usar el componente nuevo.
4. Verificar en los **dos temas** con la receta oscura/clara de la §2 del Spec.

### B.2 Qué NO entra (distinción importante)
`src/app/(app)/error.tsx` usa el **mismo patrón visual** hoy (`size-12 rounded-full`…) pero es el estado **"Error"** (§5 Sistema de Diseño), no "Vacío" — son estados distintos a propósito. **No se le aplica clay**: un error no debe sentirse juguetón. Se deja como está (o, si se quiere, se extrae su propio `EstadoError` sobrio — sin plastilina, fuera de alcance de este sprint si no lo pide Abraham).

**Tampoco entra** la pantalla "Elige tu giro" del mockup — ver §0.2, no existe todavía en el producto.

### B.3 Verificación
Revisión visual (Abraham) + confirmar que **ningún botón dentro de `EstadoVacio`** lleva sombra alguna (ni clay completo ni suavizado — regla §2.1 revertida 22-jul-2026: el botón vive en pantalla operativa, se queda plano). `tsc`/`build` verdes. Camino feliz: abrir una pantalla con 0 productos/clientes/proveedores → ver el estado vacío con el acento nuevo en los dos temas.

⚠️ **Pendiente sobre lo ya construido (PR #48):** `EstadoVacio` exporta `SOMBRA_CLAY_BOTON` (versión suavizada, ya revertida) aplicada al botón "Abrir turno" — no cumple la regla final. Ver §0.1 y el seguimiento en `ESTADO_DEL_PROYECTO.md`.

---

## Decisiones por defecto (Cowork) — reversibles por Abraham

| # | Decisión | Default de Cowork | Alternativa |
|---|---|---|---|
| 1 | Modelo·nivel de ambas partes | **Sonnet 5 · Extra** (empezar barato; no toca dinero) | **Fable 5 · Max** si Abraham prefiere una sola sentada auditando las ~10 pantallas de golpe |
| 2 | "Elige tu giro" (onboarding real) | **Fuera de este sprint** (no existe la pantalla que lo necesite) | Construirla ahora como pieza standalone, adelantada al auto-onboarding |
| 3 | Login: ¿deleite u operación? | **Operación** (se usa a diario, no es un momento de bienvenida único) | Tratarlo como deleite si Abraham lo siente distinto |
| 4 | `EstadoError` (fuera de alcance, B.2) | No se toca | Extraerlo también, sobrio, sin clay |

---

## Fuentes
- [Rediseno_Claymorphism_Referencia.html](../02-producto/Rediseno_Claymorphism_Referencia.html) · [Rediseno_Claymorphism_Spec.md](../02-producto/Rediseno_Claymorphism_Spec.md) (§2.1 = regla del botón CTA por superficie) · [Anti_Look_IA.md §1.1](../02-producto/Anti_Look_IA.md) (cerrada) · [Sistema_de_Diseno.md](../02-producto/Sistema_de_Diseno.md) (§1, §2, §4, §5, §6, §7 = las reglas que Parte A audita).
- Código de anclaje: los 8 call-sites del patrón de estado vacío (grep `rounded-full border border-border text-muted-foreground` en `src/app/(app)/`), `src/app/(app)/error.tsx` (el que NO se toca).

### Prompt — Parte A (Pulido plano en operación)

```
Modelo + nivel: Sonnet 5 · Extra
"Audita y corrige el Sprint 15 Parte A (pulido plano en operación). Primero lee docs/06-entrega/Sprint_15_Rediseno_Claymorphism.md §Parte A completo y docs/02-producto/Sistema_de_Diseno.md (§1, §2, §4, §5, §6, §7 — son las reglas contra las que auditas, ya están escritas, no las reinventes).
Qué debe hacer:
1. Recorre las pantallas de src/app/(app)/ (cobro, turno, catalogo, panel, reportes, clientes, proveedores, ventas, configuracion) + src/app/login contra el checklist de A.3.
2. Corrige cada desviación encontrada (gradientes/glow, sombras flotantes en vez de hairline, radios inconsistentes, falta de estado de presión real, contraste que falla AA en algún tema, touch targets <44px en controles operativos).
3. Si el mismo problema se repite en varias pantallas, corrígelo en el componente compartido, no pantalla por pantalla.
Reglas: NO toca dinero/inventario (es CSS/componentes puros); verifica WCAG AA en los DOS temas para cada corrección; responsive con el patrón <style>+media query (nunca prefijos sm:/md:/lg:); touch targets ≥44px; reporta en el PR qué encontraste y qué corregiste (changelog corto); tsc/build verdes; graphify update . al terminar; commit a rama del sprint. No push a `main` sin OK de Abraham."
```

### Prompt — Parte B (Acento claymorphism en deleite)

```
Modelo + nivel: Sonnet 5 · Extra
"Construye el Sprint 15 Parte B (acento claymorphism en estados vacíos). Primero lee docs/06-entrega/Sprint_15_Rediseno_Claymorphism.md §Parte B completo y docs/02-producto/Rediseno_Claymorphism_Spec.md (§2 receta clay, §2.1 refinamiento del botón — no negociable).
Qué debe hacer:
1. Extrae un componente compartido (src/components/ui/estado-vacio.tsx) del patrón hoy duplicado en cobro-client.tsx, cobro/page.tsx, turno-client.tsx, catalogo-client.tsx, proveedores-client.tsx, proveedor-detalle-client.tsx, clientes-client.tsx (grep 'rounded-full border border-border text-muted-foreground' en src/app/(app)/ para ubicarlos todos). Props: ícono, mensaje, acción opcional.
2. Aplica la receta clay de Spec §2 a la insignia circular del componente (sombra + 2 insets, valores exactos del Spec, en los dos temas). El botón de acción (si el componente incluye uno) NO lleva clay ni sombra alguna — regla §2.1: vive en pantalla operativa, se queda plano.
3. Migra los 7 call-sites reales al componente nuevo.
4. NO toques src/app/(app)/error.tsx (es el estado Error, no Vacío — se queda sobrio, sin clay, ver B.2).
Reglas: NO toca dinero/inventario; verifica contraste AA en los dos temas; sin F-keys/combos si el componente tiene alguna acción (botón + clic, patrón del proyecto); tsc/build verdes; graphify update . al terminar; commit a rama del sprint. No push a `main` sin OK de Abraham."
```

---

## Definition of Done
- [ ] **Parte A:** checklist de A.3 verificado en las ~10 pantallas, desviaciones corregidas (en componente compartido cuando el problema se repite), changelog de hallazgos en el PR.
- [ ] **Parte B:** `EstadoVacio` extraído y aplicado en los 7 call-sites reales, con el acento clay (§2 Spec) en la insignia y el botón (si existe) **sin sombra alguna** (§2.1, revertida 22-jul-2026); `error.tsx` sin tocar. ⚠️ Pendiente: PR #48 aplica `SOMBRA_CLAY_BOTON` (versión suavizada, superada) al botón "Abrir turno" — corrección de seguimiento, ver §0.1.
- [ ] Revisión visual de Abraham sobre las pantallas reales (no mockups) en los dos temas.
- [ ] `tsc` + `build` verdes; `graphify update .`.
- [ ] Rama(s) del sprint; **sin push/merge a `main` sin OK de Abraham**.

---

## Documentos relacionados
[Backlog_Piloto_Comercio.md](Backlog_Piloto_Comercio.md) (§Sprint 15) · [Anti_Look_IA.md](../02-producto/Anti_Look_IA.md) · [Rediseno_Claymorphism_Spec.md](../02-producto/Rediseno_Claymorphism_Spec.md) · [Sistema_de_Diseno.md](../02-producto/Sistema_de_Diseno.md) · [../_meta/ESTADO_DEL_PROYECTO.md](../_meta/ESTADO_DEL_PROYECTO.md)
