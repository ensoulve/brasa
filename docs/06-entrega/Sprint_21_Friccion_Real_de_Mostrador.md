# Sprint 21 — Fricciones reales de mostrador (hallazgos de la visita a la tienda)

*Plan de construcción para Code o Fer. Planeación: 27 de julio de 2026 (Cowork + Abraham).*
**Estado:** 📋 **Planeado, listo para construir.** No depende de que el Sprint 20 Parte A esté mergeado (ver notas de independencia en cada parte), aunque C sí puede aprovecharlo si ya está.

> ⚠️ **B y C tocan dinero** (registran movimientos de caja / arman el pago de una venta) — **A y D no**. En los dos casos que sí tocan dinero, la regla es la misma de siempre: **ninguna escritura nueva a tablas de dinero, todo por las RPC `SECURITY DEFINER` que YA EXISTEN** (`registrar_movimiento_caja`, `crear_venta`) — este sprint no crea RPCs nuevas ni migra nada. Si algo obliga a tocar una RPC o el esquema, para y pregunta.

## 0. Por qué existe este sprint

Abraham visitó la tienda del papá (27-jul-2026): probó el agente de impresión, el escáner, la impresora y la caja — todo funcionó — y habló con las cajeras sobre su día a día con el sistema. Cuatro fricciones reales salieron de esa conversación. Las cuatro se verificaron contra el código real (no se documentó ninguna por suposición):

1. El escáner deja de funcionar si el buscador de Cobro no tiene el foco — y hay caminos normales de uso que lo dejan sin foco.
2. No se puede cobrar una venta dividida entre dos formas de pago reales (ej. mitad efectivo, mitad tarjeta) — solo crédito admite una parte en efectivo.
3. Registrar una entrada o salida de efectivo obliga a abandonar la pantalla de Cobro por completo.
4. No hay forma rápida de quitar del catálogo productos viejos que ya no se venden — cajero no ve ningún control para eso.

Los cuatro son reales y confirmados en el código — no hay ningún hallazgo aquí que sea "parece que" o "seguramente".

---

## Parte A — El escáner no escribe si el buscador perdió el foco

**El problema, confirmado:** el lector de código de barras es, para el navegador, un teclado que teclea rapidísimo y termina con Enter. Si el foco NO está en el campo "Escanea o busca…" (`CampoBusqueda` en `cobro-client.tsx`), esas teclas no llegan a ningún control de texto y se pierden en silencio — no pasa nada, ni error ni producto agregado.

Hoy el foco solo se restaura A MANO después de ciertas acciones puntuales (`inputRef.current?.focus()` repetido en varios sitios de `cobro-client.tsx`) — no hay una captura global. Dos caminos de uso normal (no casos raros) lo dejan varado, confirmados leyendo el código:

- El botón **"Volver al ticket"** (regresar del paso "pago" a "carrito") no reenfoca nada.
- Buscar con **clic en la lupa** (no con Enter) cuando el código **"no se encontró"** tampoco reenfoca — el foco se queda en el botón de la lupa.
- Cualquier otro botón de la pantalla que no llame `inputRef.current?.focus()` en su `onClick` tiene el mismo problema en potencia.

**Qué construir:** una captura global en el paso "carrito" (no en "pago", ahí el foco debe quedarse en los controles de pago) que, cuando el foco NO está ya en un campo de texto real y no hay ningún modal abierto (mismo criterio que ya usa el listener de "?" — `estaEnCampoDeTexto()`), reencauce el tecleo al buscador SIN perder el primer carácter. No basta con solo `.focus()`: si el primer carácter del escaneo ya se disparó antes del cambio de foco, se pierde igual — hay que enfocar Y sembrar ese primer carácter en `query` en el mismo evento.

**Lo que NO debe romperse (ya funciona hoy, no tocarlo):**
- Las flechas/Enter/Supr/+/− dentro del carrito (`handleCarritoKeyDown`) cuando un renglón tiene el foco.
- Las flechas/Enter/Escape del dropdown de sugerencias y del buscador de cliente.
- El atajo "?" y Escape del listener global existente.
- Los campos del paso "pago" (recibido, paga ahora, buscador de cliente) — la captura es SOLO para el paso "carrito".

