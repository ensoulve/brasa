# Sprint 22 — Accesibilidad (auditoría WCAG 2.1 AA + corrección)

*Plan de construcción para Code o Fer. Planeación: 27 de julio de 2026 (Cowork + Abraham).*
**Estado:** 📋 **Auditado y planeado, listo para construir.** Reemplaza el placeholder "sin detallar" que el Backlog reservaba para este sprint — Abraham pidió avanzarlo en esta sesión.

> **No toca dinero ni RPCs.** Es una pasada de accesibilidad (ARIA, foco, semántica) sobre pantallas que ya existen — ningún cambio a `crear_venta`, `registrar_movimiento_caja` ni ninguna otra función `SECURITY DEFINER`. Si al construir algo pide tocar una RPC o el esquema, para y pregunta: no debería hacer falta.

## 0. Cómo se hizo esta auditoría (léelo antes de construir)

Lectura directa del código fuente — **no** un escaneo automatizado, **no** Figma, **no** una URL en vivo. Dos pases separados y exhaustivos, cada uno releyendo el archivo completo (no fragmentos): **(1)** flujo operativo del cajero — `/cobro`, `/turno`, `/login`, `/pin`, `app-shell.tsx` y los componentes `ui/` compartidos; **(2)** flujo de administración — `/catalogo`, `/clientes`, `/proveedores`, `/ventas`, `/panel`, `/reportes`, `/configuracion`. Checklist: WCAG 2.1 AA (Perceptible/Operable/Comprensible/Robusto).

**Límite honesto de esta auditoría:** es una revisión de código, no una prueba con un lector de pantalla real (NVDA/VoiceOver/JAWS) ni una medición automatizada de contraste. Los hallazgos de ARIA/semántica son fiables (se puede confirmar leyendo el código qué anuncia o no un lector de pantalla), pero antes de cerrar este sprint conviene una pasada real con NVDA sobre `/cobro` — el flujo de mayor volumen — igual que el Sprint 20 encontró bugs reales que la lectura de código no había atrapado. Ver §5.

**Cada hallazgo abajo está confirmado con archivo:línea real**, no es una sospecha genérica. Donde un patrón se repite en varias pantallas, se agrupa una sola vez con la lista de archivos — no hay que releer el mismo hallazgo cinco veces.

### Lo que YA está bien hecho (no tocar, no es hallazgo)

- Los 5 modales de Cobro (`AyudaAtajos`, `DialogoAparcar`, `ProductoLibre`, `VerificadorPrecios`, `TicketsEnEspera`) y los diálogos de Catálogo (`AgregarForm`, ajuste de inventario, `NivelesEditor`) tienen un patrón maduro y correcto: `role="dialog"`/`role="alertdialog"` + `aria-modal`/`aria-label`, Tab/Shift+Tab realmente atrapados, Escape cierra, y el foco regresa al botón que abrió el modal.
- Toda la navegación por teclado ya construida en Sprints anteriores (roving tabindex del menú, grid de formas de pago, carrito con flechas/Supr/+/−, menú por Tab/←→) funciona correctamente para un usuario de teclado vidente — los huecos de este sprint son de **anuncio a lector de pantalla**, no de operabilidad por teclado.
- Los tokens de color en `globals.css` están documentados con contraste medido de verdad (incluido el efecto del grano de textura sobre el contraste real). `--muted-foreground` y `--warning` cumplen AA en texto chico. La regla `--faint` (solo texto grande) no tiene ningún uso indebido en todo el repo.
- `lucide-react` oculta automáticamente del árbol de accesibilidad todo ícono puramente decorativo (sin `aria-label` propio) — ningún ícono del sistema rompe ese default.
- Las tablas de datos de catálogo/clientes/proveedores ya son `<table>/<thead>/<th>` semántico real, no `<div>` disfrazadas. Todos los botones de solo-ícono revisados llevan `aria-label` y son ≥44×44px.

---

## Resumen de hallazgos

