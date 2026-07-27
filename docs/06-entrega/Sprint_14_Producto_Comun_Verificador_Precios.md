# Sprint 14 — Producto común ("Varios") + Verificador de precios (paridad Eleventa)

*Plan de construcción para Code o Fer. Planeación: 20 de julio de 2026 (Cowork + Abraham).*
**Estado:** ✅ **MERGEADO a `main`** ([PR #57](https://github.com/ensoulve/brasa/pull/57), 27-jul-2026). Dos funciones independientes, con perfil de riesgo distinto — por eso se construyeron como **dos partes** (mismo prompt, un solo PR):
- **Parte A — Producto común:** toca dinero (nueva forma de línea de venta, precio libre sin catálogo). Candado de por medio.
- **Parte B — Verificador de precios:** solo lectura, no escribe nada. Bajo riesgo.

> **Gaps reales de paridad con Eleventa**, confirmados en la [matriz de paridad](../04-investigacion/Investigacion_Eleventa.md) y en la doc oficial de Eleventa (§9 Fuentes).

---

## 0. Investigación (Eleventa, doc oficial — 20-jul-2026)

**Producto común** ([eleventa.com/aprender/productos-comunes](https://eleventa.com/aprender/productos-comunes)): para artículos de bajo valor/rotación (chicles, dulces) que no vale la pena registrar en catálogo. Se activa con **Ctrl+P** o botón **"Art. común"**; abre una ventana con 3 campos — **descripción**, **cantidad**, **precio unitario** — y Enter lo agrega a la venta. Eleventa **advierte explícitamente**: estas líneas salen en los reportes con **100% de ganancia** porque no tienen costo asignado — es una limitación conocida de su propio diseño, no la copiamos (ver §2.4).

**Verificador de precios** ([eleventa.com/aprender/verificador-de-precios](https://eleventa.com/aprender/verificador-de-precios)): consulta el precio de un producto **sin agregarlo a la venta**. Se activa con el botón **Verificador** o **F9**; se escanea/teclea el código (o se busca por descripción con F10); muestra nombre + precio (+ precio de mayoreo si aplica, con F11); acciones finales: **F1 agrega a la venta**, **Esc cancela**.

**Divergimos de Eleventa a propósito en el disparador:** nuestra [Mapa_de_Teclas_Decisiones.md](../02-producto/Mapa_de_Teclas_Decisiones.md) ya decidió (8-jul, Abraham) que el proyecto **no usa F-keys ni combinaciones Ctrl+letra** — solo teclas universales (Enter/Esc/flechas/Supr/?) más **botones grandes** para todo lo demás, porque las cajeras (retro real de la hermana de Abraham) no memorizan atajos. Ese mismo documento **ya anticipaba estas dos funciones** ("Verificador" y funciones futuras van con botón, no con la tecla de Eleventa) — este sprint solo construye lo que ya estaba decidido. **Nota de housekeeping:** esa ficha traía los sprints de "Verificador"/"Entradas-Salidas"/"Pendientes" con números viejos (S13/S12/S11) que ya no cuadran con el backlog real; se corrige de paso en este sprint (§9).

---

## Parte A — Producto común ("Varios")

### A.1 Qué construye
1. Botón **"Producto libre"** en la pantalla de cobro (junto a los demás botones de función — mayoreo, pendientes, etc.), alcanzable por Tab/clic, con su `KeyHint` si aplica.
2. Modal: **descripción** (texto libre, obligatorio, máx. 60 caracteres), **cantidad** (numérica, > 0, default 1) y **precio unitario** (`MoneyInput`, > 0). Confirmar agrega la línea al carrito local, exactamente como cualquier otro renglón (editable/borrable igual).
3. La línea viaja al cobro **sin `producto_id`** — es la primera vez que `venta_linea.producto_id` nace `null` en una venta nueva (la columna ya es nullable, no hace falta migración de esquema para esto).
4. **Sin inventario:** no descuenta existencia, no genera `movimiento_inventario` — como Eleventa (estos productos no se dan de alta ni se surten).
5. **Reportes honestos (verificado, no se toca código de reportes):** `src/lib/reportes/actions.ts` **ya** trata `costo_unitario ?? producto?.costo ?? null` como "sin costo → se excluye de la ganancia y se cuenta en `lineasSinCosto`" (construido en Sprint fast-follow de ganancia honesta), y ya usa `l.producto_id ?? "sin-producto:${l.nombre}"` como clave de agrupación. Una línea de producto común (`producto_id = null`, `costo_unitario = null`) **cae sola** en ese camino sin cambios — se ve como "sin costo" en vez de mentir un 100% de ganancia (justo el defecto que Eleventa admite y no corrige). **Verificar con una prueba**, no dar por hecho: agregar un caso a `db:test`/prueba de reportes que confirme que una venta con una línea `producto_id null` no rompe el reporte y aparece en `lineasSinCosto`.

### A.2 El candado — `crear_venta()` acepta líneas genéricas (CREATE OR REPLACE, misma firma)

Hoy **toda** línea de `_lineas` debe traer un `producto_id` que `crear_venta()` resuelve contra `public.producto` — el precio y costo **siempre** salen del catálogo, nunca del cliente (ver `20260707000003_reportes_ganancia_honesta.sql`). Producto común rompe esa regla a propósito (no hay catálogo que consultar), así que necesita una rama **explícita y acotada**, no una excepción silenciosa:

- Cada elemento de `_lineas` acepta un flag **`"generico": true`** (obligatorio y explícito — nunca inferir "es genérico" de que falte `producto_id`, para que un bug de frontend no cuele un precio libre por accidente).
- Si `generico = true`: exige `descripcion` (`trim`, no vacía, ≤ 60 caracteres — igual tope que el modal) y `precio_unitario` (entero, centavos, **0 < precio_unitario ≤ 99 999 900** — tope de 999,999.00 MXN por línea, generoso pero cierra la puerta a un typo de más dígitos) y `cantidad` (numérica, > 0). Inserta en `venta_linea` con `producto_id = null`, `costo_unitario = null`, `nombre = descripcion`. **No** toca `producto.existencia` ni `movimiento_inventario` (se salta ese bloque entero para estas líneas).
- Si `generico` es `false`/ausente: comportamiento **idéntico al actual**, cero cambios de conducta para líneas de catálogo.
- El resto de la función (folio, pagos, turno, idempotencia, crédito) no cambia.

### A.3 Gap real encontrado al revisar el candado: `registrar_devolucion()` truena con una línea de producto común

**Investigado, no hipotético:** `registrar_devolucion()` (`20260712000001_devoluciones.sql`) hoy hace, sin condición, `update producto set existencia = existencia + cantidad where id = venta_linea.producto_id` (no truena con `producto_id null`: 0 filas afectadas, inofensivo) **y luego** `insert into movimiento_inventario (..., producto_id, ...) values (..., venta_linea.producto_id, ...)` — pero `movimiento_inventario.producto_id` es **`not null`**. Devolver una línea de producto común **hoy rompería la transacción completa** con un error de constraint, no un mensaje de negocio claro.

**Fix requerido en este sprint (mismo archivo/migración, `CREATE OR REPLACE`):** en `registrar_devolucion()`, cuando `v_vl.producto_id is null`, **saltar** el `update producto` y el `insert movimiento_inventario` (no hay inventario que tocar), pero seguir registrando la `devolucion_linea` normalmente (el dinero sí se reembolsa/ajusta el corte, igual que cualquier devolución). Esto es exactamente el patrón "cuando un fix toca un campo, revisar TODOS los campos equivalentes" de la regla nada a medias — producto común introduce `producto_id null` por primera vez y hay que asegurar que **cada** consumidor de esa columna lo tolere, no solo `crear_venta`.

### A.4 Rol
**Cualquier cajero** puede agregar un producto común (es una operación normal de mostrador, igual que cualquier línea de venta) — mismo gate que el resto de `crear_venta`. No se restringe a dueño-admin: Eleventa tampoco lo hace por defecto (permite restringir por cajero como configuración avanzada, fuera de alcance del piloto — una sola cajera).

### A.5 Verificación (protocolo de dinero, `AGENTS.md`)
Bloques nuevos en `supabase/tests/rls_isolation.sql`:
1. Línea genérica sin `producto_id` se inserta correctamente con el precio **que mandó el cliente** (única excepción documentada a "el servidor nunca confía en el precio del cliente" — y por eso está acotada a `generico=true` con tope de monto).
2. `precio_unitario <= 0`, `cantidad <= 0`, `descripcion` vacía o `> 60` caracteres → **truena**, cada caso.
3. `precio_unitario > 99 999 900` → truena (tope anti-typo).
4. La venta con línea genérica **no** genera fila en `movimiento_inventario` ni cambia `producto.existencia` de nada.
5. Reportes: una venta con una línea genérica no rompe el cálculo de ganancia y la línea cae en `lineasSinCosto` (no en `gananciaMonto`).
6. **Devolución de una línea de producto común no truena**, reembolsa el monto correcto y **no** intenta tocar `producto`/`movimiento_inventario` (repetir el caso con y sin el fix de A.3 para confirmar que el bug era real antes del fix).
7. No rompe lo viejo: los casos existentes de `crear_venta`/`registrar_devolucion` con líneas de catálogo dan idéntico resultado.

**Camino feliz en navegador** (≤5 capturas): abrir cobro → botón "Producto libre" → capturar descripción/cantidad/precio → ver la línea en el carrito → cobrar → ticket muestra el nombre libre → en `/reportes`, la venta aparece con ganancia "sin costo" en vez de un 100% falso.

**Comandos verdes:** `tsc --noEmit`, `npm run build`, `npm run db:test`. `graphify update .` al terminar.

### Prompt — Parte A (Producto común)

```
Modelo + nivel: Opus 4.8 · Extra
"Construye 'Producto común' del Sprint 14 (Parte A). Primero lee docs/06-entrega/Sprint_14_Producto_Comun_Verificador_Precios.md §Parte A completo, AGENTS.md (candado de dinero) y supabase/migrations/20260707000003_reportes_ganancia_honesta.sql (la versión vigente de crear_venta).
Qué debe hacer:
1. Migración nueva (additiva, CREATE OR REPLACE de crear_venta con la MISMA firma de 7 args): acepta líneas con "generico": true (descripcion, precio_unitario, cantidad — sin producto_id), valida los topes de A.2, inserta en venta_linea con producto_id/costo_unitario null, SIN tocar inventario. Reproduce el cuerpo completo de la función (no solo el diff).
2. En la MISMA migración: corrige registrar_devolucion() (CREATE OR REPLACE) para que, cuando venta_linea.producto_id sea null, NO haga el update de producto ni el insert de movimiento_inventario (sigue registrando la devolucion_linea y el reembolso normal). Este es un bug real que ya existe en el código actual, no opcional.
3. Botón 'Producto libre' en la pantalla de cobro (src/app/(app)/cobro/_components/cobro-client.tsx) + modal con descripción/cantidad/precio (MoneyInput), agrega la línea al carrito local como cualquier otra.
4. Server action en src/lib/cobro/actions.ts que mande generico:true al RPC.
Reglas: candado de dinero completo (tope de precio, validaciones, prueba negativa), 7 bloques de aserciones nuevos en supabase/tests/rls_isolation.sql (ver §A.5), botones/UI sin F-keys ni combos (patrón del proyecto), touch targets ≥44px, tsc/build/db:test verdes, graphify update . al terminar, commit a rama del sprint. No push a `main` sin OK de Abraham."
```

---

## Parte B — Verificador de precios

### B.1 Qué construye
1. Botón **"Consultar precio"** en la pantalla de cobro (mismo lugar que los demás botones de función), abre un modal/panel.
2. Buscador de producto reutilizando **`CampoBusqueda`** (`contentEditable`, el mismo componente que ya resolvió el problema de gestores de contraseñas en `/cobro` — **no crear un `<input>` nativo nuevo**, sería repetir el bug que ya se corrigió).
3. Al elegir un producto: muestra **nombre + precio de venta**, y si tiene precio de mayoreo (Sprint 9), la franja correspondiente — reusar el componente/lógica que ya existe en el carrito para mostrar el nivel de mayoreo.
4. Dos acciones finales: **"Agregar a la venta"** (agrega el producto al carrito actual, mismo camino que buscar+Enter) y **cerrar** (Esc o botón, no agrega nada).
5. **100% lectura:** una sola consulta `select` sobre `producto` (y `precio_nivel` si aplica), respetando RLS existente. **Cero cambios a `crear_venta` ni a ninguna tabla de dinero/inventario.**

### B.2 Rol y candado
No aplica candado de dinero — es una consulta de solo lectura, disponible para cualquier cajero (igual que buscar un producto para venderlo). Sin RPC nueva: una función de servidor de solo lectura en `src/lib/catalogo/actions.ts` o `src/lib/cobro/actions.ts` (la que ya exponga la búsqueda de productos) es suficiente.

### B.3 Verificación
No hay dinero que probar con SQL — verificación por **tests unitarios** de la función de búsqueda (si no existe ya) y **camino feliz en navegador** (≤3 capturas): abrir "Consultar precio" → buscar un producto con nivel de mayoreo → ver ambos precios → "Agregar a la venta" → aparece en el carrito → cerrar sin agregar no deja rastro.

**Comandos verdes:** `tsc --noEmit`, `npm run build`. `graphify update .` al terminar.

### Prompt — Parte B (Verificador de precios)

```
Modelo + nivel: Sonnet 5 · Extra
"Construye 'Verificador de precios' del Sprint 14 (Parte B). Primero lee docs/06-entrega/Sprint_14_Producto_Comun_Verificador_Precios.md §Parte B completo, y src/app/(app)/cobro/_components/campo-busqueda.tsx (el componente de búsqueda que ya resolvió el problema de gestores de contraseñas — reutilízalo, no crees un <input> nativo nuevo).
Qué debe hacer:
1. Botón 'Consultar precio' en la pantalla de cobro (src/app/(app)/cobro/_components/cobro-client.tsx), abre un modal accesible (role=dialog, foco atrapado, Esc cierra).
2. Buscador con CampoBusqueda; al elegir un producto muestra nombre + precio, y precio de mayoreo si el producto tiene niveles (Sprint 9 — revisa cómo el carrito ya muestra esto y reusa el patrón).
3. Acción 'Agregar a la venta' (mismo efecto que buscar+Enter en el buscador principal) y cerrar sin agregar.
4. Es de SOLO LECTURA: ninguna escritura, ningún cambio a crear_venta ni RPCs de dinero.
Reglas: sin F-keys ni combos (botón + clic, patrón del proyecto), touch targets ≥44px, responsive con <style>+media query (nunca prefijos sm:/md:/lg:), WCAG AA claro/oscuro, tsc/build verdes, graphify update . al terminar, commit a rama del sprint. No push a `main` sin OK de Abraham."
```

---

## Decisiones por defecto (Cowork) — reversibles por Abraham

| # | Decisión | Default de Cowork | Alternativa |
|---|---|---|---|
| 1 | Rol para producto común | Cualquier cajero | Restringir a dueño-admin |
| 2 | Tope de precio libre (producto común) | $999,999.00 MXN por línea | Sin tope / tope distinto |
| 3 | Longitud de descripción libre | 60 caracteres | Otro límite |
| 4 | Facturación (clave/categoría SAT de producto común, como hace Eleventa) | **Fuera** — el piloto no factura CFDI (PRD §7) | Agregar cuando un cliente de paga sí facture |
| 5 | Verificador: mostrar costo/margen al cajero | **No** — solo nombre y precio de venta (el cajero no necesita ver costo/margen) | Mostrarlo solo a dueño-admin |

---

## Fuentes
- **Eleventa — Productos comunes** (doc oficial, act. 06-ene-2026): Ctrl+P o botón "Art. común"; descripción + cantidad + precio unitario; advertencia de 100% ganancia falsa en reportes; clave/categoría SAT para facturación. https://eleventa.com/aprender/productos-comunes
- **Eleventa — Verificador de precios** (doc oficial, act. 08-ene-2026): botón Verificador o F9; buscar por código o F10 por descripción; F11 precio de mayoreo; F1 agregar a venta, Esc cancelar. https://eleventa.com/aprender/verificador-de-precios
- [Investigacion_Eleventa.md](../04-investigacion/Investigacion_Eleventa.md) — matriz de paridad, gaps confirmados en la foto de la tienda del papá.
- [Mapa_de_Teclas_Decisiones.md](../02-producto/Mapa_de_Teclas_Decisiones.md) — por qué botón y no F-key/combo; ya preveía estas dos funciones.
- Código de anclaje: `supabase/migrations/20260707000003_reportes_ganancia_honesta.sql` (`crear_venta` vigente), `supabase/migrations/20260712000001_devoluciones.sql` (`registrar_devolucion`, el bug de A.3), `src/lib/reportes/actions.ts` (ganancia honesta, ya tolera `producto_id null`), `src/app/(app)/cobro/_components/campo-busqueda.tsx` (buscador `contentEditable`).

---

## Definition of Done
- [x] **Parte A:** migración con `crear_venta` extendido (líneas genéricas) + `registrar_devolucion` corregido (no truena con `producto_id null`), botón + modal de producto común, server action, 7 bloques de aserciones nuevos en `rls_isolation.sql`, prueba de reportes confirmando `lineasSinCosto`.
- [x] **Parte B:** botón + modal de verificador de precios sobre `CampoBusqueda` (no `<input>` nativo), muestra precio de mayoreo si aplica, "Agregar a la venta" funcional, cero escrituras.
- [x] `tsc` + `build` + `db:test` verdes en ambas partes; caminos felices en navegador (venta con línea libre → reportes "sin costo" → devolución sin tronar; verificador busca → muestra niveles → agrega); `graphify update .`.
- [x] Autorevisión antes de pedir revisión: encontró y corrigió 2 hallazgos reales en el Verificador (touch-target de 36px, foco perdido al elegir un resultado), verificados en vivo.
- [x] Rama `feat/sprint-14-producto-comun-verificador`; **mergeado a `main` con OK de Abraham** ([PR #57](https://github.com/ensoulve/brasa/pull/57)).

---

## Documentos relacionados
[Backlog_Piloto_Comercio.md](Backlog_Piloto_Comercio.md) (§Sprint 14) · [Investigacion_Eleventa.md](../04-investigacion/Investigacion_Eleventa.md) · [Mapa_de_Teclas_Decisiones.md](../02-producto/Mapa_de_Teclas_Decisiones.md) · [Guia_de_Prompts_para_Code.md](../00-equipo/Guia_de_Prompts_para_Code.md) · [../_meta/ESTADO_DEL_PROYECTO.md](../_meta/ESTADO_DEL_PROYECTO.md)