**Verificación puntual (los dos caminos ya confirmados, no inventar otros):**
- Ir a "pago", volver con "Volver al ticket", escanear sin tocar nada con el mouse → el producto se agrega.
- Buscar un código que no exista (clic en la lupa, no Enter), ver "no encontrado", escanear otro código sin tocar nada → se agrega.
- Con el foco en cualquier parte de la página (ej. recién cargada la pantalla, o tras cerrar cualquier modal) escanear directo → se agrega.

---

## Parte B — Entrada/salida de caja, accesible desde Cobro

**El problema, confirmado:** registrar una entrada o salida de efectivo (`registrarMovimientoCaja`, ya existe desde el Sprint 13) solo se puede hacer desde `/turno` → con el turno en el paso "resumen" → dentro de una sección secundaria "Movimientos de caja". Cero atajo de teclado, cero acceso desde `/cobro` (donde el cajero pasa casi todo el tiempo). Para anotar "le di $50 al repartidor" un cajero tiene que abandonar la venta en curso, ir a otra pestaña, y buscar la sección.

**Qué construir:** un botón más en el panel lateral de `/cobro` (mismo patrón visual que "Producto libre"/"Consultar precio", que ya viven ahí en una rejilla 2×2) que abra un modal chico para registrar una entrada o salida — reusa `registrarMovimientoCaja` (`@/lib/turno/actions`) tal cual, sin tocarlo. Solo visible/habilitado cuando hay un turno abierto (`CobroClient` ya solo se monta si `CobroGate` confirmó que hay turno, así que esa condición ya está cubierta — no hace falta un chequeo nuevo).

**Cómo resolver el `turno_id` sin acoplarse al Sprint 20:** llama `turnoAbierto()` (ya existe, server action) al abrir el modal para obtener el turno vigente — no dependas de que el Sprint 20 Parte A esté mergeado. **Si al construir esto el Sprint 20 Parte A YA está en `main`**, aprovecha su patrón offline (`cola-turno.ts`/`turno-local.ts`) para que este nuevo botón funcione igual de bien sin internet que el resto de Cobro; si no está mergeado todavía, que el modal simplemente truene con un mensaje claro si no hay red (mismo comportamiento que `/turno` tiene hoy) — no bloquees este sprint esperando al otro.

**Diseño del modal:** monto + motivo (motivo obligatorio en salida, igual que hoy en `/turno` — no relajar esa regla), confirmar, cerrar. Mismo nivel de cuidado de foco/teclado que `ProductoLibre` (Enter confirma, Escape cierra, ≥44px).

**Verificación:**
- Desde `/cobro`, con un turno abierto, registrar una entrada y una salida sin salir de la pantalla.
- El movimiento aparece después en `/turno` (mismo registro, no uno duplicado).
- Salida sin motivo → bloqueada con el mismo mensaje que ya usa `/turno`.
- Sin turno abierto, el botón no aparece (o está deshabilitado con explicación) — nunca un error confuso.

---

## Parte C — Pago mixto real (dos o más formas en una sola venta)

**El problema, confirmado — y la buena noticia encontrada al revisar el RPC:** hoy los 4 botones de forma de pago (Efectivo/Tarjeta/Transferencia/Crédito) en `cobro-client.tsx` son de selección única — el estado `pagoForma` es un solo valor. Lo único "mixto" que existe es crédito + una parte en efectivo (`abonoAhoraStr`). No hay forma de cobrar, por ejemplo, $60 en efectivo + $40 con tarjeta.

**`crear_venta()` (el RPC) YA acepta esto sin ningún cambio.** Se leyó completo (`supabase/migrations/20260727000001_producto_comun.sql`, la versión vigente): recibe `_pagos` como un arreglo, recorre cada fila, y para `efectivo`/`tarjeta`/`transferencia` simplemente **suma cada una** a `v_total_pagos` sin limitar cuántas filas de esas formas puede haber — la única regla es que `v_total_pagos + v_credito_monto` cuadre exacto con el subtotal. **Esto es 100% un límite de la interfaz, no del candado del dinero — cero migración, cero cambio de RPC.**