| Parte | Qué corrige | Criterio principal | Alcance |
|---|---|---|---|
| **A** | Contenido dinámico que hoy no se anuncia a un lector de pantalla (el hueco más grande) | 4.1.3 Status Messages | ~10 puntos en 8 archivos |
| **B** | Buscadores tipo combobox sin `aria-expanded`/`aria-activedescendant` | 4.1.2 Name, Role, Value | 4 componentes |
| **C** | Controles de selección (segmented control) sin estado expuesto | 4.1.2 Name, Role, Value | 5 componentes |
| **D** | Diálogos de alta/edición de Clientes y Proveedores por debajo del estándar ya usado en Catálogo | 2.4.3 / 4.1.2 | 2 formularios + 2 clients |
| **E** | Etiquetas, semántica y detalles sueltos (agrupado) | 1.3.1 / 3.3.2 / 2.5.3 | ~12 puntos, varios archivos |

---

## Parte A — Contenido dinámico que no se anuncia (4.1.3 Status Messages)

**El problema, confirmado:** en todo `src/` no existe un solo `aria-live` ni `role="status"` (grep exhaustivo, dos pases). Los **errores** sí usan `role="alert"` de forma consistente vía `<ErrorBanner>` (`src/components/ui/error-banner.tsx`), pero las **confirmaciones de éxito** y varios avisos transitorios son texto plano que un lector de pantalla nunca anuncia si el usuario no tiene el foco exactamente ahí en ese instante:

1. `cobro/_components/cobro-client.tsx:1235-1240` — feedback de escaneo ("no encontrado", código mal formado, "sin precio fijado"): es el error que más se dispara en el uso real y hoy es un `<div>` plano, no `role="alert"`.
2. `cobro-client.tsx:1776-1780` — aviso de pago en efectivo mayor al total (crédito): mismo patrón, sin `role="alert"`.
3. `cobro-client.tsx:986, 1025` — al confirmar una venta, el panel cambia a "ticket" sin mover el foco y sin ningún anuncio: un cajero que cobra sin ver la pantalla no se entera de que la venta se completó ni del folio.
4. `cobro-client.tsx:1219` — `Buscando…` (búsqueda en servidor) sin `role="status"`.
5. `cobro/_components/agente-impresion-indicador.tsx:19-45` — el cambio de estado del agente de impresión (conectado/desconectado/desactualizado) es solo visual.
6. `clientes/[id]/_components/estado-cuenta-client.tsx:349-353` — "Movimiento registrado." tras un abono.
7. `proveedores/[id]/_components/proveedor-detalle-client.tsx:352-356` — "Mercancía recibida." tras registrar una compra.
8. `configuracion/_components/revocar-pin-boton.tsx:46` — "No se pudo revocar el PIN" es un `<span>` suelto, no `role="alert"` (inconsistente con el resto de `/configuracion`, que sí usa `<ErrorBanner>`).

**Qué construir:** un componente pequeño y reusable, por ejemplo `src/components/ui/live-region.tsx` (`role="status"` + `aria-live="polite"` + `aria-atomic="true"`, visualmente oculto tipo `sr-only`) para confirmaciones/avisos transitorios, y aplicar `role="alert"` (o envolver en `<ErrorBanner>`) a los puntos 1, 2 y 8 que hoy no lo tienen pese a ser errores. Para el punto 3 (confirmación de venta), además de anunciar por `LiveRegion`, mueve el foco al contenedor del paso "ticket" (`tabIndex={-1}` + `.focus()`) — no basta con anunciar si el foco se queda atrás en un botón que ya no existe.

**No construyas un `<LiveRegion>` por cada pantalla** — un componente compartido, montado una vez por layout o reusado donde haga falta, evita duplicar la lógica de limpiar/re-anunciar el mismo texto dos veces seguidas (problema clásico de `aria-live`: si el texto no cambia, no se re-anuncia — hay que forcejear con un `key` o limpiar antes de volver a poner el mismo mensaje).

**Verificación:** con NVDA/VoiceOver activo (o revisando el árbol de accesibilidad en DevTools), confirmar que cada uno de los 8 puntos se anuncia sin que el usuario mueva el foco a mano.

---

## Parte B — Buscadores combobox incompletos (4.1.2 Name, Role, Value)

**El problema, confirmado:** los buscadores de producto/cliente son `role="searchbox"` (o `<Input>`) que controlan una lista `role="listbox"`/`role="option"` de sugerencias. Las flechas ↑/↓ ya mueven un estado de "resaltado" visual — funcionan bien para un usuario de teclado vidente — pero el foco DOM nunca sale del campo de texto, y falta `aria-activedescendant` en el campo apuntando al `id` de la opción resaltada (más `aria-expanded`/`aria-controls`). Sin eso, un lector de pantalla no tiene forma de saber qué opción está activa en cada momento:

- `cobro-client.tsx:217-269` (`CampoBusqueda`, producto) y `:1242-1274` (listbox de sugerencias).
- `cobro-client.tsx:~1706-1741` (buscador de cliente, paso de crédito).
- `verificador-precios.tsx:138-173`.
- `proveedores/[id]/_components/proveedor-detalle-client.tsx:256-296`.

**Contraste con lo que sí está bien:** `tickets-en-espera.tsx:66-78` mueve foco DOM real con `filaRefs.current[next]?.focus()` en vez de solo un estado visual — no tiene este problema porque no es un combobox, es una lista de filas enfocables.

**Qué construir:** en cada uno de los 4 puntos, agregar al campo de texto: `aria-expanded={sugerencias.length > 0}`, `aria-controls="<id-del-listbox>"`, y `aria-activedescendant="<id-de-la-opción-resaltada>"` sincronizado con el mismo estado que ya mueve el resaltado visual (no se toca la lógica de teclado que ya funciona, solo se expone). Cada `<li role="option">` necesita un `id` estable (`` `sugerencia-${index}` `` o el id del producto/cliente) para que `aria-activedescendant` tenga a qué apuntar.

**Verificación:** con lector de pantalla activo, escribir en el buscador y confirmar que anuncia la opción resaltada al mover ↑/↓, sin que el foco DOM se mueva del campo (comportamiento de combobox ARIA estándar).

---

## Parte C — Controles de selección sin estado expuesto (4.1.2)

**El problema, confirmado:** varios grupos de botones tipo segmented-control muestran cuál opción está activa **solo con color/fondo**, sin `aria-pressed` ni `aria-current`. Es un patrón sistémico, no aislado a una pantalla — aparece igual en Cobro que en Reportes:

- `cobro-client.tsx:1608-1613` — selector de forma de pago.
- `reportes/_components/reportes-client.tsx:113-141` — selector de periodo (Hoy/Ayer/Semana/Mes/Personalizado).
- `ventas/_components/ventas-client.tsx:540-561` — alternador "Turno abierto"/"Todas hoy".
- `clientes/[id]/_components/estado-cuenta-client.tsx:308-326` — selector de forma de pago del abono.
- `configuracion/_components/conexion-impresora.tsx:293-318` (USB/Red) y `:376-401` (58mm/80mm).

**Qué construir:** agregar `aria-pressed={activo}` (si son botones tipo toggle independientes) o `aria-current={activo ? "true" : undefined}` (si son opciones mutuamente excluyentes de un mismo grupo, que es el caso de todos estos) a cada botón del grupo. No cambia nada visual ni de teclado — solo expone el estado que el color ya comunica visualmente.

**Verificación:** inspeccionar el árbol de accesibilidad (DevTools → Accessibility) y confirmar que la opción activa se reporta como tal.

---

## Parte D — Diálogos de Clientes/Proveedores por debajo del estándar de Catálogo (2.4.3 / 4.1.2)

**El problema, confirmado:** `catalogo/_components/agregar-form.tsx:148-152` ya tiene `role="dialog"`, `aria-label`, cierre con `Escape`, y `catalogo-client.tsx:296-304` restaura el foco al botón disparador al cerrar (con `requestAnimationFrame`). Los formularios equivalentes de Clientes y Proveedores no llegan a ese nivel:

- `clientes/_components/cliente-form.tsx:71` — el contenedor no tiene `role="dialog"` ni maneja `Escape`.
- `proveedores/_components/proveedor-form.tsx:61` — mismo hueco.
- `clientes/_components/clientes-client.tsx:75-83` y `proveedores/_components/proveedores-client.tsx:71-79` — `onClose` no restaura el foco al botón "Agregar"/"Editar" que abrió el panel.

(El flujo de abono en `clientes/[id]/_components/estado-cuenta-client.tsx` **sí** tiene `role="alertdialog"` + `Escape` + foco gestionado — quedó fuera del pase original el CRUD básico de clientes/proveedores nada más.)

