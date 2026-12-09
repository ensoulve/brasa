# Sprint 22 — Accesibilidad y operación completa por teclado (WCAG 2.1 AA + atajos)

*Plan de construcción para Code o Fer. Planeación: 27-28 de julio de 2026 (Cowork + Abraham).*
**Estado:** 📋 **Partes A-E auditadas y planeadas. Parte F (atajos F-keys) en investigación — mapa propuesto abajo, pendiente de que Abraham confirme la asignación exacta de teclas antes de construir.** Reemplaza el placeholder "sin detallar" que el Backlog reservaba para este sprint.

> **28-jul-2026 — se fusionó con lo que iba a ser un sprint aparte.** Abraham, tras probar el sistema en la tienda, pidió que TODO se pueda operar con atajos tipo F-keys/combos — revierte la decisión "ni F-keys ni combos" del Sprint 8 (`Mapa_de_Teclas_Decisiones.md`), que se tomó por usabilidad de cajeras de poca tecnología, no por ningún problema técnico. Se funde con este sprint (Parte F) en vez de abrir un sprint nuevo porque toca los MISMOS archivos que las Partes A-E (`cobro-client.tsx`, `catalogo-client.tsx`, etc.) — Code/Fer los toca una sola vez, y la verificación en vivo (teclado + lector de pantalla) se hace junta.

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

## Parte F — Atajos de teclado tipo F-keys/combos (revierte la decisión del Sprint 8)

**Por qué se puede revertir sin contradecir el Sprint 8:** la razón original ("ni combos ni F-keys") fue 100% de usabilidad — cajeras de poca tecnología, "Enter les resulta más obvio" (`Mapa_de_Teclas_Decisiones.md:14,20`) — no una limitación técnica. Sigue siendo válida para el **cajero nuevo/de poca tecnología**, así que **no se retira nada de lo que ya funciona**: Enter/Esc/flechas/Supr/"?" siguen siendo el camino principal. Los F-keys se agregan **encima**, como capa de acelerador para quien ya tiene el músculo de Eleventa o quiere velocidad — patrón estándar en terminales de punto de venta (guiado por default, atajos para quien los quiere).

### F.1 — Por qué el mapa de Eleventa NO se puede copiar 1:1 (investigado, no asumido)

Eleventa es una app de **escritorio**; Brasa es **web**, y el navegador reserva varias teclas a nivel de sistema que ninguna página puede interceptar de forma confiable, sin importar `preventDefault()`. Confirmado con dos búsquedas específicas (Chromium bug tracker, W3C webapps-github, documentación de Microsoft Learn):

| Tecla que usa Eleventa hoy | ¿Se puede usar igual en Brasa (Chrome/Edge)? |
|---|---|
| **F1-F4** (Ventas/Clientes/Productos/Inventario) | ✅ Sí — Chrome no tiene atajo global en estas en Windows. |
| **F9, F10** (Verificador, buscar producto) | ✅ Sí, mismo motivo. |
| **F11** (Mayoreo en Eleventa) | ❌ **No** — pantalla completa. Los navegadores en general sí dejan hacer `preventDefault` en el keydown, pero el comportamiento no es consistente entre navegadores/versiones — no es confiable para algo que el cajero necesita todos los días. |
| **F12** (Cobrar en Eleventa) | ❌ **No, nunca** — abre DevTools, Chrome NO despacha el evento a la página en absoluto. No hay forma de interceptarlo. (Sin problema real: Cobrar ya es Enter desde el Sprint 8.) |
| **Ctrl+D** (Descuento en Eleventa) | ❌ **No** — agrega a marcadores, Chrome no despacha el evento a la página. |
| **F5** (no usada por Eleventa, pero candidata obvia) | ❌ **No** — recargar. |
| **Ctrl+T/W/N/Shift+N, Ctrl+Tab, Ctrl+L, Ctrl+P, Ctrl+R** | ❌ **No, ninguna** — todas manejo de pestañas/ventana/impresión del navegador, Chrome no las despacha a la página. |
| **Alt+←/→** | ❌ **No** — atrás/adelante del navegador (además, sería peligroso: navegaría fuera de la app). |