**Qué construir:** en el paso "pago", en vez de que elegir una forma reemplace a la anterior, permitir armar una lista de pagos (forma + monto) que sumen el total — mismo patrón que ya existe para crédito+efectivo (`abonoAhora`), generalizado a cualquier combinación de las 3 formas reales (crédito sigue teniendo sus reglas propias — límite, cliente, sobregiro — sin cambiar). Sugerencia de flujo, no receta cerrada: elegir una forma, capturar cuánto de esa forma, "agregar otra forma" si falta cubrir el total, mostrar el restante pendiente en todo momento, y solo habilitar "Cobrar" cuando la suma cuadra exacto (mismo criterio de `puedeConfirmar` que ya existe). El ticket impreso ya soporta un arreglo de `pagos` (`PagoTicket[]`) — no hace falta tocar la impresión.

**Verificación:**
- Cobrar una venta $100 con $60 efectivo + $40 tarjeta en un solo pago → el ticket muestra las dos líneas, el total cuadra.
- El caso de siempre (una sola forma) sigue funcionando exactamente igual, sin un paso extra innecesario para el caso común.
- Crédito + efectivo (el mixto que ya existía) sigue funcionando igual.
- **Nueva prueba en `supabase/tests/rls_isolation.sql`:** una venta con 2 filas de pago reales (ej. efectivo + tarjeta) que sume el total — hoy el RPC lo permite pero no hay ninguna prueba que lo ejercite explícitamente. Agregarla (no es candado nuevo, es cobertura que faltaba).

---

## Parte D — Desactivar productos viejos, en lote

**El problema, confirmado — con matiz:** ya existe `toggleActivo()` (`@/lib/catalogo/actions`) y ya es de un clic, sin diálogo de confirmación, en la tabla de `/catalogo`. Pero: **(1)** la columna del botón está detrás de `{esDueno && (...)}` — un cajero entra a `/catalogo` (los 5 ítems de operación lo incluyen) pero no ve ningún control para desactivar nada; **(2)** es de uno en uno — no existe selección múltiple para "estos 8 productos ya no se venden, quítalos todos" (sí existe selección múltiple para precio en lote, `aplicarPrecioLote`, pero no para activo/inactivo).

**Decisión de Cowork (recomendación, no cerrada — es de Abraham si la quiere cambiar): mantener esto dueño-admin, no dárselo al cajero.** Es la misma gobernanza que ya aplica a precio en lote y ajuste de inventario en esta misma pantalla — un cajero que puede hacer desaparecer productos del catálogo por accidente (o a propósito) es un riesgo mayor que la conveniencia que gana. La fricción real que reportaron las cajeras probablemente es un mensaje para el papá (dueño-admin), no una función que ellas mismas deban tener.

**Qué construir:** generalizar la selección múltiple que ya existe (`seleccionados: Set<string>`, ya usada por precio en lote) para que, con uno o más productos marcados, aparezca también un botón "Desactivar seleccionados (N)" junto al de precio en lote — mismo patrón visual, mismo criterio de un clic sin modal de confirmación (coherente con que el toggle individual tampoco lo pide). Reusa `toggleActivo()` por cada id seleccionado (o, si es más simple del lado del cliente, una sola pasada con `Promise.all`) — sin RPC ni migración nueva.

**Verificación:**
- Marcar 3 productos inactivos-a-ser, clic en "Desactivar seleccionados" → los 3 desaparecen de la vista por default (ya existe el filtro `mostrarInactivos`, no tocarlo) en una sola acción.
- Un cajero (sin `esDueno`) sigue sin ver ningún control de activar/desactivar, individual o en lote.
- El toggle individual de siempre sigue funcionando igual.

---

## Verificación general del sprint

- [ ] Parte A: los 3 casos de escaneo-sin-foco de la lista de arriba, probados a mano.
- [ ] Parte B: entrada y salida de caja registradas desde `/cobro`, visibles después en `/turno`, sin turno abierto no se ofrece la opción.
- [ ] Parte C: venta con 2 formas reales de pago, ticket correcto, prueba nueva en `rls_isolation.sql` en verde.
- [ ] Parte D: selección múltiple + desactivar en lote, permisos sin cambio (cajero sigue sin verlo).
- [ ] `tsc`/`build`/`db:test` verdes.
- [ ] Touch targets ≥44px, sin `sm:`/`md:`/`lg:` de Tailwind, contraste AA en los dos temas.
- [ ] `graphify update .` al terminar.