**Qué construir:** replicar en `cliente-form.tsx` y `proveedor-form.tsx` exactamente el patrón ya usado en `agregar-form.tsx` (mismo `role`, mismo manejo de `Escape`, mismo mecanismo de foco-al-disparador vía ref en el componente padre). No inventes un patrón nuevo — copia el que ya existe y está probado.

**Verificación:** abrir "Agregar cliente"/"Agregar proveedor" con teclado, Escape cierra, el foco vuelve al botón que abrió el panel — mismo comportamiento que ya tiene "Agregar producto" en Catálogo.

---

## Parte E — Etiquetas, semántica y detalles sueltos (agrupado)

Puntos más chicos, cada uno de una línea o dos de cambio, agrupados porque no ameritan su propia sección:

1. **Labels sin asociar** (1.3.1/3.3.2) — `<label>` visual sin `htmlFor`, junto a `<input>`/`<select>` sin `id` ni `aria-label`: `catalogo-client.tsx:653,677,689,702` (panel de ajuste de inventario), `niveles-editor.tsx:310,322,338` (alta de nivel de precio), `proveedor-detalle-client.tsx:309,321` (línea de compra). Agrega `id`/`htmlFor` o `aria-label` a cada campo.
2. **Mismatch de nombre accesible** (2.5.3 Label in Name) — `niveles-editor.tsx:322`: el `<input>` de "Desde (kg)" tiene un `title` largo que se computa como nombre accesible y no contiene el texto de la etiqueta visible. Ajusta el `title` para que incluya "Desde" o usa `aria-label="Desde (kg)"` en vez de `title`.
3. **`<th>` sin `scope="col"`** (menor) — `catalogo-client.tsx:420-455`, `clientes-client.tsx:125-129`, `proveedores-client.tsx:121-124`. Agrega `scope="col"` a cada `<th>` de encabezado (las tablas ya son semánticas, solo falta este atributo).
4. **Checkboxes de selección en lote sin envoltura de 44px** — `catalogo-client.tsx:421-427` (seleccionar todos) y `:474-483` (por fila): son `size-4` (16×16px) sin `<label>` que amplíe el área de toque, a diferencia de "Mostrar inactivos" (línea 328) que sí lo hace. Envuelve cada checkbox en un `<label className="... h-11 ...">` como ya se hace en el otro caso — el checkbox sigue siendo focoable y operable, solo crece el blanco de toque.
5. **Botón de tema sin `h-11`** — `theme-toggle.tsx:28-29` (`DropdownMenuItem` Claro/Oscuro) es el único control interactivo de todo el flujo de cajero que no sobreescribe la altura por defecto (~28px). Agrega `className="h-11"` como ya hace `app-shell.tsx:265` para el mismo componente.
6. **Encabezados faltantes** — `cobro-client.tsx` (1993 líneas) no usa ningún `<h1>`-`<h6>` para separar sus tres regiones funcionales (ticket/carrito, pago, confirmación); agrega `<h2 className="sr-only">` (o visible si encaja en el diseño) en cada una. `pin/page.tsx` no tiene `<h1>` — el primer encabezado real es un `<h2>` dentro de `establecer-pin-client.tsx:107`; agrega el `<h1>` en `page.tsx` como ya tienen `cobro/page.tsx:35`, `turno/page.tsx:20` y `login/page.tsx:83`.
7. **Indicador de límite de crédito solo por color** — `clientes/_components/clientes-client.tsx:158-161`: la columna "Límite" se pinta en rojo cuando el saldo lo supera, sin ícono ni texto en esa fila (el detalle de cliente sí lo tiene). Agrega un ícono `TriangleAlert` con `aria-label` junto al monto, mismo patrón que ya usa `catalogo-client.tsx` para stock bajo.
8. **`ventas-client.tsx:138,271`** — al abrir/cerrar el detalle de una venta, el foco cae al `<body>` en vez de moverse al nuevo contenido. Agrega `tabIndex={-1}` + `.focus()` al contenedor del detalle al montarlo (mismo patrón que se usa en la Parte A punto 3).
9. **Cambio insuficiente muestra `$0.00` en vez del monto negativo real** — `cobro-client.tsx:1653-1661`: cuando el pago es menor al total, `Math.max(cambio, 0)` recorta el signo y la única señal de "falta dinero" es el color. `turno-client.tsx:701-708` ya resuelve el mismo tipo de dato (diferencia del corte) mostrando el signo real con `Intl.NumberFormat` — replica ese patrón aquí en vez de recortar a cero.
10. **Modales sin `inert` en el contenido de fondo** (menor, opcional si el tiempo alcanza) — ninguno de los 5 modales de Cobro ni los de Catálogo aplica `inert` (o `aria-hidden`) al resto de la app mientras están abiertos; el trap de Tab funciona, pero un lector de pantalla en modo de exploración libre puede seguir leyendo contenido detrás del backdrop. Si el navegador objetivo soporta `inert` de forma nativa (Chrome/Edge sí, que es lo que corre en la PC de la tienda), agregarlo al contenedor hermano del modal es una línea por componente.

