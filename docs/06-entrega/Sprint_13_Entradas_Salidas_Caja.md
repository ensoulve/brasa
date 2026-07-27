# Sprint 13 — Movimientos de efectivo: entradas / salidas de caja ↔️

*Plan de construcción para Claude Code. Planeación: 15 de julio de 2026 (Cowork).*
**Estado:** 📝 **PLANEADO — listo para construir.** Toca **dinero/corte** (no inventario), así que aquí también vive el candado: escritura solo por RPC `SECURITY DEFINER`, con prueba negativa en `rls_isolation.sql`. Las decisiones de alcance las cierra **Cowork por defecto** (§7) — **reversibles por Abraham**. Es un **gap real de paridad con Eleventa** confirmado en la foto de la tienda del papá y en la doc oficial. Único sprint del bloque sin división en partes: es acotado.

> **Meta del sprint:** poder **meter** y **sacar** dinero del cajón **fuera de las ventas** (inyectar cambio, pagar al repartidor/proveedor de la caja, retiro parcial a la caja fuerte), con **motivo**, y que cada movimiento **ajuste el efectivo esperado del corte** — sumando las entradas, restando las salidas. Todo queda como **historial inmutable** dentro del turno, mismo patrón de candado que devoluciones (Sprint 10) y abonos (Sprint 7). Fuente: [Investigacion_Eleventa](../04-investigacion/Investigacion_Eleventa.md) + doc oficial (§8 Fuentes).

---

## 0. Filosofía: partimos de Eleventa, no la copiamos

Eleventa tiene, desde el mostrador, botones de **Entrada** y **Salida** de efectivo. Su pantalla (doc oficial, §8):
- Captura **monto** + **comentario/razón**; si es pago a proveedor, el nombre va en el comentario.
- Lista los **movimientos del turno en curso** (hora, descripción, monto).
- Permite **cancelar un movimiento** capturado por error (con confirmación).
- Opción avanzada de **límite de efectivo en caja** (avisa o bloquea al superar un tope) — **NO** entra en este sprint (ver "Lo que NO hacemos").

Eleventa trata estos movimientos, las **devoluciones en efectivo** y los **abonos de crédito** como la **misma familia**: "movimientos de caja" que se listan juntos y ajustan el contado del turno. Nuestro corte por **flujo de efectivo físico** (Sprint 10 §4) ya está montado exactamente sobre esa idea — este sprint solo **agrega dos sumandos más** a la fórmula del efectivo esperado. Copiamos el principio (correcto y estándar contable); lo montamos sobre nuestro modelo inmutable + candado por RPC.

### 0.1 Cómo lo hacen otros POS (validación cruzada, 15-jul)
No inventamos el modelo: **Eleventa, Loyverse y Square coinciden** en lo esencial, lo que nos da confianza en el diseño.

| | Eleventa | Loyverse (*Shift → Cash management*) | Square (*Cash drawer session*) |
|---|---|---|---|
| Nombres | Entrada / Salida | **Pay In / Pay Out** | **Paid In / Paid Out** |
| Entrada = | tener cambio disponible | agregar efectivo sin venta (dar cambio) | agregar efectivo fuera de venta |
| Salida = | retiro parcial / pago a proveedor | sacar efectivo fuera de venta/reembolso (gastos chicos) | retirar efectivo fuera de venta |
| Captura | monto + comentario/razón | monto + razón | monto + **descripción** |
| En el corte | descuenta del contado; se lista con devoluciones/abonos | el turno registra apertura, pay in/out, ventas efvo, reembolsos, cierre | esperado = inicio + ventas efvo − reembolsos **+ pay in − pay out** |
| ¿Editar/borrar? | permite **cancelar** un movimiento | inmutable en el reporte | **"no se puede editar ni borrar"** una vez registrado |

**Convergencias que confirman nuestras decisiones:**
- **Fórmula del corte idéntica a Square:** `esperado = fondo + ventas efvo − reembolsos + entradas − salidas`. Es justo lo que hace nuestro §3.3.
- **Inmutabilidad:** Square directamente **no deja editar ni borrar**; nuestro modelo es el punto medio de Eleventa+Square — historia inmutable **pero** con "cancelar" como **reverso** compensatorio (§2.3), lo mejor de ambos (auditable y corregible sin reescribir).
- **Todos** capturan **monto + texto**. Nuestra única regla más estricta es hacer el **motivo obligatorio en salidas** (los tres lo dejan opcional) — decisión deliberada de rendición de cuentas, **reversible** (§7).
- **Todos** lo cuelgan del **turno/shift**, no de una entidad global — por eso nuestro `movimiento_caja.turno_id` es `NOT NULL`.

