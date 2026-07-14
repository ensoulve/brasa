// Prueba de la lógica pura de tickets en espera (Sprint 12): el consecutivo
// local y el corte de caducidad no dependen de IndexedDB, se prueban solas.
// Importa de en-espera-util.ts (no de en-espera.ts): ese módulo trae el CRUD
// real, con un import relativo a ./db.ts que `node --test` no puede resolver
// fuera de un bundler (Node exige extensión explícita en ESM).
// Corre con `node --test` (ver test:unit en package.json).
import { test } from "node:test";
import assert from "node:assert/strict";
import { estaCaducado, siguienteNumeroDe, type TicketEnEspera } from "./en-espera-util.ts";

function ticket(numero: number): TicketEnEspera {
  return {
    id: `t${numero}`,
    numero,
    creadoEn: 0,
    actualizadoEn: 0,
    carrito: [],
    clienteId: null,
    telefono: "",
  };
}

test("siguienteNumeroDe: arranca en 1 con la lista vacía", () => {
  assert.equal(siguienteNumeroDe([]), 1);
});

test("siguienteNumeroDe: es el máximo numero + 1, sin importar el orden", () => {
  assert.equal(siguienteNumeroDe([ticket(1), ticket(3), ticket(2)]), 4);
});

test("siguienteNumeroDe: un hueco (borrado el 2) no se reusa", () => {
  assert.equal(siguienteNumeroDe([ticket(1), ticket(3)]), 4);
});

const DIA_MS = 24 * 60 * 60 * 1000;

test("estaCaducado: justo en el umbral NO caduca (estrictamente mayor)", () => {
  const ahora = 10 * DIA_MS;
  assert.equal(estaCaducado(ahora - 4 * DIA_MS, 4, ahora), false);
});

test("estaCaducado: un instante después del umbral SÍ caduca", () => {
  const ahora = 10 * DIA_MS;
  assert.equal(estaCaducado(ahora - 4 * DIA_MS - 1, 4, ahora), true);
});

test("estaCaducado: recién actualizado no caduca", () => {
  const ahora = 10 * DIA_MS;
  assert.equal(estaCaducado(ahora, 4, ahora), false);
});

test("estaCaducado: respeta un umbral distinto al default", () => {
  const ahora = 2 * DIA_MS;
  assert.equal(estaCaducado(0, 1, ahora), true);
  assert.equal(estaCaducado(0, 3, ahora), false);
});