---

## 5. Verificación de cierre

- `tsc --noEmit` + `npm run build` en verde — es solo JSX/atributos ARIA, no debería tocar tipos de dato ni lógica de negocio.
- Recorrido con NVDA (o VoiceOver si se prueba en Mac) sobre `/cobro` completo: escanear un producto, un código inexistente, cobrar, ver el ticket — confirmar que los 4 anuncios de la Parte A en esa pantalla se escuchan sin mover el foco a mano. Es el único punto de esta auditoría que no se pudo confirmar por lectura de código.
- Repetir el recorrido de teclado que ya usa el Sprint 8 (Tab/flechas/Enter/Escape) en las pantallas tocadas, para confirmar que ningún `aria-*` nuevo rompió el comportamiento de teclado existente — los cambios de este sprint son aditivos (atributos ARIA), no deberían tocar ningún `onKeyDown`.
- Responsive/claro-oscuro: no aplica cambio visual en la mayoría de las partes (son atributos invisibles); donde sí hay cambio visual (Parte E.4 envoltura de checkbox, E.9 signo del cambio), confirmar en ambos temas.

---

## Prompt

Modelo + nivel: Fable 5 · Max
"Corrige los hallazgos de accesibilidad WCAG 2.1 AA del Sprint 22. Primero lee `docs/06-entrega/Sprint_22_Accesibilidad.md` completo — trae ya la auditoría hecha, archivo:línea de cada hallazgo, y qué construir en cada parte. También `docs/02-producto/Sistema_de_Diseno.md` (accesibilidad) y `docs/02-producto/Mapa_de_Teclas_Decisiones.md` antes de tocar cualquier `onKeyDown` existente — nada de lo que ya funciona por teclado debe cambiar de comportamiento.
Qué debe hacer:
1. Parte A: crea `src/components/ui/live-region.tsx` (role="status", aria-live="polite", aria-atomic, sr-only) y aplícalo a los 8 puntos listados (confirmación de venta con foco movido al contenedor del paso "ticket", agente de impresión, abonos, recepción de mercancía). Sube `role="alert"` a los 3 avisos que hoy son texto plano (feedback de escaneo, pago excedente en crédito, error de revocar PIN).
2. Parte B: agrega aria-expanded/aria-controls/aria-activedescendant a los 4 buscadores combobox listados, con id estable por opción — sin tocar la lógica de teclado (flechas/Enter) que ya funciona.
3. Parte C: agrega aria-pressed o aria-current (según corresponda) a los 5 grupos de selección listados.
4. Parte D: lleva cliente-form.tsx y proveedor-form.tsx al mismo patrón de agregar-form.tsx (role=dialog, Escape, foco al disparador restaurado).
5. Parte E: los 10 puntos agrupados (labels sin asociar, title mismatch en niveles-editor, th scope, checkboxes de 44px, theme-toggle h-11, headings faltantes, indicador de límite solo color, foco en swap de vista de ventas, signo del cambio insuficiente en cobro, inert en modales si el tiempo alcanza).
Reglas: son cambios aditivos de ARIA/semántica — no toques ningún onKeyDown, ninguna RPC, ningún tipo de dato de dinero/inventario. tsc --noEmit + npm run build en verde. Responsive con el patrón <style>+media query del proyecto, nunca prefijos sm:/md:/lg:. Al terminar, deja una nota explícita en el PR de qué NO se pudo verificar con lector de pantalla real (solo por lectura de código) para que Cowork lo confirme. graphify query para ubicar cada archivo antes de tocarlo, graphify update . al terminar. Commit a la rama del sprint. No push a `main` sin mi OK."