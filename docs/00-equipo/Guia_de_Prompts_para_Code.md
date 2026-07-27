# ENSOULVE Brasa — Guía de prompts para Claude Code / Fer (formato + modelo · nivel)

*Cómo Cowork le entrega trabajo a quien construya el sprint. Fecha: 2 de julio de 2026 · actualizado 20-jul-2026 (aplica igual a Fer).*
**Convención (no negociable):** cada prompt que Cowork prepara para un sprint —sea para Claude Code (vía Abraham) o para Fer (con su propio Claude)— lleva **(1) una línea arriba con `Modelo + nivel:`** y **(2) el prompt en sí**, redactado como una **instrucción directa al desarrollador que lo ejecute** (segunda persona), concisa. Formato tomado 1:1 del Cowork del proyecto hermano SunSave (su "prompt canónico"). El nombre de este documento quedó de cuando solo existía Code — la convención es idéntica para Fer, no hay una versión distinta.

> **Aclaración importante (no repetir el error):** los `docs/NN. Handoff …` que viven en el repo de SunSave son **specs internas de referencia**, NO el prompt. El prompt que Cowork le pasa a Abraham es **corto, conversacional y directo a Code** — no un documento con encabezados de campos (`Para:/Pedido por:/Deploy:`) ni secciones de "Fuera de alcance / Archivos tocados / Verificación". Eso es burocracia que Code no necesita.

---

## 1. El formato del prompt (el que de verdad se usa)

Estructura real, tal cual la usa el Cowork de SunSave:

```
Modelo + nivel: <Modelo · Nivel>
"<Acción principal en una frase>. Primero lee <docs/archivos relevantes>.
Qué debe hacer:
1. <requisito concreto: ruta de archivo, tipo, valor exacto…>
2. <requisito concreto>
3. <…>
Reglas: <restricciones compactas>, commit a <rama>. No push a `main` sin mi OK."
```

**Cómo se siente (las claves):**

- **`Modelo + nivel:` como primera línea, arriba de todo.** (ver §2 para elegirlo).
- **Segunda persona, directo a Code:** "Crea…", "Devuelve…", "Pruébalo…". No narración sobre Code, instrucciones a Code.
- **Abre con la acción + "Primero lee X".** En vez de reexplicar todo, se le apunta a los docs/archivos donde está el "por qué" (`docs/…`, el backlog, `AGENTS.md`). Code lee y ejecuta.
- **Para ubicar código, `graphify` primero.** Antes de grepear/leer a ciegas, Code corre `graphify query "<pregunta>"` (o `graphify explain`/`graphify path`) para traer un subgrafo acotado — mucho más barato en tokens que abrir medio repo. El grafo vive en `graphify-out/` (regla del `CLAUDE.md`).
- **"Qué debe hacer:" = lista numerada concreta.** Rutas exactas (`src/lib/…`), nombres de tipo, valores de catálogo, campos específicos. Concreto pero fluido, no un formulario.
- **"Reglas:" al final, una línea compacta.** Portabilidad/estilo del proyecto, verificación (`tsc`/`build`/`db:test`), rama destino, y **"no push a `main` sin mi OK"**. Todo en una o dos frases, no en secciones.
- **Tight.** Un párrafo de arranque + numerada + línea de reglas. Si el prompt parece un documento, va mal.
- **Code es UN SOLO chat continuo (confirmado por Abraham, 5-jul):** conserva el contexto entre tareas — **NO** escribir "es un chat nuevo / no tienes contexto / lee todo primero". Basta con apuntarle a los archivos que **cambiaron o importan para esta tarea** ("revisa el estado actual de `X`, que se modificó") — no por falta de memoria, sino porque el código cambia entre tareas (Abraham/Antigravity/otros commits). Si alguna vez es un chat nuevo, **Abraham lo avisará**; solo entonces el prompt se hace autocontenido.

**Para brasa, la línea de "Reglas:" suele incluir:**
- `tsc --noEmit` + `npm run build` + `npm run db:test` en verde (es nuestro stack; SunSave usa `tsc --strict` + `lint`).
- Si toca **dinero/inventario**: escritura solo vía función `SECURITY DEFINER` revocando el grant directo (regla de `AGENTS.md`), y su prueba negativa en `rls_isolation.sql`.
- Responsive: patrón `<style>` + media query, **nunca** prefijos `sm:`/`md:`/`lg:` (no se generan en este proyecto). Touch targets ≥44px en controles operativos.
- **Verificación (presupuesto, 7-jul):** la corrección se prueba con **tests** (`db:test`/aserciones de dinero, inventario, idempotencia y rol); las **capturas de pantalla solo confirman render y camino feliz, ≤5 por feature**; la matriz rol × claro/oscuro × responsive se verifica **leyendo el componente**, no fotografiando cada combinación. No hace falta detallar esto en cada prompt: Code aplica por default el **"Protocolo de verificación" de `AGENTS.md`**. Solo escríbelo si esta feature necesita **más o menos** que el default (p. ej. "verifica también el flujo offline en navegador", o "sin navegador, solo tests").
- **graphify:** `graphify query` para ubicar el código antes de tocarlo, y **`graphify update .` al terminar** (mantiene el grafo fresco, AST-only, sin costo de API). Regla del `CLAUDE.md`.
- Commit a la rama del sprint/PR; **no push/merge a `main` sin el OK de Abraham** (deploy automático a producción).