Fuentes: [Chromium issue tracker sobre atajos globales de PWA](https://issues.chromium.org/issues/40749250), [discusión W3C webapps sobre reserva de atajos del navegador](https://lists.w3.org/Archives/Public/public-webapps-github/2016Jan/0255.html), [Microsoft Learn — Ctrl+P no se puede prevenir](https://learn.microsoft.com/en-ca/previous-versions/troubleshoot/browsers/development-website/browser-default-action-ctrlp-cannot-prevented), [GitHub microsoft/vscode #150735 — Ctrl+W en PWA instalada](https://github.com/microsoft/vscode/issues/150735). **Instalar Brasa como PWA (modo standalone, sin pestañas/barra visible) NO cambia esto** — el navegador sigue interceptando estas combinaciones a nivel de motor, no de UI (confirmado en el mismo hilo de VS Code, que es justo una PWA).

**Conclusión:** de las teclas que Eleventa usa hoy, **F11, F12 y Ctrl+D no se pueden portar**. Justo las tres que Abraham sospechaba. El resto de F-keys (F1-F4, F6-F10) sí están libres.

### F.2 — Mapa propuesto para Brasa (borrador — falta tu confirmación antes de construir)

No es una copia de Eleventa, es un mapa nuevo que reutiliza el mismo *espíritu* (F1-F4 para las pantallas principales) donde el navegador lo permite, y reubica lo que no:

| Tecla | Acción propuesta | Nota |
|---|---|---|
| **F1** | Ir a Cobro | Igual que Eleventa (Ventas). Cobrar en sí sigue siendo Enter. |
| **F2** | Ir a Clientes | Igual que Eleventa. |
| **F3** | Ir a Catálogo | Igual que Eleventa (Productos). |
| **F4** | Ir a Proveedores | Eleventa usa F4 para Inventario — en Brasa el inventario vive dentro de Catálogo (F3), así que F4 queda libre para Proveedores. **Abierto a tu opinión** si prefieres otra pantalla aquí. |
| **F6** | Ventas pendientes / tickets en espera (dentro de Cobro) | Ya estaba identificado como hueco en la matriz de paridad, nunca se le puso tecla. |
| **F7** | Entrada de caja (dentro de Cobro, el modal del Sprint 21 Parte B) | Nuevo — Eleventa no lo tenía mapeado tampoco. |
| **F8** | Salida de caja (mismo modal) | Nuevo. |
| **F9** | Verificador de precios | Igual que Eleventa. |
| **F10** | Panel del dueño / Reportes | Eleventa usa F10 para "buscar producto", pero en Brasa el buscador ya funciona con solo escribir (typeahead) sin necesidad de tecla — F10 queda libre, propongo reasignarlo. **Abierto a tu opinión.** |
| **F5, F11, F12** | **Ninguna acción de Brasa** | Reservadas por el navegador, no se tocan. |
| Mayoreo (F11 en Eleventa) | **Sin tecla dedicada por ahora** | Ya se activa solo por cantidad (Sprint 9B) o con el botón de la línea — no bloquea nada, pero si lo quieres con tecla dedicada hay que buscarle otro hueco (ninguna F-key libre le queda bien; un combo Ctrl+letra necesitaría probarse uno por uno en el navegador real antes de prometerlo). |
| Descuento (Ctrl+D en Eleventa) | **No existe hoy en Brasa como función aparte** | Fuera de alcance de este sprint — si se quiere, es una función nueva, no solo una tecla. |

**Por qué no propongo combos Ctrl+letra nuevos todavía:** casi todas las letras comunes ya están tomadas por Chrome (bookmarks, buscar, historial, descargas, guardar, etc.) — confirmarlo letra por letra requiere probar en el navegador real de la tienda, no solo leer documentación (el comportamiento tiene matices por versión/SO). Si después de la Parte F construida se necesita más profundidad de atajos, se prueba una letra a la vez contra el Chrome real antes de comprometerla.

### F.3 — Qué construir

1. Un manejador global de teclado (nuevo, ej. `src/lib/teclado/atajos-globales.ts` + hook `useAtajosGlobales()`) que escuche `keydown` a nivel de layout autenticado, ignore el evento si el foco está en un campo de texto real (mismo criterio `estaEnCampoDeTexto()` que ya existe) o hay un modal abierto, y navegue con `router.push()` a la pantalla correspondiente para F1-F4 y F10.
2. F6/F7/F8 son acciones DENTRO de `/cobro` (abrir el panel de ventas pendientes, o el modal de entrada/salida de caja del Sprint 21 Parte B) — si se está en otra pantalla al presionarlas, navegar primero a `/cobro` y luego abrir el panel/modal correspondiente.
3. Actualizar `AyudaAtajos` (el modal de "?") para listar los F-keys nuevos junto a los universales que ya muestra.
4. Actualizar `KeyHint`/los botones del panel lateral de Cobro para mostrar visualmente su F-key asignada (mismo patrón de descubribilidad que Eleventa, que es justo lo que la investigación de paridad señaló como brecha — `Investigacion_Eleventa.md §9.5`).
5. **No tocar** ningún atajo universal existente (Enter/Esc/flechas/Supr/"?") — los F-keys son adicionales, nunca reemplazan.

### F.4 — Verificación

- Cada F-key propuesta navega/actúa correctamente desde cualquier pantalla, y NO se dispara si el foco está en un campo de texto (probar escribiendo "F" + otra letra dentro de un campo — no debe pasar nada raro) ni con un modal abierto.
- Confirmar en el Chrome real de la PC de la tienda (no solo en la documentación) que F1-F4, F6-F10 llegan a la página sin interferencia del navegador — es la clase de comportamiento que puede variar por versión, así que se prueba, no se asume.
- `AyudaAtajos` y los `KeyHint` visuales muestran las teclas nuevas correctamente en ambos temas.

---

## 5. Verificación de cierre

- `tsc --noEmit` + `npm run build` en verde — es solo JSX/atributos ARIA + un manejador de teclado nuevo, no debería tocar tipos de dato ni lógica de negocio.
- Repetir el recorrido de teclado que ya usa el Sprint 8 (Tab/flechas/Enter/Escape) en las pantallas tocadas, para confirmar que ningún `aria-*`/F-key nuevo rompió el comportamiento existente — los cambios de las Partes A-E son aditivos (atributos ARIA), no deberían tocar ningún `onKeyDown` que ya funciona.
- Responsive/claro-oscuro: no aplica cambio visual en la mayoría de las partes (son atributos invisibles); donde sí hay cambio visual (Parte E.4 envoltura de checkbox, E.9 signo del cambio, Parte F los `KeyHint` nuevos), confirmar en ambos temas.

### 5.1 — Prueba real con lector de pantalla: qué se puede automatizar y qué no (honesto, 28-jul-2026)

Abraham pidió una auditoría real con lector de pantalla, no solo la lectura de código de arriba. Investigado a fondo qué es posible desde Cowork antes de prometerlo:

- **Cowork no puede sostener un servidor vivo entre pasos** (cada comando de su sandbox corre en un contenedor aislado que se destruye al terminar) y **tampoco puede escuchar audio** — no hay forma de que Cowork "oiga" lo que NVDA narra. Lo que Cowork SÍ puede hacer, y es lo que de verdad importa técnicamente, es leer el **árbol de accesibilidad** de la página real (nombre/rol/estado de cada elemento) — es exactamente la fuente de la que cualquier lector de pantalla lee, así que confirma lo mismo que confirmaría escucharlo, sin necesitar oído.
- **Candado de credenciales:** Cowork tiene prohibido escribir cualquier contraseña en cualquier campo de login mediante sus herramientas de navegador — incluida la cuenta de prueba documentada (`dueno@ensoulve.local`) — regla dura, no es un criterio caso por caso.
- **Lo que esto significa en la práctica:** Cowork puede analizar en automático las pantallas públicas sin sesión (`/login`, `/pin`) contra el HTML real que sirve `brasa.ensoulve.com` (ya no es "leer el código fuente", es leer lo que el navegador realmente recibe). Para las pantallas que requieren sesión (`/cobro`, `/catalogo`, etc.), la verificación real con lector de pantalla necesita que alguien con sesión activa la conduzca — Code/Fer, que sí tienen un entorno persistente (no una sandbox que se destruye por paso), son quienes deben correrla como parte de la verificación del sprint.
- **Recomendación concreta:** agregar una prueba automatizada con **axe-core** (el motor de accesibilidad que usa Chrome DevTools y Lighthouse, catches ~30-50% de violaciones WCAG en automático — contraste real, ARIA mal formado, landmarks, labels) al protocolo de verificación de Code/Fer para este sprint, corrida contra `npm run preview` real con sesión iniciada. Es más valioso que una pasada única de Cowork porque **queda como prueba repetible** para todos los sprints futuros, no solo este. Si además Abraham quiere una pasada de viva voz con Narrator (ya viene en Windows, sin instalar nada) para confirmarlo de oído, es bienvenida pero no reemplaza la de axe-core — es complementaria.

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
6. Parte F: manejador global de F-keys (F1-F4 navegan a Cobro/Clientes/Catálogo/Proveedores, F6/F7/F8 abren ventas pendientes/entrada/salida de caja dentro de Cobro, F9 verificador, F10 a Panel — mapa completo y por qué F11/F12/Ctrl+D NO se pueden usar en un navegador está en §Parte F de este doc). Ignora el evento si el foco está en un campo de texto o hay un modal abierto (mismo criterio que ya usa `estaEnCampoDeTexto()`). Actualiza `AyudaAtajos` y los `KeyHint` del panel de Cobro para mostrar las teclas nuevas. NO toques ni reemplaces Enter/Esc/flechas/Supr/'?' — los F-keys son una capa adicional. Antes de construir esta parte, confirma conmigo la asignación de F4 y F10 (las dos marcadas 'abierto a tu opinión' en el doc) si no te llegó ya mi respuesta.
Reglas: son cambios aditivos de ARIA/semántica + un manejador de teclado nuevo — no toques ninguna RPC, ningún tipo de dato de dinero/inventario, ni el candado del dinero. tsc --noEmit + npm run build en verde. Responsive con el patrón <style>+media query del proyecto, nunca prefijos sm:/md:/lg:. Agrega una prueba automatizada con axe-core corrida contra `npm run preview` con sesión real iniciada (dueño-admin y cajero) — ver §5.1 de este doc para por qué esto reemplaza a Cowork tratando de hacerlo en su sandbox. Prueba F1-F4/F6-F10 en el Chrome real de la máquina que uses, no asumas del navegador de referencia — el comportamiento de teclas reservadas varía por versión. graphify query para ubicar cada archivo antes de tocarlo, graphify update . al terminar. Commit a la rama del sprint. No push a `main` sin mi OK."