**Lo que NO hacemos en este sprint** (se planean aparte si el papá los pide operando):
- **Límite de efectivo en caja** (aviso/bloqueo por tope). Es configuración avanzada; el piloto no lo necesita todavía. Reversible.
- **Categorías/catálogo de motivos** (proveedor, gasto, retiro…). Motivo **libre de texto** por ahora, como Eleventa en su modo simple.
- **Impresión de un vale** del movimiento en la impresora térmica. Posible después; no bloquea el corte. (Si Abraham lo quiere, es un add-on chico sobre `escpos.ts`, no toca dinero.)
- **Abrir el cajón** al registrar el movimiento. Se puede sumar luego (el agente ya sabe abrir cajón); no es parte del candado de dinero.

---

## 1. Qué construye

1. **Registrar entrada** de efectivo (dinero que **entra** al cajón fuera de una venta): inyección de cambio/fondo, devolución de un préstamo, etc. **Suma** al efectivo esperado.
2. **Registrar salida** de efectivo (dinero que **sale** del cajón fuera de un reembolso de venta): pago al repartidor/proveedor desde caja, retiro parcial a la caja fuerte, gasto menor. **Resta** al efectivo esperado.
3. **Motivo** por movimiento: **obligatorio en salidas** (rendición de cuentas — a dónde fue el dinero), **opcional en entradas**. Texto libre.
4. **Lista de movimientos del turno** en curso (hora, tipo, motivo, monto con signo), visible en la pantalla de turno.
5. **Cancelar un movimiento** capturado por error, con confirmación de dos toques — como evento compensatorio inmutable (no borra la fila; ver §2.3), solo dentro del **turno abierto**.
6. **Integración al corte:** `cerrar_turno` y `resumenTurno` (espejo en vivo) suman entradas y restan salidas al `efectivo_esperado`; se congela un snapshot al cerrar. El desglose del corte muestra los dos renglones nuevos.

---

## 2. Modelo de datos (movimiento inmutable + candado de dinero)

**Principio (igual que venta/devolución/abono):** un movimiento de caja **nunca se edita ni se borra**. "Cancelar" es un **evento compensatorio** que anula el efecto (§2.3). Escritura **solo por RPC** `SECURITY DEFINER`; `revoke insert/update/delete` a `authenticated` + RLS por tenant + prueba negativa.

### 2.1 Tabla `movimiento_caja`
```
id           uuid pk default gen_random_uuid()
tenant_id    uuid not null → tenant           on delete cascade
turno_id     uuid not null → turno            -- SIEMPRE dentro de un turno abierto (a diferencia de venta/devolución, aquí es NOT NULL: un movimiento de caja no existe sin caja abierta)
tipo         text not null check (tipo in ('entrada','salida','reverso_entrada','reverso_salida'))
monto        integer not null check (monto > 0) -- centavos, SIEMPRE positivo; el signo lo da el tipo
motivo       text                             -- libre; obligatorio para 'salida' (validado en el RPC, no por CHECK, para dar buen mensaje)
usuario_id   uuid → perfil
reverso_de   uuid → movimiento_caja           -- si es un reverso, apunta al movimiento anulado (null en los normales)
idempotencia uuid                             -- doble clic / reintento no duplica (mismo mecanismo que venta/devolución)
created_at   timestamptz not null default now()
```
Índices: `(tenant_id, created_at desc)`, `(turno_id)`, único parcial `(tenant_id, idempotencia) where idempotencia is not null`, único parcial `(reverso_de) where reverso_de is not null` (un movimiento se reversa **una sola vez**).

**Candado:** `enable row level security`; `grant select`; `revoke insert, update, delete from authenticated`; policy `select` por `tenant_id = current_tenant_id()`. **Sin** grant de escritura directa — toda escritura pasa por los RPC de §3.

### 2.2 Efecto de cada `tipo` sobre el efectivo esperado
| tipo | signo en el corte |
|---|---|
| `entrada` | **+monto** |
| `salida` | **−monto** |
| `reverso_entrada` | **−monto** (anula una entrada) |
| `reverso_salida` | **+monto** (anula una salida) |

