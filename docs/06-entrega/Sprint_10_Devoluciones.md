# Sprint 10 — Devoluciones / cancelación + reimprimir ticket ↩️

*Plan de construcción para Claude Code. Planeación: 11 de julio de 2026 (Cowork).*
**Estado:** 📋 **plan cerrado, listo para construir.** Es el **3º y último paridad-crítico** de la investigación Eleventa (teclado → mayoreo → **devoluciones**). Toca **dinero e inventario**, así que aquí vive el candado. Las decisiones de alcance las cerró **Cowork por defecto** (§8) — **reversibles por Jesús** cuando revise. Dividido en **10A** (devoluciones + corte de caja — todo el riesgo de dinero) y **10B** (reimprimir ticket — sin riesgo).

> **Meta del sprint:** desde una pantalla **"Ventas del día"** poder **devolver un artículo** (parcial) o **cancelar una venta** (completa) — la mercancía **vuelve al inventario**, el reembolso **sale del efectivo del turno actual** (para que el corte cuadre), y todo queda como **historial inmutable + evento compensatorio** (mismo patrón que los reversos de abono/compra que ya construimos). Incluye **reimprimir el ticket** de una venta. Fuente: [Investigacion_Eleventa §9.2](../04-investigacion/Investigacion_Eleventa.md).

---

## 0. Filosofía: partimos de Eleventa, no la copiamos

Eleventa (doc + foto de la tienda del papá) tiene, desde "Ventas del día y Devoluciones": buscar el ticket por folio (o `%` para listar), **devolver artículo** (parcial) o **cancelar venta** (total), ambos **regresan al inventario** y quedan **en el turno actual**; **reimprimir copia**. Regla operativa clave de Eleventa: **las devoluciones de tarjeta/transferencia se reembolsan en efectivo desde caja, para que la salida cuadre en el corte**. Copiamos ese principio (es correcto y simple); lo montamos sobre nuestro modelo inmutable + candado por RPC.

**Lo que NO hacemos en este sprint** (se planean aparte si el papá los pide operando): reembolso a la misma tarjeta (requiere terminal/adquirente); notas de crédito; devolución con motivo obligatorio de merma vs. arrepentimiento (se guarda un motivo libre opcional).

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
1. `tenant` de la sesión; la venta debe ser del tenant y estar `'cobrada'` (no se devuelve una ya cancelada).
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
- **Rol (decidido):** cancelar/devolver = **cajero y dueño-admin** (operación de mostrador, como el cobro), con la restricción fina diferida; candidato a "solo dueño-admin" si se presta a abuso.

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

**Consecuencia (cambio a lo existente):** el filtro `v.estado = 'cobrada'` que agregó [`20260703000002_corte_solo_cobradas.sql`](../../supabase/migrations/20260703000002_corte_solo_cobradas.sql) **para el cálculo de efectivo se retira** y se reemplaza por "resta las devoluciones". Aquel filtro anticipaba "cancelar = quitar la venta del corte"; pero con el **reembolso explícito** ese filtro **doble-descuenta** el caso 1 (quita el ingreso Y resta la salida). El modelo de flujo físico es el correcto y el que usa Eleventa ("la salida en efectivo cuadra el corte").
- El **efectivo esperado** cuenta el efectivo que **físicamente entró** (sin filtrar por estado) menos los reembolsos.
- El **desglose de ventas** (`totales_forma_pago`, `totalVentas`, Reportes) **sí** usa ventas netas / filtra `'cancelada'` — ahí la venta cancelada no cuenta como venta. Son dos preguntas distintas: *"¿cuánto efectivo hay en el cajón?"* (flujo) vs *"¿cuánto vendí?"* (neto).
- `cerrar_turno` gana `total_devoluciones` (o un desglose) congelado en el `turno`, junto a `totales_forma_pago`/`total_abonos`. Y `resumenTurno` (espejo en vivo, `src/lib/turno/actions.ts`) resta las devoluciones del turno igual que hoy netea los reversos de abono (`signo = reverso_abono ? -1 : 1`).

> **Este es el punto que más cuidado pide en la construcción.** Va con pruebas SQL explícitas por cada uno de los cuatro casos de la tabla.