---

## Prompt — Sprint 21 (Code o Fer)

```
Modelo + nivel: Sonnet 5 · Medio

"Construye el Sprint 21 completo (4 partes independientes entre sí, todas del mismo tamaño chico-mediano). Lee docs/06-entrega/Sprint_21_Friccion_Real_de_Mostrador.md completo primero — cada parte ahí tiene el problema confirmado contra el código real, qué construir, y su verificación puntual. No repito el detalle aquí, solo el resumen de las 4:

PARTE A — Escáner sin foco (src/app/(app)/cobro/_components/cobro-client.tsx): captura global en el paso 'carrito' que reencauza el tecleo al buscador cuando el foco no está en un campo de texto y no hay modal abierto — SIN perder el primer carácter (enfocar Y sembrar el carácter en el mismo evento, no solo .focus()). No toques el paso 'pago' ni las flechas/Enter/Supr ya cableados en el carrito, dropdown o buscador de cliente.

PARTE B — Entrada/salida de caja desde Cobro: nuevo botón en el panel lateral de /cobro (mismo patrón visual que 'Producto libre'/'Consultar precio') que abre un modal chico y llama registrarMovimientoCaja() (@/lib/turno/actions, YA EXISTE, no lo toques). Resuelve el turno_id llamando turnoAbierto() al abrir el modal — no asumas que el Sprint 20 Parte A ya está mergeado; si SÍ lo está en main cuando construyas esto, aprovecha su patrón offline (cola-turno.ts), si no, que truene con mensaje claro sin red (como ya hace /turno hoy). Motivo obligatorio en salida, igual que /turno.

PARTE C — Pago mixto real (src/app/(app)/cobro/_components/cobro-client.tsx, paso 'pago'): permite armar una venta con 2+ formas de pago reales (efectivo/tarjeta/transferencia) que sumen el total — HOY crear_venta() YA lo soporta sin cambios (verificado leyendo supabase/migrations/20260727000001_producto_comun.sql: el RPC ya suma cualquier cantidad de filas efectivo/tarjeta/transferencia en el arreglo _pagos), esto es puramente interfaz. El caso de una sola forma (el de siempre) no debe volverse más lento/con pasos extra. Agrega una prueba en supabase/tests/rls_isolation.sql de una venta con 2 formas reales que sume el total (cobertura que falta, no candado nuevo).

PARTE D — Desactivar productos en lote (src/app/(app)/catalogo/_components/catalogo-client.tsx): generaliza la selección múltiple que YA EXISTE (seleccionados, usada hoy por precio en lote) para agregar un botón 'Desactivar seleccionados (N)' que llama toggleActivo() por cada uno — mismo patrón sin modal de confirmación que el toggle individual. Sigue detrás de esDueno (NO se lo des al cajero — mantén el mismo candado de permiso que ya tienen precio en lote e inventario en esta pantalla).

Reglas: B y C tocan dinero (reusan RPCs YA EXISTENTES, registrar_movimiento_caja y crear_venta — ninguna migración, ningún RPC nuevo); A y D no tocan dinero. Toda escritura sigue por las RPC SECURITY DEFINER de siempre. Touch targets ≥44px; sin sm:/md:/lg: de Tailwind (este repo no los genera); contraste AA en los dos temas; tsc/build/db:test verdes; graphify update . al terminar; commit a rama del sprint (p. ej. feat/sprint-21-friccion-mostrador). No push a main sin OK de Abraham.

Si algo de esto te hace dudar del candado del dinero, PARA y pregunta en vez de improvisar."
```

---

## Documentos relacionados

[Sprint_13_Entradas_Salidas_Caja.md](Sprint_13_Entradas_Salidas_Caja.md) (origen de `registrarMovimientoCaja`) · [Sprint_20_Offline_Local_First.md](Sprint_20_Offline_Local_First.md) (sinergia opcional de la Parte B) · [Investigacion_Eleventa.md](../04-investigacion/Investigacion_Eleventa.md) (paridad de descubribilidad) · [Backlog_Piloto_Comercio.md](Backlog_Piloto_Comercio.md) · [../_meta/ESTADO_DEL_PROYECTO.md](../_meta/ESTADO_DEL_PROYECTO.md)