Neto por turno = `Σ(entrada) − Σ(salida) − Σ(reverso_entrada) + Σ(reverso_salida)`. Equivalente compacto: cada fila aporta `+monto` si `tipo ∈ (entrada, reverso_salida)` y `−monto` si `tipo ∈ (salida, reverso_entrada)`.

### 2.3 "Cancelar" = reverso, no delete
Igual que `reverso_abono` (Sprint 7): cancelar un movimiento inserta un **nuevo** `movimiento_caja` de tipo `reverso_entrada`/`reverso_salida` con `reverso_de = id` del original y el mismo `monto`. La historia queda intacta; el neto se anula. El índice único sobre `reverso_de` impide cancelar dos veces el mismo movimiento.

---

## 3. RPCs (única puerta de escritura)

Tres funciones `SECURITY DEFINER`, `set search_path = public`, `grant execute … to authenticated`.

### 3.1 `registrar_movimiento_caja(_turno_id uuid, _tipo text, _monto integer, _motivo text, _idempotencia uuid) returns movimiento_caja`
- Valida `current_tenant_id()` no null; **rol** (ver §4); `_tipo in ('entrada','salida')` (los reversos NO se crean por aquí); `_monto > 0`.
- **Motivo obligatorio en salida:** si `_tipo='salida'` y `trim(_motivo)` vacío/null → `raise exception 'Indica el motivo de la salida de efectivo.'`.
- El turno debe ser del tenant y estar **`abierto`** (un movimiento no entra a un corte ya cerrado). Si no → truena.
- **Idempotencia** antes de escribir (mismo patrón que `registrar_devolucion`): si ya existe un movimiento con esa `idempotencia`, lo devuelve sin crear otro.
- Inserta la fila y la devuelve.

### 3.2 `cancelar_movimiento_caja(_movimiento_id uuid, _idempotencia uuid) returns movimiento_caja`
- Valida tenant + rol. Carga el movimiento original `for update` (serializa cancelaciones concurrentes).
- El original debe existir, ser del tenant, ser de tipo `entrada`/`salida` (no se reversa un reverso) y su `turno` estar **`abierto`** (no se toca un corte cerrado). Si ya tiene un reverso (índice único) → truena con mensaje claro.
- Inserta el `reverso_entrada`/`reverso_salida` correspondiente con `reverso_de` + mismo `monto` + `turno_id`, y lo devuelve. Idempotencia opcional.

### 3.3 `cerrar_turno(...)` — **CREATE OR REPLACE, misma firma**
Extiende el §4 de Sprint 10 (`20260712000001_devoluciones.sql`). Añade el neto de caja al efectivo esperado y congela snapshots:
```
v_mov_caja := Σ firmado de movimiento_caja del turno   -- (+entrada −salida −rev_entrada +rev_salida)
v_efectivo_esperado := fondo_inicial
                     + v_efectivo_ventas      -- efectivo físico de ventas (sin filtrar estado)
                     + v_efectivo_abonos      -- abonos efectivo netos de reversos
                     - v_devoluciones         -- reembolsos en efectivo (Sprint 10)
                     + v_mov_caja             -- NUEVO: entradas − salidas (netas de reversos)
```
Congela dos columnas nuevas en `turno`: `total_entradas_caja integer` y `total_salidas_caja integer` (netas de reversos, cada una ≥ 0), para que el corte cerrado muestre el desglose sin recomputar. (Alternativa: una sola `total_movimientos_caja` con signo; se eligen **dos** para que el corte impreso liste "Entradas +X / Salidas −Y" por separado, como Eleventa.)

> **Regla de oro (AGENTS.md):** cualquier cambio a `cerrar_turno` re-verifica los **casos de corte existentes** (efectivo, tarjeta, devoluciones, abonos) además de los nuevos — la función es el corazón del dinero.

---

## 4. Rol: ¿quién puede meter/sacar efectivo? (decisión de Abraham)

**Default de Cowork (reversible):** **cajero y dueño-admin** pueden registrar entradas y salidas.

Razonamiento: a diferencia de la **devolución** (que bloqueamos a dueño-admin porque regresa dinero de una venta ya cobrada), meter/sacar cambio y pagar al repartidor es una **operación de mostrador** que el cajero necesita hacer en el momento, sin esperar al dueño. En el piloto el papá **es** el dueño-operador, así que en la práctica da igual; la decisión pesa cuando haya un cajero empleado distinto del dueño.