---

## 5. Frontend

### 5.1 Pantalla `/ventas` — "Ventas del día"
- Lista las ventas del **turno abierto** (folio, hora, total, estado, formas de pago), **paginada** (patrón `PAGINA=50` + "Mostrar más", como `/catalogo`). Buscador por **folio**; toggle "todas las de hoy".
- Fila → **detalle**: líneas (con lo ya devuelto por línea), pagos, botones **Devolver** y **Cancelar venta** y **Reimprimir**.
- Etiqueta visible si la venta está **cancelada** o tiene **devoluciones parciales**.
- **Nav + rol:** entra al menú lateral; touch targets ≥44px; teclado (Tab/Enter/Esc), sin F-keys (decisión 9-jul). Anti-look-IA, WCAG AA, claro/oscuro por lectura del componente.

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
5. **Venta a crédito (fiado) no pagada — DIFERIDO en la v1:** devolver aplica solo a ventas **pagadas** (efectivo/tarjeta/transferencia → reembolso en efectivo). Si la venta tiene **saldo a crédito pendiente**, la UI **bloquea** la devolución con aviso ("las devoluciones de ventas fiadas se manejan aparte; ajusta el saldo del cliente en su estado de cuenta"). Así 10A no entrelaza el libro de crédito (Sprint 7) con el candado del corte, y evita el caso raro de "dar efectivo por algo que no se pagó". Se aborda en una iteración posterior.
6. **Venta por peso (granel):** `cantidad` de devolución en **kg** (decimal), redondeo a 3 decimales idéntico a la venta.
7. **Producto con nivel de mayoreo (9A/9B):** el reembolso usa el `precio_unitario` **congelado** de `venta_linea` (que ya guardó el precio del nivel cobrado), no el catálogo actual.
8. **Idempotencia:** doble clic / reintento no debe duplicar la devolución (idempotencia por intento, patrón de `registrar_compra`).

---

## 7. Verificación (protocolo AGENTS.md — el dinero se prueba con aserciones SQL)

**`rls_isolation.sql` (obligatorias):**
- ✅ Aislamiento por tenant de `devolucion`/`devolucion_linea` (no lee/escribe de otro).
- ✅ `insert`/`update`/`delete` directo por PostgREST en `devolucion`/`devolucion_linea` **truena** (`insufficient_privilege`); el RPC **sí** escribe (positiva).
- ✅ Devolución sube existencia por la cantidad exacta + deja `movimiento_inventario` tipo `'devolucion'` positivo.
- ✅ Reembolso = `precio_unitario` congelado × cantidad (no el catálogo actual, aunque el precio del producto haya cambiado).
- ✅ **Anti-sobre-devolución:** `cantidad > pendiente` truena; dos devoluciones que juntas exceden lo vendido, la segunda truena.
- ✅ Devolución total marca `venta.estado='cancelada'`; parcial la deja `'cobrada'`.
- ✅ **Corte (los 4 casos de §4):** efectivo esperado correcto para venta efectivo cancelada mismo turno, venta tarjeta cancelada, venta de turno anterior devuelta hoy, y devolución parcial. **← el corazón del sprint.**
- ✅ Venta por peso: devolución en kg cuadra con redondeo a 3 decimales.
- ✅ (si se implementa el caso crédito) devolución de venta a crédito abona al cliente, no da efectivo.

**Camino feliz (una vez, base real):** vender 5 de un producto → en `/ventas` abrir la venta → devolver 2 → ver existencia +2, reembolso correcto, efectivo esperado del turno baja → cancelar otra venta completa → ver `'cancelada'` + inventario devuelto → reimprimir un ticket. ≤5 capturas. Claro/oscuro y responsive por diseño (lectura del componente).

**Cierre:** `tsc` / `next build` / `npm run db:test` verdes.

---

## 8. Decisiones tomadas (defaults de Cowork — **reversibles por Jesús**)

Cerradas por defecto para que el plan sea construible sin bloquear a Jesús. Todas son de bajo compromiso: si al revisar prefiere otra, se cambia sin re-arquitectura.

