# Sprint 16 — Claymorphism completo en pantallas operativas

*Plan de construcción para Code o Fer. Planeación: 23 de julio de 2026 (Cowork + Abraham).*
**Estado:** ✅ **MERGEADO a `main`** ([PR #49](https://github.com/ensoulve/brasa/pull/49) + [PR #50](https://github.com/ensoulve/brasa/pull/50) addendum de login/input, 23 y 25-jul-2026). **No toca dinero ni inventario** — es CSS/componentes, cero migraciones/RPCs. Depende del cierre de Sprint 15 (ya construido, PR #48 mergeado) — este sprint **extiende** ese trabajo, no lo rehace desde cero.

## 0. Por qué existe este sprint (la vuelta completa de la decisión)

El 7-jul-2026 se aprobó claymorphism SOLO en superficies de "deleite" (onboarding, estados vacíos), plano estricto en operación — Sprint 15 construyó exactamente eso: auditó y forzó el plano en ~10 pantallas operativas (Parte A) y extrajo el acento clay únicamente para estados vacíos (Parte B).

Al ver el resultado construido, Abraham sintió que el sistema se veía plano y genérico — el acento de deleite (solo en estados vacíos, que no se ven todo el tiempo) "casi no se nota". Se probaron dos rondas de "plano con más oficio" (grano, bloques de color, tipografía, movimiento — ver `docs/02-producto/Pulido_Operacion_Referencia.html`) que tampoco convencieron. Se hizo una comparación honesta (clay completo vs. plano completo, la misma pantalla de cobro, sin sesgo a favor de ninguno) más una revisión independiente (un agente sin memoria de la conversación, que recomendó plano por legibilidad bajo luz variable y riesgo de leerse como neumorphism-2020 — ver `ESTADO_DEL_PROYECTO.md`). **Con los dos lados de la evidencia sobre la mesa, Abraham decidió clay completo en todo el sistema operativo, 23-jul-2026.** Detalle completo del historial en [Anti_Look_IA.md §1.1](../02-producto/Anti_Look_IA.md).

**Esto se trata como hipótesis a validar con el piloto real, no como un hecho cerrado para siempre** — ver §4 (criterio de reversión).

## 1. Qué construye

Aplicar la receta clay de [Rediseno_Claymorphism_Spec.md §2](../02-producto/Rediseno_Claymorphism_Spec.md) (variantes de panel / renglón-tile / CTA / ítem de menú) a las pantallas que Sprint 15 Parte A dejó en plano:

`cobro`, `turno`, `catalogo`, `panel`, `reportes`, `clientes`, `proveedores` (+ `[id]`), `ventas`, `configuracion`, `login` (mismo alcance de pantallas que Sprint 15 Parte A — ahora se les agrega sombra en vez de quitársela).

Por pantalla: el **panel contenedor** principal lleva la receta de "panel operativo"; los **renglones/tiles** (filas de producto, líneas de ticket, tarjetas de cliente/proveedor) llevan la receta de "renglón/tile"; el **botón de acción principal** de cada pantalla lleva la receta de "CTA de acción operativa" (clay completo, ya no hay versión plana del botón — ver Spec §2.1); el **menú superior** (`app-shell.tsx`) usa la receta de "ítem de menú" en el ítem activo.

**Criterio de densidad (Spec §4):** en pantallas con muchos renglones (ticket largo, catálogo con scroll), no forzar sombra en cada renglón si se ve cargado — el panel contenedor y el total/monto principal son los que más se benefician del relieve; los renglones internos pueden llevar una versión más discreta. Se decide pantalla por pantalla durante la construcción, reportando el criterio usado en cada caso (no es una regla rígida, pero sí debe quedar documentada la decisión — nada de "se ve raro, lo dejo a medias sin decir por qué").

## 2. Bug real encontrado (fix obligatorio, independiente del clay)

Al revisar una captura real del mockup en viewport angosto, se encontró que el texto de producto largo ("Coca-Cola 600ml") se envuelve en 2-3 líneas y se **encima con el precio** en vez de truncarse o reflowar limpio. Esto es un bug de layout real (no depende de clay vs. plano) que debe corregirse en los componentes reales: usar `truncate`/`line-clamp` en el nombre de producto, o mover el precio a su propia línea cuando el nombre es largo, en **todos** los renglones de producto/lista (catálogo, ticket, clientes, proveedores) — mismo criterio en los 4, no solo donde se vio el bug.

## 3. Impacto en lo ya construido (PR #48, Sprint 15)

- `EstadoVacio` (`src/components/ui/estado-vacio.tsx`) exporta `SOMBRA_CLAY_BOTON` (versión suavizada, solo sombra externa) aplicada al botón "Abrir turno". **Se sube a la receta de CTA completa** (con los dos insets) — ver Spec §2.1. Si aplica, renombrar el export a algo que ya no diga "suave" (ej. `SOMBRA_CLAY_CTA`) para no dejar un nombre engañoso en el código.
- El checklist de auditoría de Sprint 15 Parte A (`Sprint_15_Rediseno_Claymorphism.md` §A.3, punto 2: "Hairlines, no sombras flotantes") queda **superado** para estas pantallas — no se retracta el principio general (seguir sin gradiente/glow/blur), solo el punto específico de "nunca sombra": ahora sí hay sombra, pero es la sombra clay gobernada por receta, no una sombra flotante genérica sin regla.

## 4. Esto es una hipótesis — criterio de reversión

El piloto en la tienda del papá de Abraham corre con clay completo. **Señal de alarma:** si en las primeras 2-3 semanas de uso real el cajero reporta que cuesta leer el total/botón rápido, o hay quejas de fatiga visual, **se retira el clay primero de Cobro** (la pantalla de mayor frecuencia y presión — 15-20 cobros/hora), dejándolo en el resto del sistema, antes de tocar cualquier otra pantalla. Esta decisión de reversión parcial no necesita repetir todo este proceso — Abraham la puede tomar directamente con Cowork en una sesión corta, citando este documento.

## 5. Verificación

Sin dinero de por medio — verificación por **revisión visual** (Abraham aprueba contra `Pulido_Operacion_Referencia.html` y el sistema real) + `tsc`/`build` verdes + contraste WCAG AA verificado en los dos temas (el contraste de texto no depende de la sombra, así que no debe cambiar). Capturas **≤5** por pantalla tocada, enfocadas en panel/renglón/CTA representativos (no cada estado de cada pantalla).

---

## Prompt — Sprint 16 (Code o Fer)

```
Modelo + nivel: Sonnet 5 · Extra
"Construye el Sprint 16 (claymorphism completo en pantallas operativas). Primero lee docs/06-entrega/Sprint_16_Clay_Completo_Operacion.md completo y docs/02-producto/Rediseno_Claymorphism_Spec.md §2 y §2.1 (recetas exactas, incluidas las variantes de panel/renglón/CTA/menú para operación — no negociable, no inventes valores).

Qué debe hacer:
1. Aplica la receta clay (panel/renglón/CTA/menú de Spec §2) a las pantallas de src/app/(app)/ (cobro, turno, catalogo, panel, reportes, clientes, proveedores + [id], ventas, configuracion) + src/app/login — mismo alcance que auditó Sprint 15 Parte A.
2. El botón de acción principal de cada pantalla (Cobrar, Guardar, etc.) lleva la receta de CTA completa (con los dos insets) — ya no hay versión plana del botón en ninguna pantalla.
3. En src/components/ui/estado-vacio.tsx: sube SOMBRA_CLAY_BOTON a la receta de CTA completa (con insets) — no la dejes en la versión suavizada. Puedes renombrarla si el nombre actual ya no describe lo que hace.
4. Corrige el bug de layout real: nombre de producto largo se encima con el precio en renglones angostos (catálogo, ticket, clientes, proveedores) — usa truncate/line-clamp o mueve el precio a su propia línea, mismo criterio en los 4 lugares.
5. Donde una pantalla tenga muchos renglones (ticket largo, catálogo con scroll) y la sombra en cada renglón se vea cargada, usa una versión más discreta en los renglones internos (documenta el criterio que usaste en el PR, no lo dejes sin explicar).
6. Verifica contraste WCAG AA en los dos temas (no debe cambiar respecto a antes — la sombra no reemplaza el contraste de color).
Reglas: NO toca dinero/inventario (CSS/componentes puros); responsive con el patrón <style>+media query (nunca prefijos sm:/md:/lg:); tsc/build verdes; graphify update . al terminar; commit a rama del sprint. No push a main sin OK de Abraham."
```

---

## Definition of Done
- [ ] Clay completo aplicado en las ~10 pantallas + login, con las variantes correctas de panel/renglón/CTA/menú.
- [ ] Botón "Abrir turno" (PR #48) subido a CTA completa, ya no la versión suavizada.
- [ ] Bug de nombre-de-producto-se-encima-con-precio corregido en los 4 lugares (catálogo, ticket, clientes, proveedores).
- [ ] Contraste WCAG AA verificado en los dos temas — sin regresión.
- [ ] Revisión visual de Abraham contra `Pulido_Operacion_Referencia.html` y las pantallas reales.
- [ ] `tsc` + `build` verdes; `graphify update .`.
- [ ] Rama del sprint; **sin push/merge a `main` sin OK de Abraham**.

---

## 6. Addendum (encontrado en revisión visual real, 23-jul-2026 — antes de mergear)

Abraham revisó el sistema real en el navegador (no solo capturas) y notó que **login se sigue viendo plano** — con razón: el commit de Sprint 16 solo tocó el botón "Entrar" en esa pantalla (1 línea), porque el resto no había un patrón `border border-border bg-card` que emparejar automáticamente con lo demás. Tres huecos reales, confirmados leyendo `src/app/login/page.tsx`:

1. **La insignia del logo** (`size-11 rounded-lg border border-border bg-card` con el ícono de tienda) nunca se tocó — es exactamente el mismo tipo de caja que sí se actualizó en otras pantallas, se saltó por estar en un archivo que solo se abrió para el botón.
2. **El formulario completo no vive dentro de ningún panel** — a diferencia de `cliente-form.tsx`/`proveedor-form.tsx`/`agregar-form.tsx` (que sí tienen un `rounded-xl border border-border bg-card p-5` que se subió a `.clay-panel`), el login nunca tuvo ese contenedor — el título, los campos y el botón flotan directo sobre el fondo de la página.
3. **Los inputs de texto (`Correo`, `Contraseña`) no tenían receta en ningún lado del Spec** — no es un descuido de Code, es que nunca se definió cómo se ve un input con clay. Se agregó la receta en [Rediseno_Claymorphism_Spec.md §2](../02-producto/Rediseno_Claymorphism_Spec.md) (insets únicamente, efecto "hundido", distinto del resto que sobresale) — aplica a **todo** input de texto del sistema, no solo login.
4. **El menú del selector de tema (claro/oscuro, `src/components/ui/dropdown-menu.tsx`) es shadcn/base-ui sin tematizar** — encontrado al revisar en el navegador real. Usa `ring-1 ring-foreground/10` genérico en vez del hairline `border border-border` que **ya usa correctamente el resto del sistema** para superficies flotantes (`agente-impresion-indicador.tsx`, los dropdowns de sugerencias en `cobro-client.tsx`) — es justo el anti-patrón #1 de `Anti_Look_IA.md` ("shadcn sin tematizar"). Alcance chico: solo 2 usos reales (`theme-toggle.tsx`, `sync-indicator.tsx`). No lleva clay (sigue siendo un flotante real, mismo criterio que los demás dropdowns/modales) — solo necesita el hairline real en vez del ring genérico.

5. **`--popover` en modo claro es blanco puro (`#ffffff`)** — el fix del punto 4 (hairline en `dropdown-menu.tsx`, commit `500428e`) sí se aplicó, pero casi no se nota: `--border` (`#e2d9c8`) contra blanco puro tiene muy poco contraste. Es el "blanco clínico" que `Sistema_de_Diseno.md` pide evitar, en un token que nadie había mirado de cerca. Afecta los 4 usos de `--popover` (tema, indicador del agente, 2 listas de sugerencias en cobro, toast). Fix: bajar `--popover` claro al mismo valor que `--card` (`#f8f3e9`) — el oscuro (`#221e18`) ya está bien.

6. **La receta de sombra estaba mal escalada — encontrado probando en vivo, no en el mockup.** Abraham inició sesión y navegó `/cobro` real; el clay se veía casi plano a pantalla completa. Cowork verificó por computed styles que el CSS SÍ se aplicaba correctamente (no es un bug de Code) — el problema es que los valores de blur/spread de §2 se calibraron contra tarjetas de ~340px del mockup de referencia, y en paneles reales de ~1000px+ el mismo blur se ve proporcionalmente diminuto. Se probaron overrides en vivo (inyectados por JS en el navegador) hasta encontrar valores que sí se notan a escala real — ver la tabla recalibrada en [Rediseno_Claymorphism_Spec.md §2](../02-producto/Rediseno_Claymorphism_Spec.md).

7. **La recalibración del punto 6 se pasó de tueste — Abraham lo notó y tenía razón.** El CTA operativo recalibrado quedó MÁS intenso que el CTA de deleite (onboarding), invirtiendo la jerarquía (operación nunca debe verse más expresiva que deleite). Cowork lo confirmó comparando los números exactos, probó una versión más contenida en vivo (CTA vuelve a ser idéntico al de deleite; panel/renglón/nav-item con la misma opacidad que ya usaba deleite, solo blur/spread mayor por el tamaño real del panel) — ver la columna "Valor final" de la tabla en el Spec §2 (ya no la "1ª recalibración").

### Prompt — Addendum (mismo Sprint 16, misma rama, antes de mergear)

```
Modelo + nivel: Sonnet 5 · Extra
"Corrige 3 huecos encontrados en revisión visual real del Sprint 16 (rama feat/sprint-16-clay-completo-operacion, sin mergear). Lee docs/06-entrega/Sprint_16_Clay_Completo_Operacion.md §6 y docs/02-producto/Rediseno_Claymorphism_Spec.md §2 (receta de insignia chica e input, nuevas).

1. src/app/login/page.tsx: envuelve el formulario completo (desde el logo hasta el botón, el div con className='w-full max-w-sm' o el contenido dentro) en un contenedor con clay-panel (mismo patrón que cliente-form.tsx: rounded-xl bg-card p-6 clay-panel), para que no flote directo sobre el fondo.
2. En ese mismo archivo, la insignia del logo (size-11 rounded-lg border border-border bg-card) usa la receta de ítem de menú (.clay-nav-item) en vez de quedarse plana.
3. Aplica la receta de input NUEVA (Spec §2, solo insets, efecto hundido) a TODOS los <Input> de texto del sistema, no solo login — grep 'components/ui/input' y revisa cada <Input type=\"text|email|password|search|number\">. Puedes agregar la clase directo en el componente base src/components/ui/input.tsx si aplica a todos por igual (más limpio que repetirla en cada call-site).
4. En src/components/ui/dropdown-menu.tsx: cambia 'ring-1 ring-foreground/10' por 'border border-border' en DropdownMenuContent (y en DropdownMenuSubContent si tiene el mismo patrón) — es el mismo hairline que ya usan correctamente agente-impresion-indicador.tsx y los dropdowns de cobro-client.tsx, este componente se quedó con el default de shadcn sin tematizar. No le agregues clay — sigue siendo un flotante real (shadow-md se queda), solo corrige el borde.
Reglas: NO toca dinero/inventario; verifica contraste AA sin cambios; tsc/build verdes; mismo commit o uno nuevo en la misma rama; no push a main sin OK de Abraham."
```

---

## Documentos relacionados
[Anti_Look_IA.md §1.1](../02-producto/Anti_Look_IA.md) (historial completo de la decisión) · [Rediseno_Claymorphism_Spec.md](../02-producto/Rediseno_Claymorphism_Spec.md) (receta) · [Pulido_Operacion_Referencia.html](../02-producto/Pulido_Operacion_Referencia.html) (objetivo visual + comparación) · [Sprint_15_Rediseno_Claymorphism.md](Sprint_15_Rediseno_Claymorphism.md) (lo que este sprint extiende) · [../_meta/ESTADO_DEL_PROYECTO.md](../_meta/ESTADO_DEL_PROYECTO.md)
