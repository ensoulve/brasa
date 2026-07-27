# Plan de teclado y operación sin mouse — sistema completo

*Plan de accesibilidad. Fecha: 8 de julio de 2026. Estándar: WCAG 2.1 AA.* ✅ **Spec de implementación EJECUTADO (9-jul-2026)** — ver "Barrido sin mouse — resultado" al final del documento.
**Para qué:** el criterio de Abraham es que **todo el sistema se pueda operar 100% sin mouse**, más fácil que Eleventa. Este plan audita cada pantalla contra WCAG y lista lo que falta para lograrlo. Las **decisiones de teclas** viven en [Mapa_de_Teclas_Decisiones.md](Mapa_de_Teclas_Decisiones.md).

---

## Resumen (dónde estamos)

- **La base ya está.** Todas las acciones del sistema están en **controles nativos** (botón / link / input) — cero clics en `div`. Eso significa que **Tab + Enter/Espacio ya operan todo**; "sin mouse" no parte de cero.
- **Sin F-keys (decisión final).** Solo teclas que cualquiera ya conoce: **Enter, Esc, ↑↓ / ←→, Supr, ? y Tab.** Nada que memorizar.
- **Lo que falta es pulido**, no reconstrucción: auto-foco al entrar, Enter en formularios, un buscador que le falta la navegación por flechas, y sobre todo **foco visible + orden de Tab** parejos en todas las pantallas.

## Cómo se cubren las funciones de Eleventa (botones a la vista, NO F-keys)

**"Cubrir todos los atajos de Eleventa" = cubrir todas sus FUNCIONES** (mayoreo, devoluciones, ventas pendientes, entradas/salidas de efectivo, verificador, reimprimir…). Esas entran completas — es el roadmap de paridad (Sprints 9–13). Lo que **no** replicamos es su **F-key**; la tecla es solo la forma de llegar a la función, no la función.

**En nuestro mundo, el "atajo" es un botón visible y etiquetado** — clic o Tab + Enter. Cada función de Eleventa que en su pantalla es un botón con F-key (p. ej. "F8 Salidas"), en la nuestra es un **botón** (sin F8), en una **barra de acciones a la vista** (misma densidad de Eleventa: todo presente, nada escondido). Ejemplo: para meter/sacar dinero se pica el botón **"Entradas" / "Salidas"** — no una tecla.

**Por qué un botón alcanza y no hace falta una tecla:** esas funciones son **ocasionales**, no el camino de cada venta. Lo que se repite mil veces al día (escanear + cobrar) ya es rapidísimo con escáner + Enter; para lo ocasional, un botón etiquetado —visible y alcanzable por teclado— es perfecto. Se cubre TODO lo que hace Eleventa, se ve completo, y es más fácil.

## Criterios que revisamos (WCAG 2.1 AA — Operable)
2.1.1 todo por teclado · 2.4.3 orden de foco lógico · 2.4.7 foco visible · 2.1.2 sin trampa de foco · 3.2.1 sin cambios inesperados al enfocar · 3.3.2 etiquetas en campos · 4.1.2 nombre/rol/valor · 2.5.5 touch ≥44px.

---

## Pantalla por pantalla

| Pantalla | Estado teclado | Qué falta para "100% sin mouse, fluido" |
|---|---|---|
| **Cobro** | ✅ completo (Sprint 8 + Enter=Cobrar 9-jul) | Nada. |
| **Turno** (abrir/cerrar) | ✅ completo | Los campos de dinero auto-enfocan + Enter envía. Botones alcanzables por Tab. |
| **Catálogo** | ✅ completo | Edición inline (Enter/Esc/autofoco), "Ajustar" (modal con Esc+autofoco) y auto-foco del buscador ya están. |
| **Clientes** (lista) | ✅ completo | Buscador auto-enfoca. Alta/edición = formulario, Enter envía. |
| **Estado de cuenta** (crédito) | ✅ completo | Abono con auto-foco + Enter; aviso de saldo a favor como `alertdialog` con Esc. |
| **Proveedores** (lista) | ✅ completo (9-jul) | Se agregó `autoFocus` al buscador. |
| **Proveedor · recibir mercancía** | ✅ completo (9-jul) | El buscador de producto ya tiene el mismo patrón de `/cobro`: ↑↓ mueven, Enter agrega el resaltado, Esc cierra sin borrar; `autoFocus` + anillo de foco. |
| **Reportes** | ✅ completo (9-jul) | Selector de periodo con `focus-visible:ring` (antes solo outline nativo). |
| **Configuración · impresora** | ✅ base (sin tocar) | Todo son botones (Tab + Enter). Es pantalla de setup, no diaria — prioridad baja, queda con outline nativo en vez del anillo de marca. |
| **Panel** (dueño) | ✅ | Solo lectura, nada que operar. |
| **Login** | ✅ completo (9-jul) | Se agregó `autoFocus` al campo de correo. Formulario ya enviaba con Enter. |

