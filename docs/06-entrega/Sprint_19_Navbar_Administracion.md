# Sprint 19 — Navbar: separar operación de administración

*Plan de construcción para Code o Fer. Planeación: 27 de julio de 2026 (Cowork + Abraham).*
**Estado:** 📋 **Planeado** — sin construir. **No toca dinero ni inventario** — un componente (`app-shell.tsx`) + su patrón de teclado; cero migraciones/RPCs.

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

- [ ] Dueño-admin ve exactamente 6 ítems sueltos en la barra (Cobro, Turno, Catálogo, Clientes, Proveedores, Administración); cajero ve exactamente 5, sin el sexto.
- [ ] El menú "Administración" contiene los 4 ítems en el orden Ventas/Panel/Reportes/Configuración, cada uno navega a su ruta de siempre.
- [ ] Se abre con clic/tap; confirmar que NO se abre con hover (pasar el mouse encima sin hacer clic no debe abrirlo).
- [ ] Teclado: `Enter`/`Espacio`/`↓` sobre "Administración" abre y enfoca el primer ítem; `↓`/`↑` mueven dentro del menú; `Home`/`End` van al primero/último; `Escape` cierra y regresa el foco a "Administración"; clic afuera cierra sin navegar.
- [ ] El roving tabindex de la fila de 6 (dueño-admin) sigue funcionando con `←`/`→`/`Home`/`End`, igual que hoy con 9.
- [ ] Al navegar a `/reportes` (o cualquiera de los 4), el botón "Administración" se ve "activo" (mismo `clay-nav-item`+`bg-accent` de cualquier otro ítem activo) con el menú cerrado.
- [ ] Botón "Administración" y los 4 ítems del menú miden ≥44×44px.
- [ ] Ícono de "Administración" no repite ningún ícono de los 4 de adentro.
- [ ] Cajero: cero cambios visibles — mismos 5 botones, mismo comportamiento de siempre.
- [ ] Contraste WCAG AA sin regresión, claro y oscuro (botón activo, ítems del menú, hairline del menú contra `--popover`).
- [ ] Sin `sm:`/`md:`/`lg:` de Tailwind — si hace falta una regla por ancho, `<style>` + media query con clase nominada, como ya hace `app-shell.tsx`.
- [ ] `tsc`/`build`/`db:test` verdes (aunque este sprint no toca RPCs, correr `db:test` de rutina no cuesta nada y confirma que nada se rompió).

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

## Documentos relacionados

[Navbar_Referencia.html](../02-producto/Navbar_Referencia.html) (objetivo visual) · [Investigacion_Eleventa.md §9.5](../04-investigacion/Investigacion_Eleventa.md) (paridad — F-keys vs. solo-clic, y comparación con POS web) · [Sistema_de_Diseno.md](../02-producto/Sistema_de_Diseno.md) · [Backlog_Piloto_Comercio.md](Backlog_Piloto_Comercio.md) · [../_meta/ESTADO_DEL_PROYECTO.md](../_meta/ESTADO_DEL_PROYECTO.md)
