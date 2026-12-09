import { test } from "node:test";
import assert from "node:assert/strict";
import { esIdTurnoLocal, puedeOperarTurno } from "./permiso.ts";

const CAJERA = "11111111-1111-1111-1111-111111111111";
const OTRA = "22222222-2222-2222-2222-222222222222";

test("sin turno abierto nadie opera", () => {
  assert.equal(puedeOperarTurno(null, CAJERA, false), false);
  assert.equal(puedeOperarTurno(null, CAJERA, true), false);
});

test("quien abrió el turno lo opera; otra cajera no", () => {
  const turno = { id: "8f0c6a3e-0000-4000-8000-000000000001", cajero_id: CAJERA };
  assert.equal(puedeOperarTurno(turno, CAJERA, false), true);
  assert.equal(puedeOperarTurno(turno, OTRA, false), false);
});

test("el dueño opera el turno de cualquiera", () => {
  const turno = { id: "8f0c6a3e-0000-4000-8000-000000000001", cajero_id: CAJERA };
  assert.equal(puedeOperarTurno(turno, OTRA, true), true);
});

test("un turno abierto sin red (id local, sin cajero) lo opera quien está en la caja", () => {
  const turno = { id: "local-0b7e0c1a-aaaa-4bbb-8ccc-000000000000", cajero_id: null };
  assert.equal(esIdTurnoLocal(turno.id), true);
  assert.equal(puedeOperarTurno(turno, CAJERA, false), true);
});

test("un turno del servidor sin cajero no se le concede a nadie más que al dueño", () => {
  const turno = { id: "8f0c6a3e-0000-4000-8000-000000000001", cajero_id: null };
  assert.equal(puedeOperarTurno(turno, CAJERA, false), false);
  assert.equal(puedeOperarTurno(turno, CAJERA, true), true);
});