---

## Global (aplica a todas las pantallas)

1. **Menú de navegación:** **Tab** lleva el foco al menú → **← / →** mueven entre secciones → **Enter/Espacio** abren (patrón *menubar* ARIA) + clic. Sin F-keys.
2. **Foco visible fuerte y consistente** en TODO control (2.4.7) — un solo estilo de anillo, verificado en claro y oscuro. *(Es lo que más impacto tiene para "sin mouse": ver siempre dónde estás.)*
3. **Orden de Tab lógico** (2.4.3) en cada pantalla — arriba→abajo, izquierda→derecha.
4. **Auto-enfocar el input principal** al cargar cada pantalla de operación (buscador o primer campo) — así se empieza a teclear sin un clic.
5. **Modales**: Esc cierra, el foco entra al abrir y regresa al cerrar (ya en cobro/catálogo; replicar donde falte).

---

## Spec de implementación — EXACTO, archivo por archivo (para Code)

> Ya investigado en el código. Cada punto dice el archivo, cómo está hoy y el cambio exacto. Code no tiene que averiguar nada.

**1. Menú navegable con ← → (patrón menubar) — `src/components/app-shell.tsx`**
- Hoy (líneas ~71–90): `<nav className="ml-2 flex items-center gap-1">` con `items.map` de `<Link>`. Ya alcanzables por Tab en orden; falta ←/→.
- Cambio: al `<nav>` ponle `role="menubar"` + un `onKeyDown` que en **ArrowRight/ArrowLeft/Home/End** mueva el foco entre los links (roving tabindex: el link activo `tabIndex=0`, el resto `tabIndex=-1`, actualizando al navegar). A cada `<Link>`: `role="menuitem"`. Enter/clic siguen el link (nativo, ya funciona). El handler vive en el `<nav>`, así ←/→ **solo** actúan con el foco dentro del menú (no chocan con inputs). Agrega al `className` del `<Link>` (línea ~76) el anillo de foco `focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:border-ring` (como `Button`).

**2. Buscador de "recibir mercancía" por teclado — `src/app/(app)/proveedores/[id]/_components/proveedor-detalle-client.tsx`**
- Hoy (líneas ~219–246): los `resultados` se renderizan como `<button onClick={agregarProducto}>` en un dropdown → se eligen con mouse. **No hay ↑/↓/Enter/Esc** como en cobro.
- Cambio: **replica el patrón del dropdown de `cobro-client.tsx`** (mismo mecanismo, no reinventar): estado de índice resaltado + `onKeyDown` en el `<Input>` de búsqueda → ↑/↓ mueven el resaltado, **Enter** agrega el resaltado (`agregarProducto(resultados[idx])`), **Esc** cierra. Resalta el activo (`bg-accent`). Agrega `autoFocus` al `<Input>` de búsqueda (línea ~221).

**3. Auto-foco del input principal donde falta**
- `src/app/(app)/proveedores/_components/proveedores-client.tsx`: el `<Input>` de búsqueda **no** tiene `autoFocus` → agrégalo.
- `src/app/login/page.tsx`: el primer `<Input>` (usuario, línea ~43) **no** tiene `autoFocus` → agrégalo.
- *(Catálogo (línea 295) y Clientes (línea 93) YA lo tienen — no tocar. Reportes no tiene buscador de texto; opcional enfocar el primer botón de periodo, prioridad baja.)*

**4. Formularios — YA envían con Enter. NO tocar.** ✅ Verificado: `cliente-form.tsx` y `proveedor-form.tsx` usan `<form onSubmit>` + `<Button type="submit">`; `login/page.tsx` usa `<form action>`. Enter ya envía.

**5. Foco visible parejo.** `Button` e `Input` ya traen `focus-visible:ring-3 focus-visible:ring-ring/50` ✅. Falta revisar los elementos interactivos que NO son Button/Input: los `<Link>` del nav (punto 1), los `<button>` de resultados de los dropdowns (cobro y recibir mercancía) y los renglones del carrito — donde falte el anillo, agrégale las mismas clases `focus-visible:ring-3 focus-visible:ring-ring/50`.