**Salvaguardas que sí ponemos** para mantener la rendición de cuentas sin bloquear la operación:
- **Motivo obligatorio en salidas** (a dónde fue el dinero).
- Cada movimiento guarda `usuario_id` (quién lo hizo) y `created_at` (cuándo) — auditable en el corte.
- La **cancelación** también queda registrada (reverso inmutable con su propio autor).

**Perilla para Abraham (§7):** si prefieres que **solo el dueño-admin** pueda registrar **salidas** (el vector de fraude real), es un `if` en el RPC — dilo y lo cambiamos. Las entradas casi nunca se restringen.

---

## 5. Frontend

**Dónde vive:** dentro de la pantalla de **Turno** (`src/app/(app)/turno/_components/turno-client.tsx`), en el paso `resumen` (turno abierto) — es el lugar natural: ahí ya se ve el efectivo esperado en vivo. Se agrega una sección "Movimientos de caja" con dos botones (**Entrada** / **Salida**) y la lista del turno. **No** se crea una ruta nueva.

- **Acciones de servidor** en `src/lib/turno/actions.ts` (o un `movimientos/actions.ts` hermano): `registrarMovimientoCaja`, `cancelarMovimientoCaja`, y un `listarMovimientosCaja(turnoId)` de solo lectura (RLS filtra por tenant). Wrappers delgados sobre los RPC, como `cerrarTurno`.
- **Captura:** un `MoneyInput` (reusar `@/components/ui/money-input`, ya selecciona todo al enfocar) + campo de motivo. Botón Entrada y botón Salida. Validación de monto > 0 en cliente, motivo requerido en salida (el RPC es la verdad, el cliente solo adelanta el mensaje).
- **Lista:** hora, tipo (icono Lucide + etiqueta, **sin emojis**), motivo, monto con signo y color (`--color-success`/entrada, `--destructive`/salida — texto chico usa `--muted-foreground`, no `--faint`). Botón "Cancelar" por fila (confirmación de dos toques); las filas ya reversadas se muestran tachadas/atenuadas, no desaparecen.
- **Espejo en el corte:** `resumenTurno` devuelve `totalEntradasCaja`/`totalSalidasCaja` y los descuenta/suma en `efectivoEsperado`; el bloque `resumen` y el bloque `corte` (turno cerrado) de `turno-client.tsx` muestran los renglones "Entradas (efectivo) +X" y "Salidas (efectivo) −Y" **antes** del "Efectivo esperado", junto a Devoluciones. Reusar el patrón de los renglones de `total_devoluciones` que ya existen (líneas ~212 y ~303 del componente).

**Reglas de UI del proyecto (no negociables):** sin F-keys (teclado universal Enter/Esc + botones); touch targets ≥44px en controles operativos; responsive con `<style>`+media query, **nunca** prefijos `sm:`/`md:`/`lg:`; WCAG AA en claro y oscuro; anti-look-IA (color plano, hairlines, sin glow). Ver [Guia_de_Prompts_para_Code.md](../00-equipo/Guia_de_Prompts_para_Code.md).

---

## 6. Verificación (protocolo de dinero, AGENTS.md)

**El dinero se prueba con aserciones SQL**, no con capturas. Bloques nuevos en `supabase/tests/rls_isolation.sql`:

1. **Candado:** `insert/update/delete` directo a `movimiento_caja` como `authenticated` **truena** (escritura solo por RPC).
2. **Aislamiento por tenant:** un tenant no ve los `movimiento_caja` de otro.
3. **Gate de rol:** según la decisión §4 (si se restringe salida a dueño, el cajero truena al sacar; entrada sí).
4. **Entrada suma / salida resta** al `efectivo_esperado` de `cerrar_turno` (caso base: fondo + 1 entrada + 1 salida → esperado correcto).
5. **Motivo obligatorio en salida:** salida sin motivo **truena**; con motivo pasa.
6. **Cancelación = reverso que anula el neto:** registrar salida, cancelarla → el `efectivo_esperado` vuelve a como si no hubiera pasado; la fila original **sigue** existiendo (historia inmutable) + hay un `reverso_salida`.
7. **Anti-doble-cancelación:** cancelar dos veces el mismo movimiento **truena** (índice único sobre `reverso_de`).
8. **Idempotencia:** misma `idempotencia` no duplica el movimiento.
9. **Turno cerrado es intocable:** registrar/cancelar contra un turno `cerrado` **truena**.
10. **No rompe lo viejo:** re-correr los **casos de corte existentes** (efectivo, tarjeta, devoluciones, abonos de Sprint 10) da idéntico resultado con `total_entradas_caja`/`total_salidas_caja` en 0 cuando no hay movimientos.