1. **Ventas a crédito no pagadas → DIFERIDO.** La v1 solo devuelve ventas **pagadas** (reembolso en efectivo); una venta con saldo a crédito pendiente se **bloquea** en la UI con aviso. Mantiene 10A enfocado en el candado del corte, sin entrelazar el libro de crédito. *(Cambio fácil después: permitir que la devolución abone a la cuenta del cliente.)*
2. **Rol → cajero + dueño-admin.** Como el cobro; es operación de mostrador. Candidato a "solo dueño-admin" si se abusa.
3. **Ventana → cualquier venta histórica.** La lista por defecto muestra el turno abierto; el reembolso siempre pega en el **turno actual**.
4. **Motivo → opcional** (texto libre).
5. **Offline → exigen conexión** (no se encolan; una devolución a ciegas sin validar "pendiente" es riesgosa). Reimprimir sí funciona offline.
6. **Dividir → sí: 10A** (devoluciones + corte, todo el riesgo de dinero) **y 10B** (reimprimir, sin riesgo). Reimprimir se puede cerrar aparte.

---

## 9. DoD

- [ ] Migración `<siguiente-correlativo>_devoluciones.sql`: `devolucion` + `devolucion_linea` (RLS + candado revoke), `movimiento_inventario` tipo `'devolucion'`, `registrar_devolucion()` `SECURITY DEFINER`, y **corte por flujo de efectivo** en `cerrar_turno` (retira el filtro de estado para el efectivo, resta devoluciones) con `turno.total_devoluciones` congelado.
- [ ] Pruebas SQL en verde, **incluidos los 4 casos de corte** + las negativas de escritura directa.
- [ ] `/ventas` (lista + detalle, paginada), devolver parcial, cancelar total, con confirmación de dos toques y aviso de reembolso en efectivo.
- [ ] `resumenTurno` (espejo en vivo) resta las devoluciones del efectivo esperado.
- [ ] Reimprimir ticket (marca "REIMPRESIÓN"), por el camino de impresión existente.
- [ ] Tipos (`Devolucion`, `DevolucionLinea`, `TipoMovimientoInventario += 'devolucion'`) y actions.
- [ ] Camino feliz verificado contra la base real; `tsc`/`build`/`db:test` verdes.
- [ ] Revisado por Jesús.

## 10. Desglose (historias, en orden)

**10A — Devoluciones + corte (todo el riesgo de dinero):**
1. **Datos + candado (el corazón):** migración (tablas + RPC `registrar_devolucion` + tipo de movimiento) y el **cambio de corte por flujo de efectivo**. Pruebas SQL (aislamiento, negativas, anti-sobre-devolución, precio congelado, y **los 4 casos de corte**).
2. **Tipos + actions + `/ventas` lista y detalle** (solo lectura primero).
3. **Devolver parcial + cancelar total** (UI + wiring al RPC) + refresco del resumen de turno + bloqueo de ventas a crédito (§8.1) y de offline.
4. **Verificación + camino feliz + cierre** de 10A.

**10B — Reimprimir (sin riesgo, independiente):**
5. **Reimprimir ticket** (reconstruye el `TicketVenta` guardado, marca "REIMPRESIÓN", por el camino de impresión existente). Se puede construir y cerrar aparte.

---

## 11. Nota de arquitectura (por qué este esquema)

La devolución es un **evento compensatorio inmutable**, exactamente como el `reverso_abono` del crédito (Sprint 7) y el `marcar_compra_pendiente` de compras (Sprint 9): la historia (venta, líneas, pagos) **no se reescribe**, se **agrega** un hecho que la compensa. Eso mantiene el libro auditable y hace trivial responder "¿qué se devolvió y cuándo?". El único punto no obvio es el **corte de caja**, donde el modelo correcto es **flujo de efectivo físico** (entró − salió), no "filtra ventas canceladas" — porque el reembolso es una salida real del cajón y modelarlo como flujo evita el doble-conteo y cubre tarjeta, turnos anteriores y parciales de un solo tiro. Concentrar toda la migración y las pruebas SQL en la historia 1 mantiene el riesgo de dinero en un solo lugar revisable, y deja la UI y el reimprimir como capas de bajo riesgo encima.
