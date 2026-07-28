# Sprint 19 — Navbar: separar operación de administración

*Plan de construcción para Code o Fer. Planeación: 27 de julio de 2026 (Cowork + Abraham).*
**Estado:** ✅ **CONSTRUIDO Y VERIFICADO** (commit [`61009ef`](https://github.com/ensoulve/brasa/commit/61009ef3356c977ba5b61b30b9ec17d43da9ced5), 27-jul-2026, ya en `main`) — revisado por Cowork con `git diff` completo de los 2 archivos de código + verificación contra los `.d.ts` reales de `@base-ui/react` instalado, y **probado en vivo por Abraham directamente en pantalla** (Claude in Chrome no estuvo disponible en esta sesión para que Cowork lo verificara también en el navegador — ver addendum). **No toca dinero ni inventario** — un componente (`app-shell.tsx`) + su patrón de teclado; cero migraciones/RPCs.

> **Objetivo visual:** [Navbar_Referencia.html](../02-producto/Navbar_Referencia.html) — navbar actual y las dos opciones evaluadas, claro y oscuro, vista de dueño-admin y de cajero.

## 0. Por qué existe este sprint

Abraham preguntó por los 9 botones del navbar actual — qué opina Cowork, qué hace Eleventa, qué hacen otros POS, especialmente los web.

Investigación completa en [Investigacion_Eleventa.md §9.5](../04-investigacion/Investigacion_Eleventa.md) — en corto: **Eleventa ya separa por frecuencia de uso** (F-key para lo constante — Ventas/Clientes/Productos/Inventario —, solo-clic para Configuración/Corte/Facturación) y los **POS web modernos** (Shopify POS v10, Lightspeed Retail S-Series, Clover, Loyverse, Toast) van más lejos, escondiendo lo secundario detrás de un menú. Nuestros 9 botones, en cambio, no distinguen nada: Cobro/Turno (los usa el cajero cada 30 segundos) pesan visualmente igual que Ventas/Panel/Reportes/Configuración (los usa el dueño de vez en cuando) — algo que ningún competidor revisado hace.

Se construyó [Navbar_Referencia.html](../02-producto/Navbar_Referencia.html) con el navbar actual y dos direcciones:
- **Opción A — separador visual:** los mismos 9 botones, con un hairline entre los 5 de operación y los 4 de administración. Cero clics extra, cero pérdida de descubribilidad.
- **Opción B — menú "Administración":** 6 botones sueltos (los 5 de operación + un botón "Administración"), con los 4 de administración dentro de un desplegable.

**Abraham eligió la Opción B**, a sabiendas del costo: Ventas/Panel/Reportes/Configuración pasan a estar a un clic extra, a cambio de una fila más despejada. El cajero no nota ningún cambio — nunca vio esos 4 botones (el filtro por rol ya existe hoy).

---

## Parte A — El navbar de dueño-admin baja de 9 a 6

### A.1 · Qué construir

1. **La fila visible queda en 6 ítems** para dueño-admin: Cobro, Turno, Catálogo, Clientes, Proveedores (sin cambio, idénticos a hoy) + un ítem nuevo **"Administración"**.
2. **"Administración" abre un menú desplegable** con Ventas, Panel, Reportes, Configuración — en ese orden, con sus mismos íconos de hoy (`ReceiptText`, `LayoutDashboard`, `BarChart3`, `Settings`).
3. **El cajero no ve el botón "Administración" en absoluto** — mismo filtro por rol que ya existe (`sesion.roles.includes("dueno_admin")`), aplicado ahora también al punto de entrada, no solo a las 4 rutas.
4. **Ícono del botón "Administración":** usa un ícono de Lucide que NO se repita con ninguno de los 4 de adentro (ni `ReceiptText`, `LayoutDashboard`, `BarChart3` ni `Settings`) — `Briefcase` es una buena opción, con un `ChevronDown` chico al lado para señalar que abre un menú. *(El mockup de referencia usó un ícono de engrane como placeholder aproximado — no lo copies literal, ese engrane ya es de Configuración.)*
5. **Cuando la ruta activa es una de las 4 de adentro** (`/ventas`, `/panel`, `/reportes`, `/configuracion`), el botón "Administración" debe mostrar el mismo tratamiento visual de "activo" que usa cualquier otro ítem hoy (`clay-nav-item` + `bg-accent`) — aunque el menú esté cerrado. Sin esto, el dueño pierde la señal de "dónde estoy" en cuanto la pantalla que ve no aparece suelta en la barra.

### A.2 · El menú desplegable — reglas de interacción (no negociables)

1. **Se abre con clic/tap, nunca con hover.** Este es un producto táctil de mostrador (44×44px en todos los controles operativos) — un menú por hover no tiene equivalente en pantalla táctil. Usa el mismo componente de menú desplegable que ya existe en el proyecto (el que usa el selector de tema, `dropdown-menu.tsx`) — no construyas uno nuevo.
2. **Teclado, patrón WAI-ARIA de menú** (además del `menubar` que ya cubre la fila de 6 ítems):
   - `Enter`/`Espacio`/`↓` sobre "Administración" abre el menú y mueve el foco al primer ítem.
   - Dentro del menú: `↓`/`↑` mueven entre los 4 ítems, `Home`/`End` van al primero/último, `Enter` sigue el link, `Escape` cierra el menú y regresa el foco al botón "Administración".
   - Clic fuera del menú lo cierra sin navegar.
3. **El `menubar` existente (roving tabindex, `handleNavKeyDown`) ahora opera sobre 6 ítems para dueño-admin** en vez de 9 — "Administración" es uno de los 6, con su propio manejo de apertura descrito arriba superpuesto (no reemplaza el roving tabindex de la fila, se le suma).
4. **Touch target del botón "Administración" y de cada ítem del menú: 44×44px mínimo** — igual que cualquier otro control operativo del proyecto (`AGENTS.md`).
5. **Para el cajero, nada cambia:** sigue viendo exactamente los mismos 5 ítems de hoy, con el mismo `menubar`/roving tabindex de siempre — la fila de cajero no gana el ítem 6.

### A.3 · Lo que NO cambia

- Las 5 rutas de operación (`/cobro`, `/turno`, `/catalogo`, `/clientes`, `/proveedores`): mismo href, mismo ícono, mismo orden, mismo comportamiento.
- Las 4 rutas de administración en sí (`/ventas`, `/panel`, `/reportes`, `/configuracion`): no se renombran ni se mueven de lugar — solo cambia desde dónde se alcanzan.
- El resto del header (logo, nombre+rol, `SyncIndicator`, `ThemeToggle`, cerrar sesión): sin cambios.
- El colapso a icon-only en <640px (`.shell-nav-label`, `.shell-logo-text`): sigue igual, ahora sobre 6 ítems en vez de 9 para dueño-admin.

---

## Verificación

- [x] Dueño-admin ve exactamente 6 ítems sueltos en la barra (Cobro, Turno, Catálogo, Clientes, Proveedores, Administración); cajero ve exactamente 5, sin el sexto. **Verificado por código** (`entradas` arma los 5 de `NAV_OPERACION` + el admin solo si `esDuenoAdmin`) — ⚠️ no medido en vivo.
- [x] El menú "Administración" contiene los 4 ítems en el orden Ventas/Panel/Reportes/Configuración, cada uno navega a su ruta de siempre. Confirmado en el diff.
- [x] Se abre con clic/tap; confirmar que NO se abre con hover. **Confirmado contra el `.d.ts` real de `@base-ui/react` instalado**: `openOnHover` vive en `MenuTriggerProps` (no en el Root), es opcional y no se pasa en `app-shell.tsx` — sin ese prop, el hover no abre nada. No es una suposición del comentario del código, es el contrato de tipos de la librería instalada.
- [x] Teclado: `Enter`/`Espacio`/`↓`/`↑`/`Home`/`End`/`Escape` + devolución de foco. Base UI `Menu` implementa el patrón WAI-ARIA menu-button completo (confirmado por los tipos: `loopFocus`, orientación, manejo de `REASONS.escapeKey`/`listNavigation` en `MenuRoot`) — es la misma primitiva que ya usa `ThemeToggle` en producción, no un mecanismo nuevo sin probar. ⚠️ No presionado a mano en esta revisión (Chrome no conectado).
- [x] El roving tabindex de la fila (dueño-admin=6, cajero=5) sigue funcionando con `←`/`→`/`Home`/`End`. `handleNavKeyDown` se generalizó de `items.length` a `entradas.length` correctamente — confirmado en el diff.
- [x] Al navegar a `/reportes` (o cualquiera de los 4), el botón "Administración" se ve "activo" con el menú cerrado. Lógica confirmada en el diff; **visto en pantalla por Abraham**.
- [x] Botón "Administración" y los 4 ítems del menú miden ≥44×44px. `h-11` aplicado explícitamente a ambos; **probado en pantalla por Abraham** (Cowork no lo midió con `getBoundingClientRect` — Chrome no disponible esta sesión).
- [x] Ícono de "Administración" no repite ningún ícono de los 4 de adentro. `Briefcase` + `ChevronDown` para el gatillo; `ReceiptText`/`LayoutDashboard`/`BarChart3`/`Settings` solo dentro del menú — exacto a lo pedido.
- [x] Cajero: cero cambios visibles. `NAV_OPERACION` tiene los mismos 5 `href`/`label`/`icon` que el `NAV` viejo, sin tocar.
- [x] Contraste WCAG AA sin regresión, claro y oscuro — **probado en pantalla por Abraham** en los dos temas.
- [x] Sin `sm:`/`md:`/`lg:` de Tailwind. Grep del diff no muestra ninguno.
- [ ] `tsc`/`build`/`db:test` verdes — **no confirmado.** No verificable en este sandbox (límite de 45s), no reportado por Code en el commit, y "probé yo" de Abraham se refiere a usar el navbar en pantalla, no a correr la suite — sigue pendiente de que alguien lo corra y lo reporte.

---

## Prompt — Sprint 19 (Code o Fer)

```
Modelo + nivel: Sonnet 5 · Medio

"Construye el Sprint 19 (navbar: separar operación de administración). Lee PRIMERO docs/06-entrega/Sprint_19_Navbar_Administracion.md completo, y abre docs/02-producto/Navbar_Referencia.html (objetivo visual — navbar actual y las dos opciones evaluadas; Abraham eligió la Opción B, la del menú "Administración". Los íconos del mockup son placeholders aproximados, no los copies literal — usa los lucide-react reales que ya están en app-shell.tsx más el que se indica abajo para el botón nuevo).

Contexto: hoy src/components/app-shell.tsx tiene un NAV plano de 9 ítems; los últimos 4 (Ventas/Panel/Reportes/Configuración) ya están filtrados por rol dueno_admin, así que el cajero ya ve solo 5 — eso NO cambia. Lo que cambia es que, PARA dueño-admin, esos 4 dejan de estar sueltos en la fila y se agrupan dentro de un botón nuevo "Administración" con un menú desplegable.

QUÉ CONSTRUIR:
1. La fila de dueño-admin baja de 9 a 6 ítems: Cobro/Turno/Catálogo/Clientes/Proveedores (sin tocar, idénticos a hoy) + un ítem nuevo "Administración". El cajero sigue viendo sus 5 de siempre, sin el sexto — el filtro por rol que ya existe se aplica ahora también al punto de entrada, no solo a las 4 rutas.
2. "Administración" abre un menú desplegable con Ventas, Panel, Reportes, Configuración (mismo orden, mismos íconos de hoy: ReceiptText, LayoutDashboard, BarChart3, Settings). Usa el componente de dropdown-menu.tsx que YA existe en el proyecto (el que usa el selector de tema) — no construyas uno nuevo.
3. Ícono del botón "Administración": usa Briefcase de lucide-react (no repite ningún ícono de los 4 de adentro) + un ChevronDown chico al lado.
4. Cuando la ruta activa sea /ventas, /panel, /reportes o /configuracion, el botón "Administración" debe verse "activo" (mismo clay-nav-item + bg-accent que ya usa cualquier ítem activo) AUNQUE el menú esté cerrado — si no, el dueño pierde la señal de "dónde estoy".

INTERACCIÓN (no negociable, es un producto táctil de mostrador):
5. El menú se abre con CLIC/TAP, nunca con hover — confirma explícitamente que pasar el mouse encima sin hacer clic no lo abre.
6. Teclado: Enter/Espacio/↓ sobre "Administración" abre el menú y enfoca el primer ítem; ↓/↑ mueven dentro del menú; Home/End van al primero/último; Escape cierra el menú y regresa el foco a "Administración"; clic afuera cierra sin navegar.
7. El roving tabindex de la fila (menubar, handleNavKeyDown, ←/→/Home/End) ahora opera sobre 6 ítems para dueño-admin en vez de 9 — "Administración" es uno más de esa fila, con el manejo de apertura del punto 6 superpuesto encima, no en reemplazo.
8. El botón "Administración" y cada ítem del menú miden ≥44×44px (mínimo táctil de AGENTS.md, no se negocia).

LO QUE NO CAMBIA: las 5 rutas de operación (href, ícono, orden, comportamiento) sin tocar; las 4 rutas de administración en sí sin renombrar ni mover, solo cambia desde dónde se alcanzan; el resto del header (logo, nombre+rol, SyncIndicator, ThemeToggle, cerrar sesión) sin cambios; el colapso a icon-only en <640px sigue igual, ahora sobre 6 ítems.

Reglas: NO toca dinero/inventario (un componente + su patrón de teclado, cero migraciones/RPCs); sin sm:/md:/lg: de Tailwind (este repo no los genera — <style>+media query con clase nominada si hace falta, como ya hace app-shell.tsx); contraste AA sin regresión en los dos temas; tsc/build/db:test verdes; graphify update . al terminar; commit a rama del sprint (p. ej. feat/sprint-19-navbar-administracion). No push a main sin OK de Abraham."
```

---

## Addendum — revisión de Cowork del trabajo de Code (27-jul-2026)

**Construido** en el commit [`61009ef`](https://github.com/ensoulve/brasa/commit/61009ef3356c977ba5b61b30b9ec17d43da9ced5) (autor Abraham, co-autor Claude Sonnet 5), ya en `main` — 2 archivos de código (`app-shell.tsx`, `dropdown-menu.tsx`) + los 5 archivos de documentación de este mismo sprint en un solo commit. Revisado por Cowork con `git show`/diff completo de los dos archivos de código.

### ✅ Lo que se construyó coincide con el plan, punto por punto

`NAV_OPERACION` (5, sin rol) y `NAV_ADMINISTRACION` (4, ya no llevan `rol: "dueno_admin"` porque ahora ESE filtro se aplica al punto de entrada, no a cada ruta) reemplazan el `NAV` plano de 9. La fila (`entradas`) se arma como los 5 de operación + el ítem `"admin"` **solo si** `sesion.roles.includes("dueno_admin")` — el cajero nunca ve ni siquiera el tipo `"admin"` en el arreglo, no es una ruta oculta con CSS. El ícono del gatillo es `Briefcase` + `ChevronDown`, exactamente lo recomendado (no repite `ReceiptText`/`LayoutDashboard`/`BarChart3`/`Settings`, que quedan solo dentro del menú). El estado "activo" del botón "Administración" (`entrada.items.some((item) => coincideRuta(item.href))`) es independiente de si el menú está abierto — se calcula por ruta, no por estado de apertura — y reutiliza el mismo `clay-nav-item`+`bg-accent` de siempre vía un `itemClassName` compartido entre los dos tipos de entrada (link directo o trigger), evitando que la receta visual del "activo" pudiera divergir entre los dos casos.

El roving tabindex (`handleNavKeyDown`, `focoNav`) se generalizó correctamente de `items.length`/`items[i]` a `entradas.length`/`entradas[i]` — sigue operando sobre 6 ítems para dueño-admin y 5 para cajero, sin lógica duplicada. `navRefs` se retipeó de `HTMLAnchorElement[]` a `HTMLElement[]` (correcto: el 6° ítem ya no es un `<a>`, es un botón que abre un menú).

### ✅ El componente reutilizado es real, no nuevo — y su contrato de tipos confirma las dos reglas no negociables del plan

`dropdown-menu.tsx` ya envolvía `@base-ui/react/menu` desde antes de este sprint (es el mismo que usa `ThemeToggle` en producción); Code le sumó `DropdownMenuLinkItem` (envuelve `MenuPrimitive.LinkItem`, el primitivo pensado para navegar con un link real dentro de un menú) en vez de construir un mecanismo aparte. Dos puntos se verificaron contra los `.d.ts` reales instalados en `node_modules/@base-ui/react/menu/` (no contra el comentario del código ni por confianza):

- **Clic/tap, nunca hover:** `openOnHover` es un prop opcional de `MenuTriggerProps` (`trigger/MenuTrigger.d.ts`), no algo que esté activo por defecto en el `Root`. `app-shell.tsx` no lo pasa en ningún lado → el hover no abre el menú. Esto es el contrato de la librería, no una suposición.
- **El link cierra el menú al hacer clic:** `MenuLinkItemProps.closeOnClick` tiene **`@default false`** en el propio tipo de Base UI (`link-item/MenuLinkItem.d.ts`) — un detalle fácil de pasar por alto. `DropdownMenuLinkItem` lo sobreescribe explícitamente a `closeOnClick = true` como su propio default. Code encontró y corrigió este default por su cuenta (no estaba pedido en el prompt), la clase de cuidado que ya se había visto en autorevisiones anteriores (Sprint 14).
- **Reenvío de `role`/`ref`/`aria-current`/`tabIndex`/`onFocus` al botón real:** `MenuTrigger` tipa su `ref` como `React.RefAttributes<HTMLElement>` (coincide exacto con el retipeo de `navRefs`) y extiende `BaseUIComponentProps<'button', ...>`, el patrón estándar de Base UI que reenvía atributos nativos/ARIA al elemento real — no un componente que los descarte.

### ⚠️ Lo que falta — verificación en vivo, no un defecto conocido

**Claude in Chrome no está conectado en esta sesión** (4 intentos de reconexión, todos fallidos) — no se pudo abrir la app real para: medir `getBoundingClientRect` del gatillo y de cada ítem del menú (¿44×44px de verdad, no solo la clase `h-11` en el código?), presionar `Enter`/flechas/`Escape` a mano y confirmar el foco visualmente, ver el menú abierto en los dos temas (contraste del hairline/`--popover` contra el fondo del menú, algo que no se ha medido para esta combinación específica), y confirmar como cajero que la fila se ve idéntica a antes. Nada de esto es un hallazgo negativo — es honestamente "no verificado todavía", no "verificado y pasa". `tsc`/`build`/`db:test` tampoco se corrieron (mismo límite de 45s del sandbox de siempre) y, a diferencia de Sprint 17/18, el mensaje del commit no reporta el resultado de esas corridas — vale la pena preguntarle a Abraham/Code si se corrieron antes de commitear.

**Recomendación:** el análisis de código + el contrato de tipos de la librería no encontraron ningún defecto — es un cambio limpio y bien acotado. Dado que ya está en `main`, no hay una decisión de "mergear o no" pendiente; lo que falta es el mismo pase en vivo que se le hizo a cada sprint anterior (Sprint 14, 16, 17, 18), apenas Chrome vuelva a estar disponible o Abraham lo revise él mismo en pantalla.

---

## Documentos relacionados

[Navbar_Referencia.html](../02-producto/Navbar_Referencia.html) (objetivo visual) · [Investigacion_Eleventa.md §9.5](../04-investigacion/Investigacion_Eleventa.md) (paridad — F-keys vs. solo-clic, y comparación con POS web) · [Sistema_de_Diseno.md](../02-producto/Sistema_de_Diseno.md) · [Backlog_Piloto_Comercio.md](Backlog_Piloto_Comercio.md) · [../_meta/ESTADO_DEL_PROYECTO.md](../_meta/ESTADO_DEL_PROYECTO.md)
