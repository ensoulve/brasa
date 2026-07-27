# Sprint 10 — Devoluciones / cancelación + reimprimir ticket ↩️

*Plan de construcción para Claude Code. Planeación: 11 de julio de 2026 (Cowork).*
**Estado:** ✅ **CERRADO — 10A + 10B + 10C construidos, verificados y en `main`** (PR #34, #35, #36). Plan revisado 11-jul con **investigación web de la doc oficial de Eleventa** (§12 Fuentes). Es el **3º y último paridad-crítico** de la investigación Eleventa (teclado → mayoreo → **devoluciones**). Toca **dinero e inventario**, así que aquí vive el candado. Las decisiones de alcance las cerró **Cowork por defecto** (§8) — **reversibles por Abraham** cuando revise. Dividido en **10A** (devoluciones de ventas pagadas + corte de caja — el riesgo del corte), **10B** (devoluciones de ventas a **crédito** — reduce el saldo del cliente) y **10C** (reimprimir ticket — sin riesgo).

> **Meta del sprint:** desde una pantalla **"Ventas del día"** poder **devolver un artículo** (parcial) o **cancelar una venta** (completa) — la mercancía **vuelve al inventario**, el reembolso **sale del efectivo del turno actual** (para que el corte cuadre), y todo queda como **historial inmutable + evento compensatorio** (mismo patrón que los reversos de abono/compra que ya construimos). Incluye **reimprimir el ticket** de una venta. Fuente: [Investigacion_Eleventa §9.2](../04-investigacion/Investigacion_Eleventa.md).

---

## 0. Filosofía: partimos de Eleventa, no la copiamos

Eleventa (doc oficial + foto de la tienda del papá) tiene, desde "Ventas del día y Devoluciones": buscar el ticket por folio (o `%` para listar), **devolver artículo** (parcial) o **cancelar venta** (total), ambos **regresan al inventario** y quedan **en el turno actual**; **reimprimir copia**. Reglas operativas clave (confirmadas en la doc oficial, §12):
- **Reembolso de tarjeta/transferencia/cheque → en efectivo desde caja**, para que la salida quede registrada en el corte.
- **Las devoluciones en efectivo se descuentan de los ingresos de contado** del turno, y se listan **junto a entradas/salidas de efectivo y pagos de crédito** — Eleventa las trata como **un movimiento de caja** más (esto valida nuestro modelo de "flujo de efectivo" del §4 y **conecta con el Sprint 12** de entradas/salidas: mismo concepto).
- **Sí soporta devoluciones de ventas a crédito** (lo agregaron como función) — la devolución **reduce la deuda del cliente** (nota de crédito), no da efectivo (§6.5, parte **10B**).

Copiamos esos principios (correctos y estándar contable); los montamos sobre nuestro modelo inmutable + candado por RPC.

**Lo que NO hacemos en este sprint** (se planean aparte si el papá los pide operando): reembolso a la misma tarjeta (requiere terminal/adquirente); factura/nota de crédito CFDI (el dueño usa el portal SAT — decidido); motivo obligatorio de merma vs. arrepentimiento (se guarda un motivo libre opcional).

---

## 1. Qué construye

1. **Pantalla "Ventas del día"** (`/ventas`): lista las ventas (por defecto las del **turno abierto**; buscador por **folio** y opción "ver todas las de hoy"). Cada fila abre el **detalle** (líneas, pagos, folio, hora).
2. **Devolver artículo (parcial):** desde el detalle, elegir **cuántas unidades de qué línea** regresar (ej. 2 de 5). El servidor recalcula el reembolso del precio **congelado en `venta_linea`** (nunca del cliente), sube existencia, registra la devolución en el turno actual.
3. **Cancelar venta (total):** devolver **todo lo que queda** de la venta de un golpe (equivale a una devolución de todas las líneas por su cantidad pendiente). Marca la venta como `cancelada` (semántica de reportes).
4. **Reimprimir ticket:** reconstruye el `TicketVenta` de una venta desde lo ya guardado (`venta` + `venta_linea` + `pago`) y lo reenvía por el **mismo camino de impresión** (agente Go / impresión por navegador). Sin tocar dinero ni inventario — historia independiente, sin riesgo.

---

## 2. Modelo de datos (reversa: venta inmutable + evento compensatorio)

**Principio (igual que crédito/compras):** la venta, sus líneas y sus pagos **nunca se editan ni se borran**. Una devolución es un **evento nuevo** que compensa. El inventario sube con un movimiento nuevo; el efectivo del corte se ajusta por el flujo real (§4).

### 2.1 Tabla `devolucion` (cabecera, inmutable)
```
id           uuid pk
tenant_id    uuid not null → tenant
venta_id     uuid not null → venta          -- la venta original que se devuelve
turno_id     uuid          → turno          -- turno ABIERTO al hacer la devolución (mejor esfuerzo, como venta)
total        integer not null               -- centavos reembolsados (recalculado en el servidor)
motivo       text                           -- libre, opcional
usuario_id   uuid          → perfil
created_at   timestamptz not null default now()
```

### 2.2 Tabla `devolucion_linea` (qué se regresó, con precio congelado)
```
id              uuid pk
devolucion_id   uuid not null → devolucion
tenant_id       uuid not null → tenant
venta_linea_id  uuid not null → venta_linea -- la línea original (ancla el "cuánto queda por devolver")
producto_id     uuid not null → producto
nombre          text not null               -- snapshot
precio_unitario integer not null            -- copiado de venta_linea (el realmente cobrado, incl. nivel de mayoreo)
cantidad        numeric(12,3) not null check (cantidad > 0)  -- lo que se devuelve (positivo)
importe         integer not null            -- round(precio_unitario * cantidad)
created_at      timestamptz not null default now()
```
> `precio_unitario` se copia del `venta_linea` (que ya congela el precio real, incluido el nivel de mayoreo de 9A) — así un cambio posterior de catálogo no altera un reembolso histórico. Misma filosofía que `venta_linea` vs `producto.precio`.

### 2.3 `movimiento_inventario` — nuevo tipo `'devolucion'`
El `check (tipo in ('venta','entrada','merma','ajuste'))` gana **`'devolucion'`**. Una devolución inserta un movimiento con **cantidad positiva** (entra al inventario) y `venta_id` poblado (traza a la venta original). Es la contraparte exacta del movimiento `'venta'` (negativo) que dejó `crear_venta`.

### 2.4 `venta.estado`
`EstadoVenta` ya es `'cobrada' | 'cancelada'`. Una **cancelación total** pone `estado='cancelada'` (para Reportes y para la etiqueta en la UI). Una **devolución parcial** deja la venta en `'cobrada'` (sigue siendo una venta, solo que con parte devuelta). **Ojo:** el estado NO gobierna el corte de efectivo (ver §4, es la decisión más delicada del sprint).

### 2.5 Cuánto queda por devolver (invariante anti-sobre-devolución)
Por cada `venta_linea`, lo **pendiente** = `venta_linea.cantidad − Σ(devolucion_linea.cantidad de esa línea)`. El RPC valida `cantidad_a_devolver ≤ pendiente`. Nunca se puede devolver más de lo vendido, ni dos veces lo mismo.

---

## 3. RPC `registrar_devolucion()` — el candado del dinero e inventario

**Igual regla que `crear_venta` (AGENTS.md):** tabla que mueve dinero/inventario → escritura **solo** por función `SECURITY DEFINER`, revocando el grant directo a `authenticated`. El cliente manda **qué líneas y cuántas unidades** (por `venta_linea_id` + cantidad), **jamás un monto**; el servidor recalcula todo.

```
registrar_devolucion(_venta_id uuid, _lineas jsonb, _motivo text default null) returns devolucion
  -- _lineas = [{ "venta_linea_id": uuid, "cantidad": numeric }]
```
Cuerpo (SECURITY DEFINER, `set search_path = public`):
1. **Rol:** `if not public.has_rol('dueno_admin') then raise exception ... insufficient_privilege` (solo dueño-admin, decisión de Abraham). `tenant` de la sesión; la venta debe ser del tenant y estar `'cobrada'` (no se devuelve una ya cancelada).
2. Resolver el **turno abierto actual** (mejor esfuerzo, igual criterio que `crear_venta`: por `auth.uid()` + ventana de tiempo; si no hay, `turno_id` null — no bloquea, pero la UI sí exige turno abierto para operar).
3. Por cada línea pedida: cargar la `venta_linea` (debe pertenecer a `_venta_id`), calcular **pendiente**, validar `0 < cantidad ≤ pendiente`. Recalcular `importe = round(venta_linea.precio_unitario * cantidad)`. Acumular `total`.
4. Insertar `devolucion` + `devolucion_linea` (con `precio_unitario` copiado).
5. Por cada línea: `update producto set existencia = existencia + cantidad` + `insert movimiento_inventario (tipo='devolucion', cantidad=+cantidad, venta_id=_venta_id)`.
6. Si tras esta devolución **toda** la venta quedó devuelta (todas las líneas con pendiente 0) → `update venta set estado='cancelada'`.
7. Devolver la fila `devolucion`.

**Candado (no negociable):**
- `revoke insert, update, delete on devolucion, devolucion_linea from authenticated;` + solo `grant execute` del RPC. Prueba negativa: un `insert` directo por PostgREST truena con `insufficient_privilege`.
- `movimiento_inventario` ya está revocada (Sprint 5) — la devolución escribe ahí solo vía este RPC.
- `venta`/`venta_linea` siguen bajo su candado de Sprint 3 (el RPC, `SECURITY DEFINER`, es quien puede tocar `venta.estado`).
- El reembolso (`total`) se recalcula **siempre** del `precio_unitario` congelado; un `venta_linea_id` de otra venta/tenant, o `cantidad > pendiente`, **truena** (no cae en silencio).
- **Rol (decidido por Abraham, 11-jul):** cancelar/devolver = **SOLO dueño-admin** — regresar dinero es acción financiera, no de mostrador. El RPC verifica `has_rol('dueno_admin')` al inicio (paso 1) y truena `insufficient_privilege` si no, mismo patrón que `ajustar_inventario`/`marcar_compra_pagada`/`revertir_abono`. Prueba negativa obligatoria: un cajero NO puede devolver.

---

## 4. Corte de turno — la decisión delicada (el reembolso es salida de efectivo)

**El problema:** ¿cómo afecta una devolución al corte de caja? Marcar la venta `'cancelada'` **no basta** y, peor, **doble-cuenta**. Analizando el flujo físico del cajón caso por caso:

| Caso | Entró | Salió (reembolso efectivo) | Efectivo esperado correcto |
|---|---|---|---|
| Venta **efectivo** $100, cancelada **mismo turno** | +100 | −100 | fondo (neto 0) |
| Venta **tarjeta** $100, cancelada mismo turno | 0 (fue tarjeta) | −100 | fondo − 100 |
| Venta efectivo $100 en turno **T1 (cerrado)**, devuelta en **T2** | (contó en T1) | −100 en T2 | fondo_T2 + ventas_T2 − 100 |
| Devolución **parcial** 2 de 5 (efectivo) | +500 | −200 | fondo + 300 |

La fórmula que cuadra los cuatro es **flujo de efectivo físico**, no filtro por estado:
```
efectivo_esperado = fondo_inicial
                  + Σ(pagos forma='efectivo' de las ventas del turno)   -- lo que entró
                  + Σ(abonos efectivo del turno, neto de reversos)       -- crédito (Sprint 7)
                  − Σ(devoluciones del turno)                            -- reembolsos, siempre en efectivo
```

> **Validado con la doc oficial de Eleventa (§12):** *"las devoluciones en efectivo se descuentan de los ingresos de contado"* y se registran como un movimiento del corte. Es exactamente esta fórmula — no una invención nuestra.

**Consecuencia (cambio a lo existente):** el filtro `v.estado = 'cobrada'` que agregó [`20260703000002_corte_solo_cobradas.sql`](../../supabase/migrations/20260703000002_corte_solo_cobradas.sql) **para el cálculo de efectivo se retira** y se reemplaza por "resta las devoluciones". Aquel filtro anticipaba "cancelar = quitar la venta del corte"; pero con el **reembolso explícito** ese filtro **doble-descuenta** el caso 1 (quita el ingreso Y resta la salida). El modelo de flujo físico es el correcto y el que usa Eleventa ("la salida en efectivo cuadra el corte").
- El **efectivo esperado** cuenta el efectivo que **físicamente entró** (sin filtrar por estado) menos los reembolsos.
- El **desglose de ventas** (`totales_forma_pago`, `totalVentas`, Reportes) **sí** usa ventas netas / filtra `'cancelada'` — ahí la venta cancelada no cuenta como venta. Son dos preguntas distintas: *"¿cuánto efectivo hay en el cajón?"* (flujo) vs *"¿cuánto vendí?"* (neto).
- `cerrar_turno` gana `total_devoluciones` (o un desglose) congelado en el `turno`, junto a `totales_forma_pago`/`total_abonos`. Y `resumenTurno` (espejo en vivo, `src/lib/turno/actions.ts`) resta las devoluciones del turno igual que hoy netea los reversos de abono (`signo = reverso_abono ? -1 : 1`).

> **Este es el punto que más cuidado pide en la construcción.** Va con pruebas SQL explícitas por cada uno de los cuatro casos de la tabla.

> **Nota de diseño (visto en la investigación):** Eleventa lista las devoluciones en efectivo **junto a las entradas/salidas de efectivo** (Sprint 12) y los pagos de crédito, como **movimientos de caja** de un mismo tipo. Al construir 10A, la tabla `devolucion` y el cálculo del corte quedan de forma que el **Sprint 12** pueda sumar sus entradas/salidas al mismo `efectivo_esperado` sin re-arquitectura (idealmente un concepto común `movimiento_caja`, o al menos un corte que sume/reste una lista de movimientos con signo). No sobre-construir 12 aquí, pero **dejar la puerta abierta**.

---

## 5. Frontend

### 5.1 Pantalla `/ventas` — "Ventas del día"
- Lista las ventas del **turno abierto** (folio, hora, total, estado, formas de pago), **paginada** (patrón `PAGINA=50` + "Mostrar más", como `/catalogo`). Buscador por **folio**; toggle "todas las de hoy".
- Fila → **detalle**: líneas (con lo ya devuelto por línea), pagos, botones **Devolver** y **Cancelar venta** y **Reimprimir**.
- Etiqueta visible si la venta está **cancelada** o tiene **devoluciones parciales**.
- **Nav + rol:** entra al menú lateral **solo para dueño-admin** (como `/reportes` y `/panel`: `requireRol("dueno_admin")` en la página + el ítem del nav gateado por rol) — devolver/cancelar es acción de dueño (decisión de Abraham, 11-jul); el cajero no ve `/ventas`. Touch targets ≥44px; teclado (Tab/Enter/Esc), sin F-keys (decisión 9-jul). Anti-look-IA, WCAG AA, claro/oscuro por lectura del componente.

### 5.2 Devolver / Cancelar (UI)
- **Devolver:** por línea, selector de cantidad a devolver (máx = pendiente), muestra el **reembolso calculado** (espejo local; el servidor manda). Confirmación de **dos toques** (como "Cancelar venta" del cobro), sin diálogos del navegador.
- **Cancelar venta:** un botón que devuelve todo lo pendiente; confirmación de dos toques. Deshabilitado si ya está cancelada o sin pendiente.
- Tras la acción: refrescar detalle + el resumen del turno (el efectivo esperado baja).
- **Aviso operativo** en la UI cuando la venta se pagó con tarjeta/transferencia: *"El reembolso sale en efectivo de la caja"* (regla Eleventa, evita descuadres).

### 5.3 Reimprimir ticket
- Reconstruir el `TicketVenta` desde `venta`+`venta_linea`+`pago` con el **mismo `construirTicket`** que usa el cobro, y reenviarlo por el camino de impresión existente (agente Go en papel / impresión por navegador). Marcar la copia como **"REIMPRESIÓN"** en el encabezado (para no confundir con el original). Sin tocar dinero.

### 5.4 Offline
Devoluciones **exigen turno abierto y conexión** (mueven inventario y efectivo con validación de servidor) — a diferencia de la venta, **no** se encolan offline en esta versión (una devolución a ciegas sin poder validar "pendiente" es riesgosa). Si no hay red, la UI lo dice y bloquea. Reimprimir sí funciona offline (usa datos ya cargados). *(Decidido: exigen conexión.)*

---

## 6. Casos borde

1. **Sobre-devolución:** `cantidad > pendiente` de la línea → **truena**. Devolver dos veces la misma unidad es imposible (el pendiente ya bajó).
2. **Venta ya cancelada:** no se puede devolver otra vez → truena.
3. **Devolución parcial que completa la venta:** al llegar todas las líneas a pendiente 0, la venta pasa a `'cancelada'` sola.
4. **Venta de un turno anterior (cerrado):** se puede devolver; el reembolso pega en el **turno actual** (no reabre el corte viejo). Si no hay turno abierto, la UI bloquea.
5. **Venta a crédito (fiado) — se INCLUYE (parte 10B): TODO va a la cuenta del cliente, NUNCA efectivo, NUNCA toca el corte.** *(Decisión de Abraham, 11-jul: fiado ya pagado → **saldo a favor**, no reembolso en efectivo.)* Eleventa soporta devolver ventas a crédito; la devolución es una **nota de crédito** que reduce la cuenta del cliente. Mecánica (10B, patrón `movimiento_cuenta` del Sprint 7), **simple porque no hay caso "parte en efectivo":**
   - **Cualquier venta con componente a crédito** (tiene un `cargo` en `movimiento_cuenta`): la devolución genera **un solo movimiento** que **baja el saldo** del cliente por el importe devuelto — es la "nota de crédito". **No mueve efectivo → no toca el corte.**
   - Si el cliente ya había pagado (su saldo baja por debajo de 0), **queda como saldo a favor** (crédito para su próxima compra) — mismo concepto que el saldo a favor que ya permite el abono (Sprint 7). No se abre el cajón.
   - **Tope:** la nota de crédito no puede bajar el saldo por más de lo que **esa venta aportó** (su `cargo`); la anti-sobre-devolución por línea (10A) ya limita la cantidad.
   - **En 10A** una venta con componente a crédito se **bloquea** con aviso hasta que 10B lo habilite — así el riesgo del corte (10A) no se entrelaza con el del libro de crédito (10B).
   - **Corte:** como la nota de crédito **no** es reembolso en efectivo, **NO** se resta del corte. El corte de 10A resta solo las devoluciones **en efectivo** (ventas pagadas) → 10B debe marcar sus devoluciones como "a cuenta" para que el cálculo del corte las excluya (una columna/flag en `devolucion`).
6. **Venta por peso (granel):** `cantidad` de devolución en **kg** (decimal), redondeo a 3 decimales idéntico a la venta.
7. **Producto con nivel de mayoreo (9A/9B):** el reembolso usa el `precio_unitario` **congelado** de `venta_linea` (que ya guardó el precio del nivel cobrado), no el catálogo actual.
8. **Idempotencia:** doble clic / reintento no debe duplicar la devolución (idempotencia por intento, patrón de `registrar_compra`).

---

## 7. Verificación (protocolo AGENTS.md — el dinero se prueba con aserciones SQL)

**`rls_isolation.sql` (obligatorias):**
- ✅ Aislamiento por tenant de `devolucion`/`devolucion_linea` (no lee/escribe de otro).
- ✅ `insert`/`update`/`delete` directo por PostgREST en `devolucion`/`devolucion_linea` **truena** (`insufficient_privilege`); el RPC **sí** escribe (positiva).
- ✅ **Rol:** un **cajero** que llama `registrar_devolucion()` **truena** (`insufficient_privilege`); un **dueño-admin** sí puede (positiva).
- ✅ Devolución sube existencia por la cantidad exacta + deja `movimiento_inventario` tipo `'devolucion'` positivo.
- ✅ Reembolso = `precio_unitario` congelado × cantidad (no el catálogo actual, aunque el precio del producto haya cambiado).
- ✅ **Anti-sobre-devolución:** `cantidad > pendiente` truena; dos devoluciones que juntas exceden lo vendido, la segunda truena.
- ✅ Devolución total marca `venta.estado='cancelada'`; parcial la deja `'cobrada'`.
- ✅ **Corte (los 4 casos de §4):** efectivo esperado correcto para venta efectivo cancelada mismo turno, venta tarjeta cancelada, venta de turno anterior devuelta hoy, y devolución parcial. **← el corazón del sprint.**
- ✅ Venta por peso: devolución en kg cuadra con redondeo a 3 decimales.
- ✅ **(10B) Devolución de venta a crédito baja el saldo del cliente por el importe devuelto, NO da efectivo ni toca el corte** (movimiento en `movimiento_cuenta`); no se puede bajar el saldo por debajo de lo que esa venta aportó.

**Camino feliz (una vez, base real):** vender 5 de un producto → en `/ventas` abrir la venta → devolver 2 → ver existencia +2, reembolso correcto, efectivo esperado del turno baja → cancelar otra venta completa → ver `'cancelada'` + inventario devuelto → reimprimir un ticket. ≤5 capturas. Claro/oscuro y responsive por diseño (lectura del componente).

**Cierre:** `tsc` / `next build` / `npm run db:test` verdes.

---

## 8. Decisiones tomadas (defaults de Cowork — **reversibles por Abraham**)

Cerradas por defecto para que el plan sea construible sin bloquear a Abraham. Todas son de bajo compromiso: si al revisar prefiere otra, se cambia sin re-arquitectura.

1. **Ventas a crédito → INCLUIDAS en 10B** *(corregido con la investigación: Eleventa sí las soporta).* La devolución de una venta a crédito **reduce el saldo del cliente** (nota de crédito, patrón `movimiento_cuenta` de Sprint 7), no da efectivo. Se hace en **10B** para no entrelazar el riesgo del libro de crédito con el del corte de efectivo (10A); en 10A esas ventas se bloquean con aviso hasta que 10B las habilite. Detalle en §6.5.
2. **Rol → SOLO dueño-admin** *(decidido por Abraham, 11-jul — antes era el default "cajero + dueño").* Devolver/cancelar regresa efectivo del cajón = acción financiera, no de mostrador; consistente con el gateo de `marcar_compra_pagada`/`revertir_abono`. El cajero le pide al dueño que lo haga.
3. **Ventana → cualquier venta histórica.** La lista por defecto muestra el turno abierto; el reembolso siempre pega en el **turno actual**.
4. **Motivo → opcional** (texto libre).
5. **Offline → exigen conexión** (no se encolan; una devolución a ciegas sin validar "pendiente" es riesgosa). Reimprimir sí funciona offline.
6. **Dividir → sí, en tres:** **10A** (devoluciones de ventas pagadas + corte de caja), **10B** (devoluciones de ventas a crédito → reduce el saldo), **10C** (reimprimir, sin riesgo). Cada parte con su riesgo acotado y revisable por separado (patrón 9A/9B). *(Ajustado con la investigación: el crédito pasó de "diferido" a su propia parte 10B.)*

---

## 9. DoD

- [x] Migración `20260712000001_devoluciones.sql`: `devolucion` + `devolucion_linea` (RLS + candado revoke), `movimiento_inventario` tipo `'devolucion'`, `registrar_devolucion()` `SECURITY DEFINER`, y **corte por flujo de efectivo** en `cerrar_turno` (retira el filtro de estado para el efectivo, resta devoluciones) con `turno.total_devoluciones` congelado. *(Aplicada a la base del piloto con `db:push`; additiva/idempotente.)*
- [x] Pruebas SQL en verde, **incluidos los 4 casos de corte** + las negativas de escritura directa. *(También: gate de rol cajero/dueño, precio congelado, anti-sobre-devolución, idempotencia, peso con redondeo, aislamiento por tenant.)*
- [x] `/ventas` (lista + detalle, paginada), devolver parcial, cancelar total, con confirmación de dos toques y aviso de reembolso en efectivo. Ítem de nav gateado a dueño-admin; bloqueo de crédito y offline.
- [x] `resumenTurno` (espejo en vivo) resta las devoluciones del efectivo esperado (expone `efectivoEsperado`/`totalDevoluciones`).
- [x] **(10B)** Devolución de venta a crédito baja el saldo del cliente (nota de crédito en `movimiento_cuenta`, `a_cuenta=true`), **sin tocar efectivo ni el corte**; fiado ya pagado → **saldo a favor** (sin caso "parte en efectivo", decisión de Abraham 11-jul); pruebas SQL del saldo, del corte intacto y de la anti-sobre-devolución. Migración `20260712000002_devolucion_credito.sql` (additiva/idempotente, aplicada con `db:push`). `tsc`/`build`/`db:test` verdes. **Mergeado a `main` ([PR #35](https://github.com/ensoulve/brasa/pull/35)).**
- [x] **(10C)** Reimprimir ticket (marca "REIMPRESIÓN"), por el camino de impresión existente. Reconstruye el `TicketVenta` desde lo guardado (`venta`+`venta_linea`+`pago`), sello opcional `reimpresion?` (golden del agente Go intactos), marcado en navegador (`recibo-termico.tsx`) y papel (`escpos.go` + test golden). No toca dinero/inventario. **Mergeado a `main` ([PR #36](https://github.com/ensoulve/brasa/pull/36)).**
- [x] Tipos (`Devolucion`, `DevolucionLinea`, `TipoMovimientoInventario += 'devolucion'`) y actions (`src/lib/ventas/actions.ts`).
- [x] `tsc`/`build`/`db:test` verdes. **Camino feliz verificado en navegador contra la base real** (12-jul, sesión dueño-admin): venta 3×$100 efectivo (folio C1-000047) → efectivo esperado subió a $1,300 → devolución parcial de 1 ("Devuelta parcial", "Ya devuelto −$100", confirmación de dos toques) → cancelar el resto ("Cancelada", "Devuelto 3 · Quedan 0") → **efectivo esperado de vuelta a $1,000 con "−$300.00 en devoluciones"** (flujo de efectivo §4, sin doble-conteo). Inventario neto 0.
- [x] Revisado por Abraham (OK para merge tras el camino feliz en navegador) → **mergeado a `main` (PR #34) y desplegado**.

## 10. Desglose (historias, en orden)

**10A — Devoluciones de ventas PAGADAS + corte (el riesgo del corte):**
1. **Datos + candado (el corazón):** migración (tablas `devolucion`/`devolucion_linea` + RPC `registrar_devolucion` + tipo de movimiento `'devolucion'`) y el **cambio de corte por flujo de efectivo**. Pruebas SQL (aislamiento, negativas, anti-sobre-devolución, precio congelado, y **los 4 casos de corte**).
2. **Tipos + actions + `/ventas` lista y detalle** (solo lectura primero).
3. **Devolver parcial + cancelar total** (UI + wiring al RPC) + refresco del resumen de turno. En 10A: **bloquear** ventas con saldo a crédito pendiente (aviso) y offline.
4. **Verificación + camino feliz + cierre** de 10A.

**10B — Devoluciones de ventas a CRÉDITO (reduce el saldo, patrón Sprint 7):**
5. Extender `registrar_devolucion`: si la venta tiene componente a crédito (`cargo` en `movimiento_cuenta`), generar **una nota de crédito** en `movimiento_cuenta` que **baja el saldo** del cliente por el importe devuelto (puede dejarlo en **saldo a favor** — decisión de Abraham 11-jul; sin caso "parte en efectivo"). **No toca efectivo ni el corte:** marca la devolución como "a cuenta" (columna/flag) para que el corte de 10A la **excluya** de la resta de efectivo. Quitar el bloqueo de 10A. Pruebas SQL del saldo (baja por el importe; puede ir a saldo a favor; no altera el corte). UI: mostrar que la devolución fue **"a la cuenta"** en vez de efectivo.

**10C — Reimprimir (sin riesgo, independiente):**
6. **Reimprimir ticket** (reconstruye el `TicketVenta` guardado, marca "REIMPRESIÓN", por el camino de impresión existente). Se puede construir y cerrar aparte.

---

## 11. Nota de arquitectura (por qué este esquema)

La devolución es un **evento compensatorio inmutable**, exactamente como el `reverso_abono` del crédito (Sprint 7) y el `marcar_compra_pendiente` de compras (Sprint 9): la historia (venta, líneas, pagos) **no se reescribe**, se **agrega** un hecho que la compensa. Eso mantiene el libro auditable y hace trivial responder "¿qué se devolvió y cuándo?". El único punto no obvio es el **corte de caja**, donde el modelo correcto es **flujo de efectivo físico** (entró − salió), no "filtra ventas canceladas" — porque el reembolso es una salida real del cajón y modelarlo como flujo evita el doble-conteo y cubre tarjeta, turnos anteriores y parciales de un solo tiro. Concentrar toda la migración y las pruebas SQL en 10A mantiene el riesgo del corte en un solo lugar revisable, deja el crédito (10B) como una capa acotada sobre base probada, y el reimprimir (10C) sin riesgo.

---

## 12. Fuentes (investigación web, 11-jul-2026)

Doc oficial de Eleventa + estándar contable de devoluciones/notas de crédito, consultados al revisar este plan (además de [Investigacion_Eleventa §9.2](../04-investigacion/Investigacion_Eleventa.md), del 7-jul con el manual + foto de la tienda):

- [Ventas, devoluciones y cancelaciones — eleventa.com](https://eleventa.com/aprender/ventas-devoluciones-y-cancelaciones) — flujo: buscar por folio/`%`, devolver artículo (parcial) vs cancelar venta (total), ambos al inventario, reembolso de tarjeta en efectivo desde caja.
- [Nuevo sistema de corte y soporte para turnos — eleventa.com](https://eleventa.com/blog/nuevo-sistema-de-corte-y-soporte-para-turnos) — las devoluciones en efectivo se listan junto a entradas/salidas y pagos de crédito, y **se descuentan de los ingresos de contado** (valida el §4).
- [Actualización: cancela ventas y devuelve artículos — eleventa.com](https://eleventa.com/blog/actualizacion-conoce-cuanto-vende-cada-cajero-cancela-ventas-y-devuelve-articulos) — devolver artículo "se regresa a inventario y ya no cuenta para el corte".
- [Actualizaciones y devoluciones en ventas a crédito — eleventa.com](https://eleventa.com/blog/actualizaciones-automaticas-y-devoluciones-en-ventas-a-credito) — Eleventa **sí** permite devolver ventas a crédito (motivó la parte 10B).
- [Proteger la cancelación de ventas — foro eleventa](https://puntodeventa.uservoice.com/forums/13335-sugerencias-para-eleventa-punto-de-venta/suggestions/330771-proteger-la-cancelaci%C3%B3n-de-ventas) — usuarios piden control de permisos para cancelar (Eleventa no lo trae por defecto) → sustenta el rol y el "candidato a solo dueño-admin".
- Estándar contable de **nota de crédito** por devolución (reduce la cuenta por cobrar del cliente; o reembolso en efectivo si ya se pagó): [Odoo — notas de crédito](https://www.odoo.com/documentation/14.0/es/applications/finance/accounting/receivables/customer_invoices/credit_notes.html), [Business Central — devoluciones de ventas](https://learn.microsoft.com/es-mx/dynamics365/business-central/sales-how-process-sales-returns-cancellations).