**Migración additiva/idempotente** (`create table if not exists`, `add column if not exists`, `create or replace`) para poder aplicarla a la base del piloto con `db:push` sin romper datos. **Camino feliz en navegador** (≤5 capturas): abrir turno → registrar una entrada y una salida con motivo → verlas en la lista → ver el efectivo esperado moverse → cancelar una → cerrar turno y ver el desglose en el corte.

**Comandos verdes:** `tsc --noEmit`, `npm run build`, `npm run db:test`. `graphify update .` al terminar.

---

## 7. Decisiones por defecto (Cowork) — reversibles por Abraham

| # | Decisión | Default de Cowork | Alternativa |
|---|---|---|---|
| 1 | **Rol para registrar** | Cajero **y** dueño-admin (operación de mostrador) | Solo dueño-admin para **salidas** (vector de fraude) |
| 2 | **Motivo** | Obligatorio en **salida**, opcional en entrada | Obligatorio en ambas / catálogo de motivos |
| 3 | **Límite de efectivo en caja** | **Fuera** de este sprint | Agregarlo (aviso/bloqueo por tope) |
| 4 | **Vale impreso del movimiento** | **Fuera** (no bloquea el corte) | Imprimir vale térmico por `escpos.ts` |
| 5 | **Abrir cajón al registrar** | **Fuera** | Disparar apertura de cajón (el agente ya sabe) |
| 6 | **Snapshot en el corte** | Dos columnas separadas (entradas / salidas) | Una sola columna con signo |

---

## 8. Fuentes
- **Eleventa — Entradas y salidas de caja** (doc oficial, act. 06-ene-2026): botones Entrada/Salida, monto + comentario/razón, lista de movimientos del turno, cancelar movimiento, límite de efectivo. https://eleventa.com/aprender/entradas-y-salidas
- **Loyverse — Shift Management / Cash management** (Pay In = agregar efectivo sin venta; Pay Out = sacar efectivo fuera de venta/reembolso; el turno registra apertura, pay in/out, ventas, reembolsos, cierre): https://help.loyverse.com/help/shift-management-loyverse-pos · https://support.loyverse.com/en/articles/1030617-shift-management
- **Square — Cash drawer / Cash management** (Pay In/Out con monto + descripción; esperado = inicio + ventas efvo − reembolsos + pay in − pay out; **no se puede editar ni borrar** un movimiento): https://squareup.com/help/us/en/article/5152-cash-drawer-management · https://squareup.com/help/us/en/article/8344-start-and-end-a-cash-drawer-session
- [Investigacion_Eleventa.md](../04-investigacion/Investigacion_Eleventa.md) — foto de la tienda del papá + funciones de referencia.
- [Sprint_10_Devoluciones.md §4](Sprint_10_Devoluciones.md) — corte por **flujo de efectivo físico**, la base sobre la que este sprint suma dos sumandos. La propia doc de Sprint 10 (§0) ya anticipó "conecta con entradas/salidas: mismo concepto".
- Código de anclaje: `supabase/migrations/20260712000001_devoluciones.sql` (`cerrar_turno`, patrón de candado + RPC), `src/lib/turno/actions.ts` (`resumenTurno`, espejo en vivo), `src/app/(app)/turno/_components/turno-client.tsx` (UI del corte).

---

## Definition of Done
- [ ] Migración `movimiento_caja` (tabla + candado + índices), `cerrar_turno` extendido (+ `total_entradas_caja`/`total_salidas_caja`), additiva/idempotente, aplicada a la base del piloto.
- [ ] RPCs `registrar_movimiento_caja` / `cancelar_movimiento_caja` (`SECURITY DEFINER`, rol, motivo, idempotencia, turno abierto).
- [ ] Acciones de servidor + UI en la pantalla de Turno (registrar entrada/salida, lista, cancelar) con las reglas de UI del proyecto.
- [ ] `resumenTurno` + bloques `resumen`/`corte` muestran entradas/salidas y ajustan el efectivo esperado.
- [ ] 10 bloques de aserciones nuevos en `rls_isolation.sql` (candado, aislamiento, rol, suma/resta, motivo, reverso, anti-doble, idempotencia, turno cerrado, no-rompe-lo-viejo).
- [ ] `tsc` + `build` + `db:test` verdes; camino feliz en navegador; `graphify update`.
- [ ] Rama del sprint; **sin push/merge a `main` sin OK de Abraham**.