**6. Barrido de verificación (Code reporta, Abraham confirma en la PWA).** Recorrer cada pantalla y completar una tarea **sin mouse**; reportar cualquier control que se atore (foco no visible, no alcanzable, o sin equivalente de teclado).

*(La eliminación de F-keys + Cobrar = Enter ya va en la rama `feat/teclado-etiquetas`; esto se suma en el mismo branch, un solo prompt consolidado.)*

---

## Verificación — los dos (decisión de Abraham)
- **Cowork:** auditoría "sin mouse" pantalla por pantalla contra los criterios de arriba (intentar hacer todo solo con teclado; reportar cualquier control que se atore).
- **Abraham:** prueba física en la **PWA instalada** — el juez final.

## Fuentes
- [W3C WAI-ARIA Authoring Practices — Keyboard Interface / Menubar](https://www.w3.org/WAI/ARIA/apg/practices/keyboard-interface/) · [WCAG 2.1 — Operable](https://www.w3.org/WAI/WCAG21/quickref/#operable)

---

## Barrido sin mouse — resultado (Code, 9-jul-2026)

Construido en `feat/teclado-etiquetas` junto con la eliminación de F-keys (Cobrar = Enter, ver [Mapa_de_Teclas_Decisiones.md](Mapa_de_Teclas_Decisiones.md)). Los 6 puntos del spec de implementación quedaron aplicados tal cual estaban especificados (menú menubar con roving tabindex en `app-shell.tsx`, dropdown de recibir mercancía con ↑/↓/Enter/Esc igual que `/cobro`, autoFocus en proveedores y login, anillo de foco parejo en los dropdowns de cobro/recibir mercancía y en el selector de periodo de Reportes — éste último no estaba en el spec pero se detectó durante el barrido). Verificado por **lectura de código** (AGENTS.md: la lógica se prueba leyendo/con pruebas, no a fotografiazos); falta la prueba física de Abraham en la PWA instalada.

| Pantalla | Resultado | Nota |
|---|---|---|
| Cobro | ✅ | Enter (buscador vacío + carrito) = Cobrar; Enter con texto = agregar; dropdowns, carrito, forma de pago, "?" ya operables por teclado de sprints previos. |
| Turno | ✅ | `MoneyInput` ya trae `autoFocus` + Enter en fondo inicial y efectivo contado; botones nativos. |
| Catálogo | ✅ | `autoFocus` en buscador, edición inline y modal "Ajustar" con Esc/autofoco ya presentes. |
| Clientes (lista) | ✅ | `autoFocus` en buscador; alta/edición es `<form onSubmit>` — Enter ya envía. |
| Estado de cuenta (crédito) | ✅ | `autoFocus` en monto, forma de pago con ←/→ (mismo patrón roving que el menú), aviso de saldo a favor es `alertdialog` con Esc. |
| Proveedores (lista) | ✅ | Se agregó `autoFocus` al buscador (faltaba). |
| Proveedor · recibir mercancía | ✅ | Dropdown reconstruido con el mismo mecanismo de `/cobro`: índice resaltado, ↑/↓ mueven, Enter agrega, Esc cierra sin borrar; `autoFocus` en el buscador; anillo de foco en las opciones. |
| Reportes | ✅ | Selector de periodo (4 botones + "Personalizado") no tenía anillo de foco propio — se agregó `focus-visible:ring-3 focus-visible:ring-ring/50`, igual que el resto de controles. |
| Configuración · impresora | ⚠️ operable, sin tocar | Todo son `<button>`/`<a>`/`<Input>` nativos — Tab y Enter/Espacio ya funcionan, nada se atora. Le falta el anillo de foco de marca (usa el outline nativo del navegador) — pantalla de setup, no diaria; el propio spec la marcó "prioridad baja" y no se tocó. |
| Panel (dueño) | ✅ | Solo lectura + un botón "Actualizar", nativo. |
| Login | ✅ | Se agregó `autoFocus` al campo de correo; el formulario ya envía con Enter. |

**Controles que se atoran:** ninguno encontrado. La base del spec ("cero clics en `div`, todo en controles nativos") se confirmó con una búsqueda de `onClick` en elementos `<div>` en todo `src/app` — cero resultados.

**Global:** menú = Tab (una sola parada) → ←/→/Home/End mueven el foco real entre secciones (roving tabindex, patrón *menubar* APG) → Enter/clic siguen el link; el tab-stop arranca en la sección activa y se resincroniza en cada navegación. Orden de Tab lógico (izquierda→derecha, arriba→abajo) confirmado por lectura en todas las pantallas de la tabla.

**Pendiente:** prueba física de Abraham en la PWA instalada (juez final, ver "Verificación" arriba).
