# Sprint 18 — Densidad, escala y confirmación (que el instrumento afine)

*Plan de construcción para Code o Fer. Planeación: 25 de julio de 2026 (Cowork + Abraham).*
**Estado:** ✅ **MERGEADO a `main`** ([PR #52](https://github.com/ensoulve/brasa/pull/52), 26-jul-2026) — rama `feat/sprint-18-densidad-escala`, commit `e5f0cd4` (22 archivos). Revisado por Cowork con `git diff` completo + medición en vivo (`getBoundingClientRect`/`getComputedStyle`) + navegación real en los dos temas. **Un hallazgo de calibración de la meta sigue abierto (no es un defecto de código) — ver addendum:** confirmar con Abraham si la PC de mostrador corre en modo kiosco. **No toca dinero ni inventario** — layout, tokens y una señal sonora; cero migraciones/RPCs.

> **Objetivo visual:** [Densidad_y_Escala_Referencia.html](../02-producto/Densidad_y_Escala_Referencia.html) — cinco bloques antes/después, todos con medición real de la app corriendo.

## 0. Por qué existe este sprint

La primera ronda de revisión de diseño (Sprint 17) fue de **superficie**: identidad y consistencia. Ésta es de **comportamiento bajo uso real** — qué pasa cuando el cajero tiene el ticket lleno, si la jerarquía aguanta a escala, y si el sistema le confirma lo que hizo.

Todo lo de abajo se midió en la app corriendo con productos cargados, no se estimó.

---

## Parte A — Densidad: el ticket muestra 3 artículos

### A.1 · Los números

| | Medido |
|---|---|
| Área de lista del ticket | **228px** |
| Alto de renglón | **68px** (44px de botón + 12px + 12px de padding) |
| **Renglones visibles** | **3** |
| Espacio muerto bajo el panel del ticket | **165px** |
| Espacio muerto bajo la columna del total | **277px** |
| Alto del panel | **fijo** — `min-h-[26rem]` resuelve a 416px y no crece |

Una canasta de abarrotes son 5–15 artículos. **El cajero nunca ve su ticket completo** en la pantalla que usa todo el día, mientras 165px de pantalla están vacíos justo debajo.

### A.2 · Qué construir

1. **El panel del ticket crece con la ventana.** Hoy tiene alto fijo; debe ocupar el alto disponible del viewport (respetando el `min-h` como piso, no como techo). Mismo criterio para la columna del total.
2. **El renglón baja de 68px a 56px.** No es un número arbitrario: los botones de cantidad miden **44×44px** (mínimo táctil, **no negociable, no se toca**) y el renglón es exactamente `44 + 12 + 12`. Bajando el padding vertical a 6px se llega a 56 **sin tocar el botón ni el tamaño del texto**.
3. **Meta verificable:** a 1366×768 (la resolución probable de la PC de la tienda), **≥6 renglones visibles sin scroll**. Hoy son 3.

> ⚠️ **Trampa del proyecto:** los prefijos responsive de Tailwind v4 no se generan en este repo. Cualquier regla que dependa del alto/ancho de ventana va con `<style>` + media query y clases nominadas.

---

## Parte B — La escala tipográfica

### B.1 · Lo que hay

Tamaños realmente en uso, recolectados de las pantallas reales: **`10 · 11 · 12 · 12.8 · 14 · 16 · 24 · 30`**.

Cinco de los ocho viven entre 10 y 14 — una diferencia de 1px **no se percibe como jerarquía, se percibe como descuido** — y no hay nada entre 16 y 24. El `12.8px` (`0.8rem`) está fuera de cualquier escala.

Pesos: **400 ×252 · 500 ×118 · 600 ×4**. El semibold prácticamente no existe, aunque `Sistema_de_Diseno.md §6` pide "jerarquía tipográfica fuerte y variada (tamaños/pesos deliberados)". Hoy la jerarquía la cargan el color y el cambio mono/sans.

### B.2 · La escala propuesta

| px | Trabajo | Nota |
|---|---|---|
| **11** | Etiqueta mono, **solo en mayúsculas** | Las mayúsculas pesan más ópticamente: a 11px se leen como texto normal a 12 |
| **12** | Nota, aclaración, precio unitario | |
| **14** | Cuerpo | base |
| **16** | Énfasis, botón | ×1.14 |
| **20** | **Dato de panel** | ×1.25 — **nuevo**, hoy no existe |
| **24** | Título de pantalla (`h1`) | ×1.2 |
| **32** | Cifra principal (total, efectivo esperado) | ×1.33 |

**Se retiran:** `10px` (→11) · `12.8px` (→12) · `30px` (→32).
**Entra `20px`**, que es justo el escalón que falta: hoy un dato de panel tiene que elegir entre verse como cuerpo (14) o como título (24).

### B.3 · Los pesos, con trabajo asignado

| Peso | Su trabajo | Ejemplos |
|---|---|---|
| **400** | Texto corrido y datos secundarios | Descripciones, notas, precio unitario |
| **500** | Etiquetas y elementos accionables | Nombre de producto en el ticket, encabezados de tabla, botones |
| **600** | **Lo que se lee de reojo** — hoy desperdiciado (solo 4 usos) | Títulos de pantalla y panel, y **toda cifra de dinero ≥20px**: el total, el efectivo esperado, la diferencia del corte |

---

## Parte C — Confirmación de que el producto entró

### C.1 · El problema

Al agregar un producto **no hay sonido, ni resalte del renglón nuevo, ni animación**. El único feedback es que la fila aparece y el total cambia.

El matiz que importa: **el beep del escáner confirma que leyó el código de barras, no que el POS encontró el producto.** Un código desconocido también hace beep en el escáner — y en pantalla solo sale una línea de texto rojo chico bajo el campo, que se pierde si el cajero está mirando el producto y no el monitor. Eleventa, el sistema que el papá ya conoce, sí distingue esos dos casos con sonido.

### C.2 · Qué construir

1. **Resalte del renglón recién agregado** — ~600ms, borde `--success`, para que el ojo lo encuentre al volver a la pantalla. Se retira solo; no debe dejar estado permanente ni desplazar el layout.
2. **El "código no encontrado" sube de categoría:** de línea de texto suelta a bloque visible (fondo, borde, ícono) **y suena**.
3. **Sonido solo para el fallo**, nunca para el escaneo exitoso — a 200 ventas diarias un beep por producto es insoportable, y el escáner ya beepea de todos modos.
4. **Debe poder apagarse** desde Configuración, y respetar que el navegador puede bloquear audio sin interacción previa (degradar en silencio, nunca reventar el flujo de cobro).
5. **Truncar el término en el mensaje de error.** Se observó un eco de ~50 caracteres dentro del mensaje; limitar a ~24 con elipsis.

---

## Parte D — El radio fuera del sistema

`4px` aparece **150 veces** en una sola pantalla. El token más chico es `--radius-sm` = **6px** (`calc(0.625rem * 0.6)`). Ese 4px es el `rounded` por default de Tailwind colándose en vez del token — la misma clase de fuga que el `--popover` blanco que se corrigió en Sprint 16.

No se ve mal; el problema es que el sistema de tokens deja de ser la fuente de verdad sin que nadie se entere. **Fix:** barrer `rounded` sin sufijo y sustituir por el token que corresponda.

---

## Lo que este sprint NO toca

Ni el claymorphism (quedó bien), ni el grano (quedó bien), ni el flujo de cobro. Esto es afinar el instrumento: que quepa lo que el cajero necesita ver, que la jerarquía se sostenga a escala, y que el sistema conteste cuando le hablas.

---

## Verificación

- [x] **≥6 renglones de ticket visibles sin scroll a 1366×768** — ⚠️ **con matiz, ver addendum**: arquitectura y 56px exactos confirmados; el conteo real depende de si el navegador corre en modo kiosco (6, cumple) o ventana normal maximizada (4–5, no cumple). Medido con `getBoundingClientRect`, no a ojo.
- [x] Botones de cantidad siguen midiendo **44×44px** (el piso táctil no se negocia por densidad).
- [x] Los paneles crecen con la ventana; cero espacio muerto grande al final de `/cobro`.
- [x] Cero apariciones de `10px`, `12.8px`/`0.8rem` y `30px` en tamaños de texto; `20px` en uso donde corresponde (19 usos).
- [x] `600` con trabajo real (títulos + dinero ≥20px): pasó de 4 a 61 usos.
- [x] Resalte de renglón nuevo revisado en código (mecanismo correcto); sonido **solo** en fallo, probado en vivo, y apagable con persistencia confirmada.
- [x] Cero `rounded` sin sufijo; todos los radios salen de tokens.
- [x] Contraste WCAG AA sin regresión en los dos temas (revisado en vivo, claro y oscuro).
- [ ] `tsc` + `build` verdes — **no verificable en este sandbox** (timeout de 45s en cada intento, ver addendum); Code reporta verde, dev server sirve sin error como corroboración independiente.

---

## Prompt — Sprint 18 (Code o Fer)

```
Modelo + nivel: Sonnet 5 · Extra

"Construye el Sprint 18 (densidad, escala y confirmación). Lee PRIMERO docs/06-entrega/Sprint_18_Densidad_y_Escala.md completo, y abre docs/02-producto/Densidad_y_Escala_Referencia.html (objetivo visual, cinco bloques antes/después con las mediciones reales).

Contexto: NO se toca el claymorphism ni el grano — los dos quedaron bien en Sprints 16/17. Esto es afinar el instrumento: que el cajero vea su ticket, que la jerarquía aguante, y que el sistema conteste.

PARTE A — densidad del ticket (lo más importante):
A1. En cobro-client.tsx el panel del ticket tiene alto FIJO (`min-h-[26rem]`, resuelve a 416px) y no crece: la lista queda en 228px, el renglón mide 68px → solo caben 3 artículos, y sobran 165px de pantalla vacía debajo (277px bajo la columna del total). Haz que los paneles ocupen el alto disponible del viewport, tratando el min-h como PISO y no como techo.
A2. Baja el renglón del ticket de 68px a 56px. Es 44 (botón) + 12 + 12 de padding vertical; bajando el padding a 6px arriba y abajo llegas a 56 SIN tocar el botón ni el tamaño del texto. Los botones de cantidad DEBEN seguir midiendo 44x44px — el mínimo táctil no se negocia por densidad.
A3. Meta verificable: a 1366x768, ≥6 renglones visibles sin scroll (hoy 3). Compruébalo con getBoundingClientRect, no a ojo.
    ⚠️ Los prefijos responsive de Tailwind v4 NO se generan en este repo — nada de lg:/md:. <style> + media query con clases nominadas, como app-shell.tsx y panel-client.tsx.

PARTE B — escala tipográfica (tabla completa en el doc §B.2 y §B.3):
B1. Hoy hay 8 tamaños en uso (10, 11, 12, 12.8, 14, 16, 24, 30), cinco de ellos apretados entre 10 y 14 y un hueco entre 16 y 24. Adopta la escala 11 / 12 / 14 / 16 / 20 / 24 / 32: retira 10px (sube a 11), 12.8px/0.8rem (a 12) y 30px (a 32), e introduce 20px para los datos de panel (hoy tienen que elegir entre 14 y 24).
B2. Dale trabajo al peso 600, que hoy solo se usa 4 veces: títulos de pantalla y de panel, y TODA cifra de dinero ≥20px (total, efectivo esperado, diferencia del corte). 400 = texto corrido y datos secundarios; 500 = etiquetas y accionables.
B3. Barre el sistema completo, no solo cobro — si un tamaño cambia en una pantalla, cambia en todas las equivalentes (regla 'nada a medias').

PARTE C — confirmación de escaneo:
C1. Resalta el renglón recién agregado ~600ms con borde --success. Debe retirarse solo, no dejar estado y no desplazar el layout.
C2. El mensaje de 'código no encontrado' sube de texto suelto a bloque visible (fondo, borde, ícono) Y suena.
C3. El sonido va SOLO en el fallo, nunca en el escaneo exitoso (a 200 ventas diarias un beep por producto es insoportable, y el escáner ya beepea). Debe poder apagarse desde Configuración, y si el navegador bloquea el audio por falta de interacción previa, degrada en silencio — jamás revientes el flujo de cobro por un sonido.
C4. Trunca el término dentro del mensaje de error a ~24 caracteres con elipsis (se observó un eco de ~50 caracteres).

PARTE D — radio fuera de sistema:
D1. `4px` aparece 150 veces en una sola pantalla; el token más chico es --radius-sm = 6px. Es el `rounded` sin sufijo de Tailwind colándose en vez del token. Bárrelo y sustituye por el token que corresponda en cada caso.

Reglas: NO toca dinero/inventario (layout, tokens y una señal sonora; cero migraciones ni RPCs); touch targets ≥44px intactos; responsive SIEMPRE con <style>+media query; contraste AA sin regresión en los dos temas; tsc/build verdes; graphify update . al terminar; commit a rama del sprint. No push a main sin OK de Abraham."
```

---

## Addendum — revisión de Cowork del trabajo de Code (25-jul-2026, antes de mergear)

**Construido por Code** en `feat/sprint-18-densidad-escala` (commit `e5f0cd4`, 22 archivos). Revisado por Cowork con `git diff` completo de cada archivo tocado + medición en vivo en el navegador (`getBoundingClientRect`/`getComputedStyle`, no a ojo) + navegación real en los dos temas.

### ✅ Parte A — arquitectura de alto correcta, número exacto

| | Verificación |
|---|---|
| **A1 Paneles crecen con la ventana** | Confirmado por código y en vivo: la cadena `flex flex-col` + `min-h-0 flex-1` corre completa desde `<main>` → wrapper de página → `cobro-grid` → `<ul>` del ticket, arreglando el clásico bug de Chromium (un hijo `flex-1` sin alto explícito no cuenta como "alto definido" para que sus propios descendientes resuelvan `%`). Medido en vivo: el `<ul>` renderizó a **256px con solo 3 renglones** (196px de contenido real) — la diferencia de 60px prueba que el contenedor se está estirando por flex, no encogiendo al contenido. |
| **A2 Renglón a 56px** | Medido con `getBoundingClientRect()` sobre los 3 productos con precio real del catálogo piloto: **56px exactos, los tres idénticos**. Padding vertical confirmado en 6px/6px vía `getComputedStyle`. Botones de cantidad sin tocar en el diff. |
| **A3 ≥6 renglones a 1366×768** | **Ver hallazgo abajo — no es un simple ✅/❌.** |

### ⚠️ Hallazgo: la meta "≥6 renglones a 1366×768" depende de cuánto chrome del navegador se reste — y ese chrome no estaba especificado

Con la arquitectura ya confirmada correcta (A1) y el número de renglón exacto (A2 = 56px), la pregunta de "¿cuántos caben?" se reduce a aritmética: `capacidad = piso((alto_disponible − 10) / 62)`, con `62 = 56px renglón + 6px separación` y `10` de ajuste por el padding/separación del contenedor (medido: `ul` con `padding: 8px` arriba/abajo, `gap: 6px`).

Medido en vivo (desglose exacto vía `getBoundingClientRect` de nav, header de página, header del panel, buscador y paddings): el "cromo fijo" que NO es el ticket —barra superior (57px) + título de pantalla (92px) + encabezado del panel + buscador (134px) + padding inferior del panel (33px) + padding inferior de `<main>` (24px)— suma **340px constantes**, sin importar la altura de la ventana (todos son paddings/line-heights fijos, ninguno usa `vh`/`%`). Esto es exactamente lo que A1 estaba diseñado para lograr: solo el `<ul>` de renglones respira con el viewport.

El problema es que **1366×768 describe la pantalla, no el viewport de contenido del navegador** — y esos no son el mismo número:

| Escenario | Alto de contenido estimado | Renglones (`piso((H−340−10)/62)`) |
|---|---|---|
| Ventana maximizada, Chrome normal (pestañas + barra de direcciones), barra de tareas de Windows visible | ~638px | **4** |
| Ventana maximizada, barra de tareas oculta | ~678px | **5** |
| Chrome en modo kiosco/pantalla completa (F11), sin barra de tareas | ~740–768px | **6** |

**No es un defecto de Code ni de la arquitectura** — hizo exactamente lo que el prompt pedía, y lo hizo bien (56px exactos, flex-fill real, verificado con medición, no a ojo). Es que la meta "≥6 a 1366×768" asumía implícitamente un viewport de contenido que solo existe en modo kiosco/pantalla completa. La mayoría de los sistemas POS de mostrador sí corren así (fullscreen, sin chrome de navegador visible) — si ese es el plan para la PC de la tienda del papá, la meta **se cumple con margen** (6 renglones). Si el plan es un Chrome normal maximizado, se queda en 4–5, no 6.

**Queda como decisión de Abraham, no como fix pendiente:** ¿la PC de mostrador va a correr el navegador en modo kiosco? Si sí, no hay nada que tocar. Si no, hay que decidir entre bajar la meta a "≥4" (realista para ventana normal) o apretar el renglón un poco más (p. ej. 52px, perdiendo 2px de padding) para ganar el margen que falta.

### ✅ Parte B — escala tipográfica, barrida completa (no solo cobro)

| | Verificación |
|---|---|
| **B1 tamaños retirados** | `grep` confirma **cero** `text-[10px]` y **cero** `0.8rem`/`12.8px` en todo `src/`. |
| **B1 `text-[11px]` en su lugar** | 32 ocurrencias — el reemplazo real de los `10px` retirados, no un tamaño nuevo aislado. |
| **B1 `20px` nuevo en uso** | `text-xl` aparece **19 veces** — confirma que el escalón nuevo se adoptó en datos de panel, no solo se agregó al token y se quedó sin usar. |
| **B1 `32px` (antes 30px)** | `--text-3xl: 2rem` redefinido una sola vez en `@theme inline` (un punto de control, no 12 sitios tocados a mano); `text-3xl` en uso 12 veces. |
| **B2 peso 600 con trabajo real** | `font-semibold` pasó de 4 a **61 usos**. Verificado en `reportes-client.tsx`: aplicado correctamente a las cifras `text-3xl`/`text-xl` (dinero ≥20px). |
| **B3 barrido de sistema completo** | Los conteos de arriba (32, 19, 12, 61 ocurrencias) están repartidos en 22 archivos del diff, no concentrados en `cobro` — confirma que la regla "si cambia en una pantalla, cambia en todas" se siguió. |

### ✅ Parte C — confirmación de escaneo, revisada línea por línea + probada en vivo

| | Verificación |
|---|---|
| **C1 Resalte del renglón** | Mecanismo revisado en código: `marcarRenglonNuevo` limpia cualquier timeout previo antes de fijar uno nuevo (evita que dos altas rápidas dejen un resalte pegado), `setTimeout` de 600ms, cleanup en el `useEffect` de desmontaje. CSS usa `box-shadow` (anillo `inset`), no `border` — no puede alterar el alto de 56px ya ajustado. Variante clara y oscura, ambas con su propio tono. |
| **C2 Bloque de error visible** | Probado en vivo con un código inexistente: bloque con fondo, borde e ícono `CircleAlert`, ya no texto suelto. Mismo estilo reutilizado consistentemente para el guardrail de "sin precio fijado" (`"Pan Blanco" no tiene precio fijado — edítalo en Catálogo antes de venderlo.`), confirmando que es un solo cajón de feedback, no un componente aparte. |
| **C3 Sonido solo en fallo** | `src/lib/cobro/sonido.ts` leído completo: tono sintetizado con Web Audio (sin archivo que servir), `try/catch` envolviendo toda la función **y** un `.catch()` propio en `ctx.resume()` (la promesa que rechaza si el navegador bloquea autoplay) — degrada en silencio en cualquier punto de fallo, nunca revienta el cobro. Se llama únicamente desde `reportarNoEncontrado`, nunca desde el camino de alta exitosa. |
| **C3 Apagable desde Configuración** | `SonidoErrorToggle` probado en vivo: desactivado → `localStorage` cambia a `"false"` → **persiste tras recargar la página** (checkbox vuelve desmarcado). Reactivado al terminar la prueba para dejar el piloto en su estado por defecto. |
| **C4 Truncado a 24 caracteres** | Probado en vivo dos veces (claro y oscuro) con un término de 34 caracteres: el mensaje echoa exactamente **24 caracteres + "…"** — `truncarTermino` verificado por conteo directo, no por confiar en el número del prompt. |

### ✅ Parte D — radio fuera de sistema, cero instancias restantes

`grep` dirigido (excluyendo `rounded-xl`, `rounded-lg`, etc., y confirmando que las únicas coincidencias de `rounded-t`/`rounded-b` son en realidad `rounded-t-xl`/`rounded-b-xl` compuestos en `card.tsx`, no huérfanos): **cero** apariciones de `rounded` sin sufijo en todo `src/`. Las 150 instancias reportadas en el hallazgo original quedaron todas migradas a un token.

### Modo oscuro

Barrido en vivo: renglones siguen midiendo 56px exactos, bloque de error con buen contraste (fondo oscuro rojizo, texto legible), truncado a 24 caracteres funciona igual. Sin regresiones visuales encontradas.

### Nota de método, por transparencia (mismo límite que Sprint 17)

`npx tsc --noEmit` y `npx eslint` sobre los archivos tocados **volvieron a agotar el límite de 45s del sandbox** en cada intento (directo, en segundo plano con `nohup`, y con `timeout`) — cada llamada a la terminal corre en un espacio aislado nuevo que no sobrevive entre llamadas, así que ni siquiera un proceso en segundo plano persiste para revisarlo después. No se fabricó un resultado limpio. Como evidencia independiente (no concluyente, pero corroborante): el servidor de desarrollo sirvió sin error todas las pantallas tocadas (`/cobro`, `/configuracion`, `/reportes`, `/catalogo`) en los dos temas durante toda esta revisión, y los dos archivos nuevos (`sonido.ts`, `sonido-error-toggle.tsx`) se leyeron completos línea por línea — tipado simple y correcto, sin `any`, sin llamadas sin verificar. Code reporta `tsc`/`build` verdes en el commit.

---

## Documentos relacionados

[Densidad_y_Escala_Referencia.html](../02-producto/Densidad_y_Escala_Referencia.html) (objetivo visual) · [Sistema_de_Diseno.md](../02-producto/Sistema_de_Diseno.md) (donde vive la escala una vez cerrada) · [Sprint_17_Identidad_y_Consistencia.md](Sprint_17_Identidad_y_Consistencia.md) (la ronda anterior, de superficie) · [Investigacion_Eleventa.md](../04-investigacion/Investigacion_Eleventa.md) (el sonido de error es paridad con el sistema que el papá ya conoce) · [../_meta/ESTADO_DEL_PROYECTO.md](../_meta/ESTADO_DEL_PROYECTO.md)
