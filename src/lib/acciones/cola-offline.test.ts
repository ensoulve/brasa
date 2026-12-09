// Cola offline (auditoría 9-dic-2026, M4 y B10). Lógica pura; corre con
// `npm run test:unit`.
import { test } from "node:test";
import assert from "node:assert/strict";
import { CODIGO_OTRA_SESION, CODIGO_OTRA_TIENDA, motivoDeEspera } from "./dueno-operacion.ts";
import { rpcIdempotente } from "./rpc-idempotente.ts";

const sesion = { tenantId: "t1", usuarioId: "u1" };

test("M4: una operación solo sube con la sesión de quien la hizo, en su tienda", () => {
  assert.equal(motivoDeEspera({ tenantId: "t1", usuarioId: "u1" }, sesion), null);
  assert.equal(motivoDeEspera({ tenantId: "t1", usuarioId: "u2" }, sesion), CODIGO_OTRA_SESION);
  assert.equal(motivoDeEspera({ tenantId: "t2", usuarioId: "u1" }, sesion), CODIGO_OTRA_TIENDA);
  // Otra tienda pesa más que otra persona.
  assert.equal(motivoDeEspera({ tenantId: "t2", usuarioId: "u2" }, sesion), CODIGO_OTRA_TIENDA);
  // Encolada antes del cambio (sin dueño) o "subir a mi nombre": sube.
  assert.equal(motivoDeEspera(undefined, sesion), null);
  assert.equal(motivoDeEspera(null, sesion), null);
});

test("B10: si el segundo envío choca con el índice único, se reintenta una vez y regresa lo ya creado", async () => {
  let llamadas = 0;
  const r = await rpcIdempotente(async () => {
    llamadas++;
    return llamadas === 1
      ? { data: null, error: { code: "23505", message: "duplicate key value violates unique constraint" } }
      : { data: { id: "venta-1" }, error: null };
  });
  assert.equal(llamadas, 2);
  assert.deepEqual(r, { data: { id: "venta-1" }, error: null });
});

test("B10: cualquier otro resultado no se reintenta", async () => {
  for (const respuesta of [
    { data: { id: "x" }, error: null },
    { data: null, error: { code: "P0001", message: "El carrito está vacío." } },
  ]) {
    let llamadas = 0;
    const r = await rpcIdempotente(async () => {
      llamadas++;
      return respuesta;
    });
    assert.equal(llamadas, 1);
    assert.deepEqual(r, respuesta);
  }
});

test("B10: un segundo choque no se reintenta sin fin", async () => {
  let llamadas = 0;
  const r = await rpcIdempotente(async () => {
    llamadas++;
    return { data: null, error: { code: "23505", message: "dup" } };
  });
  assert.equal(llamadas, 2);
  assert.equal(r.error?.code, "23505");
});