---

## 2. Modelo · nivel — qué elegir por tarea

Dos perillas distintas, **siempre se eligen las dos**: el **modelo** (capacidad base) y el **nivel** (cuánto piensa). Regla base: **empezar barato y escalar solo si la tarea lo pide.** (De la convención doc 21 de SunSave.)

### Los modelos (lineup actual)
- **Haiku 4.5** — el más barato/rápido. Solo tareas triviales.
- **Sonnet 5** — el balance. Rápido, barato, muy bueno para código. **Default para casi todo.**
- **Opus 4.8** — más capaz que Sonnet para razonamiento/arquitectura.
- **Fable 5** — el más potente y **el más caro** (~$10/$50 por millón de tokens in/out). Trabajos ambiciosos, autónomos, de varios pasos.

### Los niveles de esfuerzo (Claude Code muestra 6 en el selector)

| Nivel (UI) | Equivale a | Para qué |
|---|---|---|
| **Bajo** | low | Respuestas cortas, rápidas, baratas. Trivial. |
| **Medio** | medium | Cost-sensitive; conversar/planear/redactar. |
| **Alto** | high | **Mínimo** para trabajo que exige inteligencia. Default. |
| **Extra** | xhigh | **Recomendado para código/tareas agénticas.** Planeación multi-paso, razonamiento profundo. |
| **Max** | max | Máxima capacidad, sin límite de tokens. Puede costar **10×+**. Solo cuando de verdad lo amerita. |
| **Ultracode** | xhigh + subagentes | Extra **+ permiso para lanzar workflows multi-agente**. Trabajos enormes y autónomos. Quema muchísimos tokens. |

### Tabla: tarea → **modelo · nivel**

| Tipo de tarea | Recomendación |
|---|---|
| Conversar, decidir, planear, redactar (sin código) | **Sonnet 5 · Medio** |
| Git/PR/deploy y verificación (sin código nuevo) | **Sonnet 5 · Alto** |
| Edición chica de código (1 archivo, 1 query, fix simple) | **Sonnet 5 · Alto** |
| Módulo delicado pero acotado (validaciones, visión, un componente) | **Sonnet 5 · Extra** |
| Feature grande o **algo que toca dinero/inventario** (RPC, migración, candado de seguridad) | **Opus 4.8 · Extra** (o Max si lo amerita) |
| Build enorme de una sentada (migración + RPC + UI + pruebas end-to-end), refactor amplio, auditoría | **Fable 5 · Max** |
| Trabajo autónomo de horas con subagentes | **Fable 5 · Ultracode** |

### Reglas de oro
1. **Empieza barato, escala solo si hace falta.** Para código, el piso sensato es **Alto**; sube a **Extra** cuando la tarea es delicada.
2. **Todo lo que toca dinero/inventario sube un escalón de cautela** → mínimo **Opus 4.8 · Extra**, aunque el diff sea chico (el riesgo está en la lógica).
3. **Max y Ultracode cuestan mucho.** Resérvalos para lo grande y autónomo.
4. **Modelo y nivel son perillas distintas** — siempre se eligen las dos.

---

## 3. Ejemplo real (referencia de estilo)

Prompt canónico del Cowork de SunSave (para calibrar tono y largo):

```
Modelo + nivel: Sonnet 5 · Extra
"Crea `src/lib/cfeVision.ts` (Fase 1 del bot). Primero lee `docs/17` (§1.1 y §1.2),
`docs/19` (Fase 1 y Fase B) y `docs/20` (§4, técnico CFE).
Qué debe hacer:
1. Una función que recibe imagen o PDF del recibo CFE y llama a la API de Claude
   (visión) vía `fetch` — sin SDK de Node; corre en browser y en Deno edge.
2. Devuelve el mismo tipo `ParsedCFEData` de `src/admin/lib/cfeParser.ts`. No dupliques
   el tipo: extráelo a `src/lib/cfeTypes.ts`. Agrega `billingPeriodDays`, `dailyConsumptionKwh`
   (promedio del historial), y flag de confianza por campo (null si ilegible, nunca inventes).
3. Sanity checks antes de devolver: tarifa ∈ catálogo CFE; kWh coherente con el periodo…
4. Pruébalo contra los PDFs de `recibos-cfe/` y compara vs `cfeParser.ts`.
Reglas: código puro y portátil (browser + Deno), una sola fuente de verdad, sin scratch en
el repo, `tsc --strict` + `npm run lint` OK. Commit a la rama del PR #12. No push a `main` sin mi OK."
```

Nota cómo: modelo·nivel arriba · acción + "primero lee" · numerada concreta · "Reglas:" en una línea · directo a Code · sin encabezados de campos.

---

## Documentos relacionados
- [Modelo_de_Trabajo.md](Modelo_de_Trabajo.md) — roles, colaboración y handoffs del equipo (§3 = tabla de handoffs).
- [../_meta/ESTADO_DEL_PROYECTO.md](../_meta/ESTADO_DEL_PROYECTO.md) — estado vivo; la bitácora registra qué prompts se ejecutaron.
- [../06-entrega/Backlog_Piloto_Comercio.md](../06-entrega/Backlog_Piloto_Comercio.md) — el backlog que alimenta los prompts (épicas → sprints → DoD).
- `AGENTS.md` (raíz del repo) — patrones técnicos que Code debe respetar (incluida la regla de dinero/existencias).
