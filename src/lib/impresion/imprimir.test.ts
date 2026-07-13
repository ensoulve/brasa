// Prueba del despacho por versión (Sprint 11A). La decisión de a qué camino va
// la impresión es una función pura (caminoImpresion) — se prueba sin red ni DOM.
// Corre con `node --test` (ver test:unit en package.json).
import { test } from "node:test";
import assert from "node:assert/strict";
import { caminoImpresion, VERSION_AGENTE_CRUDO } from "./camino.ts";

test("sin agente (version null) → navegador", () => {
  assert.equal(caminoImpresion(null), "navegador");
});

test("agente v1 (viejo) → camino JSON legado", () => {
  assert.equal(caminoImpresion(1), "json");
});

test("agente v2 (tonto) → bytes crudos", () => {
  assert.equal(caminoImpresion(2), "crudo");
});

test("agente futuro (v3+) → bytes crudos (sigue soportando /imprimir-crudo)", () => {
  assert.equal(caminoImpresion(3), "crudo");
  assert.equal(caminoImpresion(99), "crudo");
});

test("el umbral de crudo es exactamente VERSION_AGENTE_CRUDO", () => {
  assert.equal(VERSION_AGENTE_CRUDO, 2);
  assert.equal(caminoImpresion(VERSION_AGENTE_CRUDO - 1), "json");
  assert.equal(caminoImpresion(VERSION_AGENTE_CRUDO), "crudo");
});
