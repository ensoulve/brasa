# Sprint 17 — Identidad y consistencia (el grano + limpieza de oficio)

*Plan de construcción para Code o Fer. Planeación: 25 de julio de 2026 (Cowork + Abraham).*
**Estado:** ✅ **MERGEADO a `main`** ([PR #51](https://github.com/ensoulve/brasa/pull/51), 25-jul-2026) — rama `feat/sprint-17-identidad-consistencia`, 4 commits (`e2130b7` sprint · `6ca098d` grano corregido · `7808fa9` /turno alineado · `7d0b125` botón). Revisado por Cowork con `git diff` + medición de contraste propia + navegación real en los dos temas. **No toca dinero ni inventario** — es CSS/componentes/tokens, cero migraciones/RPCs. Depende del cierre de Sprint 16 (clay completo, mergeado — [PR #49](https://github.com/ensoulve/brasa/pull/49)/[#50](https://github.com/ensoulve/brasa/pull/50)).

> **Objetivo visual (apruébalo antes de construir):** [Identidad_y_Consistencia_Referencia.html](../02-producto/Identidad_y_Consistencia_Referencia.html) — seis bloques antes/después lado a lado. **Aprobado por Abraham el 25-jul-2026.**

## 0. Por qué existe este sprint

Terminado el Sprint 16, Abraham preguntó si al diseño le seguía faltando algo. Cowork hizo una revisión pantalla por pantalla **en la app real corriendo** (no en el mockup, no leyendo código) y encontró que el sistema no se ve "sencillo" por falta de sombra — el clay ya quedó donde debía. Le faltan dos cosas distintas:

1. **Identidad.** El **grano** está documentado desde el 25-jun en [Sistema_de_Diseno.md](../02-producto/Sistema_de_Diseno.md) ("textura real: grano sutil para calidez tipo papel/brasa — eso da vida sin glow") y [Anti_Look_IA.md](../02-producto/Anti_Look_IA.md) lo lista **literalmente como el reemplazo del glow** en su tabla de sustituciones. Búsqueda en el código: **0 apariciones.** Es la única capa de identidad de marca que quedó sin construir, en dos sprints seguidos de rediseño.
2. **Consistencia.** Hay tres errores objetivos de layout/patrón y dos inconsistencias de sistema (tipografía y color semántico) que se acumularon sprint tras sprint sin que nadie las mirara juntas.

**Nada de esto es "más claymorphism".** No se sube sombra, no se meten gradientes, no se agregan animaciones. Es oficio: alinear, unificar, y darle a la marca la textura que su propia documentación pide desde junio.

---

## Parte A — Errores objetivos (no son gusto, son bugs)

### A.1 · El Panel está desalineado con su propio título

Medido en la app real con `getBoundingClientRect()`:

| | Borde izquierdo | Ancho |
|---|---|---|
| `<h1>` "Hoy" | **x = 152** | 1216px |
| Tarjetas (`panel-client.tsx:86`) | **x = 472** | 576px |

El contenedor es `mx-auto flex w-full max-w-xl flex-col gap-4` — centrado y angosto — dentro de un `<main>` que es `max-w-7xl`. Resultado: **320px de desfase** entre el título y su contenido, y el tablero principal del negocio es una columna de 576px en una pantalla de 1536 (~950px muertos).

**Regla a aplicar en todo el sistema:** *el `h1` y su contenido comparten el mismo contenedor de ancho.* Si una pantalla decide ser angosta, el título también es angosto; si el título es de ancho completo, el contenido también.

- **`panel/_components/panel-client.tsx`** → quitar `mx-auto max-w-xl`, ir a **rejilla de ancho completo** (Reportes ya resuelve exactamente este problema — copiar ese patrón, no inventar uno nuevo). Aprovechar el espacio recuperado para que las tarjetas se acomoden en 2 columnas en pantalla ancha (ver el mockup, bloque 1).
- **Mismo desfase, mismo fix** en las vistas de detalle que también centran contenido angosto bajo un `h1` ancho: `clientes/[id]/_components/estado-cuenta-client.tsx:244`, `proveedores/[id]/_components/proveedor-detalle-client.tsx:212`, `ventas/_components/ventas-client.tsx:273`. En estas **sí es defendible una columna angosta** (son pantallas de lectura) — pero entonces el `h1` debe ir en el mismo ancho, no de lado a lado. Elige por pantalla y deja los dos bordes alineados.

> ⚠️ **Trampa del proyecto:** los prefijos responsive de Tailwind v4 (`sm:` `md:` `lg:`) **no se generan en este repo** — un `lg:grid-cols-2` deja el elemento roto en silencio. Toda rejilla responsive va con `<style>` + media query y clases nominadas. Ver `src/components/app-shell.tsx` y [Sistema_de_Diseno.md §10](../02-producto/Sistema_de_Diseno.md).

### A.2 · Hay dos idiomas de estado vacío conviviendo

`EstadoVacio` (insignia clay + ícono + mensaje) se usa en **7 pantallas**. Pero `ventas/_components/ventas-client.tsx:581` tiene el suyo propio:

```
<p className="rounded-xl border border-dashed border-border px-4 py-10 text-center text-sm text-muted-foreground">
```

Sin ícono, sin componente, y con **`border-dashed`** — que en herramientas de diseño es la convención de *placeholder*, o sea se lee como algo a medio hacer. **Fix:** usar `EstadoVacio` como las otras 7. Es el único `border-dashed` del repo; después de este cambio no debe quedar ninguno.

### A.3 · El error de búsqueda sale a ~700px de donde lo causaste

Escribiendo algo inexistente en el buscador de Cobro (panel izquierdo), el mensaje *"No se encontró … en el catálogo"* aparece **bajo el total, en el panel derecho**. El cajero mira el campo donde escribió; el sistema le contesta en diagonal al otro lado de la pantalla. En mostrador con prisa, ese error no se ve.

**Fix:** el mensaje de "no se encontró / código no existe" se muestra **inmediatamente debajo del campo de búsqueda**, con el campo marcado en `--destructive`. Los errores que sí pertenecen al cobro (fallo de RPC, límite de crédito, etc.) se quedan donde están — solo se mueve el feedback de búsqueda, que es el que tiene su causa en el otro panel.

---

## Parte B — Identidad: construir el grano

### B.1 · La receta

Una sola utilidad `.grano` en `@layer components` de `src/app/globals.css` — mismo criterio que las 5 recetas clay: **un solo lugar donde ajustarla.**

```css
.grano { position: relative; }
.grano::after {
  content: '';
  position: absolute;
  inset: 0;
  pointer-events: none;          /* NO debe bloquear clics — crítico */
  border-radius: inherit;         /* no se sale de los paneles redondeados */
  background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.82' numOctaves='4' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='160' height='160' filter='url(%23n)'/%3E%3C/svg%3E");
  opacity: .085;
  mix-blend-mode: multiply;       /* claro: oscurece apenas, da "papel" */
}
```

**Modo oscuro:** `multiply` sobre un fondo casi negro es invisible. El oscuro necesita el blend invertido y menos opacidad:

```css
.dark .grano::after {
  opacity: .05;
  mix-blend-mode: overlay;        /* verificar contra soft-light y quedarse con el que se vea mejor */
}
```

> Los valores del claro están probados visualmente en el mockup aprobado. Los del oscuro son un punto de partida derivado — **ábrelos en modo oscuro real y ajústalos a ojo** (mismo permiso explícito que se dio con las sombras clay). Si `overlay` se ve sucio, prueba `soft-light`.

### B.2 · Dónde se aplica

1. **El fondo de la aplicación** — es la superficie más grande y donde el "papel" más se lee. En `app-shell.tsx` (el contenedor raíz de las pantallas de `(app)`), no en `<body>` global.
2. **Los paneles `.clay-panel`** — grano sutil también dentro de la tarjeta, para que no se sienta que el papel se acaba en el borde del panel.

**Dónde NO se aplica, en ningún caso:**
- El **ticket impreso** (`--paper`, `recibo-termico.tsx`) — es una constante de impresión, no una superficie de UI. El grano en papel térmico no existe y solo ensucia el render.
- **Dropdowns, modales y toasts** — son flotantes chicos y de vida corta; el grano ahí es ruido sin beneficio.

### B.3 · Lo que hay que verificar sí o sí

- **Contraste WCAG AA en los dos temas, después de aplicar el grano.** Un overlay a 8.5% multiply sobre texto ya oscuro cambia poco, pero **cambia** — hay que re-verificar, no asumir. Si algún par texto/fondo cae por debajo de AA, baja la opacidad del grano antes que tocar el color del texto.
- **`pointer-events: none` funcionando de verdad** — clic en botones, inputs y renglones dentro de una superficie con grano. Si el grano come un clic, es un bug de bloqueo total.
- **Rendimiento:** es un data-URI de 160×160 que se repite, sin peticiones de red. Si aun así se siente lento el scroll en la PC de la tienda (Windows 10, hardware modesto), dilo en el PR — es preferible bajar el alcance a solo el fondo que dejar el POS lento.

---

## Parte C — Consistencia de sistema

### C.1 · La mono-mayúscula perdió su trabajo

Está en **todo** lo chico: `TICKET`, `0 ARTÍCULOS`, `AGENTE CONECTADO`, `? AYUDA`, `CAJA 1`, `RESUMEN DEL PERIODO`, `FLUJO REAL DE CAJA — NO INCLUYE CRÉDITO`, `EXACTA: COSTO DEL MOMENTO DE LA VENTA`, `1 PRODUCTO CON EXISTENCIA SIN COSTO CAPTURADO`… Cuando todo grita, nada se oye.

**Regla nueva (a documentar en `Sistema_de_Diseno.md`):**
- **Mono-mayúscula = títulos de sección y datos tabulares/numéricos.** Nada más.
- **Notas al pie, aclaraciones y textos explicativos = texto normal chico** (`text-xs text-muted-foreground`, sentence case). Se leen mejor y dejan de competir con los títulos.

Además:
- **El *eyebrow* que repite el `h1` se retira.** Hoy Reportes dice `REPORTES` y justo debajo "Reportes"; Catálogo dice `CATÁLOGO` sobre "Catálogo de productos". Lo único que aporta información en ese renglón es el nombre del negocio — **el eyebrow se queda solo con eso** (`Tienda Piloto · Comercio`).
- **`1 CLIENTE` aparece dos veces en la misma pantalla** (pastilla arriba a la derecha y conteo abajo a la derecha). Se queda **una**: la de arriba, junto al título, que es donde se lee. Revisar si el mismo duplicado existe en Catálogo (`200 PRODUCTOS`) y Proveedores y aplicar el mismo criterio.

### C.2 · El ámbar hace dos trabajos a la vez

En Reportes, el mismo ámbar marca el **número destacado** ($18.50 por cobrar) y el **texto de advertencia** ("1 producto con existencia sin costo capturado"). Y el $564.00 de inventario va en negro mientras los otros dos van en ámbar, sin razón semántica.

Los tokens ya existen en `globals.css` y **no se están usando**: `--warning` (`#8a5a1e`), `--destructive` (`#b23b36`), `--success` (`#237a3c`), `--info` (`#2f66b0`).

**Regla nueva (a documentar en `Sistema_de_Diseno.md`):**

| Color | Trabajo | Ejemplos |
|---|---|---|
| **Ámbar** (`--amber-text`) | **Dinero.** Siempre, y solo. | Totales, saldos, valor de inventario, ganancia |
| **`--destructive`** | **Requiere acción / condición inválida** | Existencia negativa, sobregiro de límite de crédito, error de campo |
| **`--warning`** en **pastilla**, nunca texto suelto | **Aviso que no bloquea** | "1 sin costo capturado" |
| **`--muted-foreground`** | Nota informativa neutra | "Flujo real de caja — no incluye crédito" |

**Aplicación concreta:** los tres números grandes de Reportes (Ganancia, Inventario, Cuentas por cobrar) son dinero → **los tres en ámbar**, sin excepciones arbitrarias.

### C.3 · La existencia negativa no se ve (bug de producto, no solo visual)

En Catálogo, un producto con existencia **`-3`** se muestra exactamente igual que uno con `11`: mismo color, mismo peso. Una existencia negativa es un **error operativo real** (se vendió lo que no había, o falta capturar una compra) y hoy nadie lo va a notar entre 200 renglones.

**Fix:** existencia `< 0` en `--destructive`, con peso semibold y un ícono de alerta. Aplica en **todos** los lugares donde se muestre existencia — catálogo, detalle de producto, y cualquier reporte de inventario (regla "nada a medias": si un fix toca un campo, se revisan todos los equivalentes).

---

## Verificación

Sin dinero de por medio → verificación **visual + accesibilidad**:

- [ ] `tsc` + `build` verdes.
- [ ] **Contraste WCAG AA re-verificado en los dos temas después del grano** — es el riesgo real de este sprint, no es opcional.
- [ ] Clics no bloqueados en superficies con grano (botones, inputs, renglones).
- [ ] Panel, Reportes y las 3 vistas de detalle: `h1` y contenido con el **mismo borde izquierdo**, verificado a ojo y con `getBoundingClientRect()` si hay duda.
- [ ] Cero `border-dashed` en el repo.
- [ ] Revisión visual de Abraham contra `Identidad_y_Consistencia_Referencia.html`.
- [ ] Capturas **≤5 por pantalla tocada**, en los dos temas para las que cambien de color/grano.

---

## Prompt — Sprint 17 (Code o Fer)

```
Modelo + nivel: Sonnet 5 · Extra

"Construye el Sprint 17 (identidad y consistencia). Lee PRIMERO docs/06-entrega/Sprint_17_Identidad_y_Consistencia.md completo — tiene las recetas exactas y las reglas nuevas. El objetivo visual aprobado por Abraham es docs/02-producto/Identidad_y_Consistencia_Referencia.html (ábrelo, son seis bloques antes/después).

Contexto: esto NO es más claymorphism. El clay ya quedó bien en Sprint 16 y no se toca. Esto es oficio — alinear, unificar y construir el grano que Sistema_de_Diseno.md pide desde el 25-jun y que nunca se implementó (0 apariciones en el código).

PARTE A — errores objetivos:
A1. panel/_components/panel-client.tsx:86 tiene 'mx-auto flex w-full max-w-xl' dentro de un <main> max-w-7xl: el h1 arranca en x=152 y las tarjetas en x=472 (320px de desfase, medido en la app real). Quita el max-w-xl/mx-auto y ve a rejilla de ancho completo copiando el patrón que YA usa reportes-client.tsx. Regla general: el h1 y su contenido comparten el mismo contenedor de ancho. Aplica lo mismo (elige ancho por pantalla, pero deja los dos bordes alineados) en estado-cuenta-client.tsx:244, proveedor-detalle-client.tsx:212 y ventas-client.tsx:273.
    ⚠️ Los prefijos responsive de Tailwind v4 NO se generan en este repo — nada de lg:grid-cols-2. Usa <style> + media query con clases nominadas, como app-shell.tsx.
A2. ventas-client.tsx:581 es el único estado vacío que no usa el componente EstadoVacio (usa border-dashed y no tiene ícono). Cámbialo a EstadoVacio como las otras 7 pantallas. Al terminar no debe quedar NINGÚN border-dashed en el repo.
A3. En cobro-client.tsx, el mensaje de 'No se encontró X en el catálogo' se renderiza en el panel derecho (bajo el total), a ~700px del buscador que lo causó. Muévelo justo debajo del campo de búsqueda y marca el campo con --destructive. NO muevas los otros errores del cobro (RPC, límite de crédito) — esos sí pertenecen a ese panel.

PARTE B — el grano (la parte de identidad):
B1. Agrega UNA utilidad .grano en @layer components de globals.css, con la receta exacta del doc §B.1 (pseudo-elemento ::after, ruido SVG en data-URI, pointer-events:none, border-radius:inherit, opacity .085 + mix-blend-mode:multiply en claro).
B2. Modo oscuro: multiply es invisible sobre casi-negro. Usa el bloque .dark .grano::after del doc (opacity .05, mix-blend-mode:overlay) como punto de partida, ÁBRELO EN OSCURO REAL y ajústalo a ojo — si overlay se ve sucio prueba soft-light. Tienes permiso explícito para afinar los valores del oscuro (igual que con las sombras clay), no los del claro.
B3. Aplícalo al fondo de la app (contenedor raíz en app-shell.tsx, no <body> global) y a .clay-panel. NO lo apliques al ticket impreso (--paper / recibo-termico.tsx), ni a dropdowns/modales/toasts.
B4. VERIFICA: (a) contraste WCAG AA en los dos temas DESPUÉS del grano — si algo cae bajo AA, baja la opacidad del grano, nunca cambies el color del texto; (b) que pointer-events:none funcione — clic real en botones, inputs y renglones dentro de superficies con grano; (c) que el scroll no se sienta lento (la PC de la tienda es Windows 10 modesto) — si se siente, dilo en el PR y reduce el alcance al fondo nada más.

PARTE C — consistencia:
C1. Tipografía. Regla nueva: mono-mayúscula SOLO para títulos de sección y datos tabulares/numéricos. Las notas al pie y aclaraciones pasan a texto normal chico (text-xs text-muted-foreground, sentence case) — ej. 'Flujo real de caja — no incluye crédito', 'Exacta: costo del momento de la venta', 'IVA incluido'. Además: retira el eyebrow que repite el h1 (hoy Reportes dice 'REPORTES' sobre 'Reportes'); el eyebrow se queda solo con el nombre del negocio ('Tienda Piloto · Comercio'). Y quita el conteo duplicado: '1 CLIENTE' sale dos veces en /clientes (pastilla arriba y conteo abajo) — se queda la de arriba; revisa el mismo duplicado en catálogo y proveedores.
C2. Color semántico. Los tokens --warning/--destructive/--success/--info YA existen en globals.css y no se usan. Aplica la tabla del doc §C.2: ámbar = dinero SIEMPRE y solo (los tres números grandes de Reportes — Ganancia, Inventario, Cuentas por cobrar — van los tres en ámbar); --destructive = requiere acción/condición inválida; --warning = aviso que no bloquea, y va en PASTILLA, no como texto suelto; --muted-foreground = nota informativa neutra.
C3. Existencia negativa: hoy un producto con -3 se ve idéntico a uno con 11. Muéstrala en --destructive, semibold, con ícono de alerta — en TODOS los lugares donde se muestre existencia (catálogo, detalle de producto, reportes de inventario), no solo donde se vio.

Reglas: NO toca dinero/inventario (CSS/componentes/tokens puros, cero migraciones ni RPCs); responsive SIEMPRE con <style>+media query, nunca prefijos sm:/md:/lg:; touch targets ≥44px intactos; tsc/build verdes; graphify update . al terminar; commit a rama del sprint. No push a main sin OK de Abraham."
```

---

## Definition of Done

- [ ] **A1** Panel en rejilla de ancho completo; `h1` y contenido alineados en Panel + las 3 vistas de detalle.
- [ ] **A2** `EstadoVacio` en `/ventas`; cero `border-dashed` en el repo.
- [ ] **A3** Error de búsqueda bajo el campo de búsqueda, con el campo marcado.
- [ ] **B** `.grano` construido, aplicado a fondo + `.clay-panel`, afinado en oscuro real, **excluido** del ticket impreso y de los flotantes.
- [ ] **B4** Contraste AA re-verificado en ambos temas · clics no bloqueados · scroll fluido.
- [ ] **C1** Regla de mono-mayúscula aplicada; eyebrow sin repetir el `h1`; conteos duplicados retirados.
- [ ] **C2** Ámbar = dinero en los tres números de Reportes; `--warning` en pastilla; notas en `--muted-foreground`.
- [ ] **C3** Existencia negativa marcada en todos sus lugares.
- [ ] `tsc` + `build` verdes; `graphify update .`.
- [ ] Revisión visual de Abraham contra el HTML de referencia.
- [ ] Rama del sprint; **sin push/merge a `main` sin OK de Abraham**.

---

## Addendum — revisión de Cowork del trabajo de Code (25-jul-2026, antes de mergear)

**Construido por Code** en `feat/sprint-17-identidad-consistencia` (commit `e2130b7`, 22 archivos). Revisado por Cowork con `git diff` completo + `tsc --noEmit` corrido aparte (limpio) + **navegación real en el navegador en los dos temas**.

### ✅ Lo que quedó bien (verificado en vivo, no por reporte)

| | Verificación |
|---|---|
| **A1 Panel alineado** | `getBoundingClientRect()`: `h1` y tarjetas los **dos en x=160**; rejilla de 2 columnas en pantalla ancha. Antes: 152 vs 472. |
| **A2 Estado vacío** | `EstadoVacio` en `ventas-client.tsx:583`; **cero `border-dashed`** en todo el repo. |
| **A3 Error junto al campo** | Probado escribiendo un código inexistente: el mensaje sale **bajo el buscador**, en rojo con ícono, y el campo se marca en `--destructive`. |
| **C1 Tipografía** | Eyebrow ya no repite el `h1` (era "REPORTES / Reportes", hoy "Tienda Piloto (Comercio)"); notas al pie en texto normal sentence case. |
| **C2 Color semántico** | Los tres números de Reportes en ámbar; la advertencia de inventario ahora es **pastilla con ícono**, no texto ámbar suelto. |
| **C3 Existencia negativa** | El `-3` sale en rojo, semibold, con ícono de alerta. |
| **Sin regresiones** | El dropdown de sugerencias de cobro sigue flotando correcto pese al `isolation` nuevo; los clics llegan al campo (`elementFromPoint` lo confirma); sin desbordamiento horizontal. |

### ❌ El grano no se ve — está en el código, pero renderiza esencialmente nada

Code implementó el grano con `isolation: isolate` + `::after` en `z-index: -1` + `mix-blend-mode`, en vez del pseudo-elemento simple del §B.1. **La intención era buena** (mantener el grano debajo del texto sin depender solo de `pointer-events: none`), pero el mecanismo **cancela el blend**: `isolation: isolate` abre un grupo de composición nuevo y transparente, el `::after` pinta primero dentro de ese grupo vacío, y `multiply`/`overlay` contra un backdrop transparente da como resultado nada.

Verificado en vivo, amplificando la opacidad para hacer el mecanismo visible:

| Prueba | Resultado |
|---|---|
| Claro, `::after` a `opacity .55` (**6.5×** producción) | Solo un **lavado gris plano**, sin estructura de grano — y **desatura** el crema en vez de calentarlo, lo contrario de lo que pide `Anti_Look_IA.md` |
| Oscuro, `::after` a `opacity .6` (**12×** producción) | **Nada, literalmente** |
| Control: sin `isolation`, `::after` a `z-index: 1` | El grano **sí aparece**, con textura y calidez — pero encima del texto (el problema que Code quería evitar) |
| Propuesta: `background-image` + `background-blend-mode: multiply` | **Textura visible y conserva el tono cálido**, y va detrás del contenido por construcción |

> ⚠️ **Corolario:** la verificación de contraste AA de Code **pasó sin cambios porque no cambió nada**. Hay que rehacerla cuando el grano de verdad se vea.

**Fix acordado:** el grano deja de ser pseudo-elemento y pasa a ser **capa de `background-image` del propio elemento con `background-blend-mode`**. Así el multiply ocurre contra el `background-color` real (`--card`/`--background`), y la capa queda detrás del contenido por definición — sin `z-index`, sin `isolation`, sin `pointer-events`, menos piezas móviles.

### ✅ Grano corregido y verificado (commit `6ca098d`)

Code aplicó el cambio de mecanismo **y fue más allá de lo pedido**: al re-verificar contraste ya con el grano pintando píxeles de verdad, midió con **Canvas 2D real** (el mismo `background-blend-mode` que aplica el navegador, no una aproximación) y encontró que a `opacity .5` — el valor que se veía bien a ojo — `--amber-text` y `--destructive` sobre `--background` caían a **4.49 / 4.48**, justo debajo de AA. Recalibró a **`.12` (claro) / `.3` (oscuro)** y dejó documentado en `globals.css` y en el Spec que si alguien vuelve a subir la opacidad, repita la medición antes de darla por buena a ojo. Eso es exactamente el riesgo que este sprint traía marcado, cazado por él sin que se lo señalaran.

**Verificación independiente de Cowork** (medición propia con Canvas 2D, sin confiar en el reporte — se midió el promedio **y el peor píxel**, que es más estricto de lo que Code usó):

| | sobre `--card` | sobre `--background` |
|---|---|---|
| `--foreground` | 14.44 (peor 13.40) ✅ | 13.10 (peor 12.11) ✅ |
| `--muted-foreground` | 5.23 (peor 4.85) ✅ | 4.74 (peor 4.38) ✅ prom |
| `--amber-text` | 5.14 (peor 4.77) ✅ | 4.66 (peor 4.31) ✅ prom |
| `--destructive` | 5.12 (peor 4.75) ✅ | 4.64 (peor 4.29) ✅ prom |
| `--info` | 5.02 (peor 4.65) ✅ | **4.55** (peor 4.20) ⚠️ al filo |
| `--success` | 4.67 (peor 4.33) | 4.23 — *exento*: §7 ya lo restringe a chip con etiqueta, y se verificó que **todo** `text-success` del sistema vive sobre `--card`, nunca sobre `--background` |

**Oscuro:** cómodo en todo (6.23 – 15.85, incluso a peor píxel) — `overlay` sobre casi-negro mueve muy poco el contraste, por eso el `.3` no es un riesgo.

> **Nota honesta:** por el promedio (el criterio estándar para fondos texturizados) **pasa todo**. Por peor-píxel varios pares del `--background` caen a 4.2–4.4 — pero son píxeles aislados de ruido de alta frecuencia, no regiones contiguas, así que no es una violación real de AA. Lo que sí conviene registrar: **el margen sobre `--background` quedó fino** (`--info` a 4.55, a 0.05 de la línea). Cualquier oscurecimiento futuro de `--background`, o cualquier subida de la opacidad del grano, lo rompe. Está anotado en el Spec.

**Visual:** verificado en vivo en los dos temas. En claro el grano se nota de cerca y **conserva el tono crema cálido** (no lo desatura a gris, que era el defecto de la versión anterior); en oscuro se ve textura pareja sin ensuciar los paneles.

### ❌ Hallazgo nuevo: `/turno` quedó desalineado — **fallo de la especificación, no de Code**

`getBoundingClientRect()` en `/turno`: `h1` en **x=152**, primer panel en **x=568** → **416px de desfase**, el mismo error que se corrigió en Panel. Causa: cuatro contenedores `mx-auto ... max-w-sm` en `turno-client.tsx` (~280, ~305, ~414, ~452).

**Esto no lo falló Code — lo falló este documento.** §A.1 nombraba `panel-client`, `estado-cuenta-client`, `proveedor-detalle-client` y `ventas-client`, y **omitió `turno-client`**. Code siguió la lista al pie de la letra. Verificado por `grep` que son los **únicos** `mx-auto max-w-*` que quedan bajo `src/app/(app)/` — todo lo demás quedó alineado.

*Lección para próximos sprints de layout: no listar archivos a mano; dar la regla + el `grep` que la verifica ("cero `mx-auto max-w-*` de contenido bajo un `h1` ancho"), para que el criterio cierre el hueco en vez de la enumeración.*

### ✅ `/turno` corregido (commit `7808fa9`) — con un detalle pendiente

Code alineó `/turno` con buen criterio, eligiendo **por paso** en vez de aplicar una regla ciega: el paso `resumen` (que tiene dos bloques con datos) va a **rejilla de ancho completo** como Panel; los pasos `abrir`/`cerrar`/`corte` (formulario de un campo, recibo) se quedan **angostos pero sin `mx-auto`**, alineados al mismo borde izquierdo. Verificado por Cowork en vivo: `h1` y paneles los dos en **x=160**, rejilla de 600px×2, y `grep -rn 'mx-auto.*max-w-' src/app/(app)/` ya no devuelve **nada**.

También hizo lo correcto al **no forzar un cierre de turno real solo para verificar CSS** (habría movido dinero) — verificó `cerrar` y razonó `abrir`/`corte` por ser el mismo patrón de clase. Criterio adecuado dado el candado.

**Detalle encontrado y corregido (`7d0b125`):** al sacar el contenedor de `max-w-sm`, el botón "Cerrar turno" (`w-full`, `variant="outline"`) quedó en **1216px** — el doble de ancho que cualquier panel de la pantalla (600px). Siendo una acción *secundaria*, terminó siendo el elemento más grande de la pantalla: jerarquía al revés. Corregido a `max-w-sm` (384px) sin `mx-auto`. **Verificado en vivo:** botón en x=160 · 384px · `h1` en x=160 · paneles en 160 y 776 (600px c/u). Diff de una línea, sin efectos colaterales.

### Cierre del sprint — verificación final de Cowork

Barrido completo en el navegador real, tema claro (el que usará la tienda) y oscuro:

- **Alineación:** `h1` y contenido comparten borde izquierdo en **todas** las pantallas. `grep -rn 'mx-auto.*max-w-' src/app/(app)/` → **cero resultados**.
- **Estados vacíos:** `/ventas` ya muestra la insignia clay + ícono como las otras 7. Cero `border-dashed` en el repo.
- **Grano:** visible en los dos temas, cálido en claro. Contraste AA re-verificado de forma independiente (promedio y peor píxel).
- **Color y tipografía:** ámbar solo para dinero, advertencias en pastilla, existencia negativa en rojo, eyebrow sin repetir el `h1`.
- **Sin regresiones:** dropdown de sugerencias flota correcto, clics llegan a los campos, sin desbordamiento horizontal.

> **Nota de método, por transparencia:** el último `tsc --noEmit` que Cowork corrió de punta a punta fue sobre `e2130b7` (limpio, exit 0). Los tres commits posteriores tocan CSS y dos literales de `className` en JSX — no pueden alterar tipos — y el servidor de desarrollo compila y sirve todas las pantallas sin error, lo que corrobora de forma independiente. Code reporta `tsc`/`build` verdes en cada commit.

---

## Documentos relacionados

[Identidad_y_Consistencia_Referencia.html](../02-producto/Identidad_y_Consistencia_Referencia.html) (objetivo visual aprobado) · [Sistema_de_Diseno.md](../02-producto/Sistema_de_Diseno.md) (donde viven las reglas nuevas de tipografía y color) · [Anti_Look_IA.md](../02-producto/Anti_Look_IA.md) (el grano como reemplazo del glow) · [Sprint_16_Clay_Completo_Operacion.md](Sprint_16_Clay_Completo_Operacion.md) (lo que este sprint complementa, no rehace) · [../_meta/ESTADO_DEL_PROYECTO.md](../_meta/ESTADO_DEL_PROYECTO.md)
