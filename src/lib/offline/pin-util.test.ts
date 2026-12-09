// Prueba de la lógica pura del PIN local (Sprint 20 · Parte A1): hash/verify
// vía WebCrypto (global desde Node 19+, sin mocks) y el bloqueo creciente.
// Corre con `node --test` (ver test:unit en package.json).
import { test } from "node:test";
import assert from "node:assert/strict";
import { calcularBloqueo, esPinValido, generarSal, hashPin, verificarPin } from "./pin-util.ts";

test("esPinValido: acepta 4 a 6 dígitos", () => {
  assert.equal(esPinValido("1234"), true);
  assert.equal(esPinValido("123456"), true);
  assert.equal(esPinValido("12345"), true);
});

test("esPinValido: rechaza fuera de rango o no numérico", () => {
  assert.equal(esPinValido("123"), false);
  assert.equal(esPinValido("1234567"), false);
  assert.equal(esPinValido("12a4"), false);
  assert.equal(esPinValido(""), false);
  assert.equal(esPinValido("12 34"), false);
});

test("hashPin + verificarPin: el PIN correcto verifica true", async () => {
  const sal = generarSal();
  const hash = await hashPin("4321", sal);
  assert.equal(await verificarPin("4321", sal, hash), true);
});

test("verificarPin: un PIN incorrecto verifica false", async () => {
  const sal = generarSal();
  const hash = await hashPin("4321", sal);
  assert.equal(await verificarPin("0000", sal, hash), false);
});

test("verificarPin: la MISMA sal con distinto PIN produce hashes distintos", async () => {
  const sal = generarSal();
  const h1 = await hashPin("111111", sal);
  const h2 = await hashPin("222222", sal);
  assert.notEqual(h1, h2);
});

test("generarSal: dos sales generadas no se repiten (al azar real)", () => {
  assert.notEqual(generarSal(), generarSal());
});

test("hashPin: la MISMA sal y PIN con sal DISTINTA producen hash distinto (la sal sí importa)", async () => {
  const h1 = await hashPin("123456", generarSal());
  const h2 = await hashPin("123456", generarSal());
  assert.notEqual(h1, h2);
});

test("calcularBloqueo: antes del 5º intento fallido no bloquea", () => {
  assert.equal(calcularBloqueo(1, 0), null);
  assert.equal(calcularBloqueo(4, 0), null);
});

test("calcularBloqueo: el 5º intento bloquea 1 minuto", () => {
  const ahora = 1_000_000;
  assert.equal(calcularBloqueo(5, ahora), ahora + 60_000);
});

test("calcularBloqueo: el bloqueo crece (se duplica) con cada intento adicional", () => {
  const ahora = 0;
  assert.equal(calcularBloqueo(5, ahora), 60_000);
  assert.equal(calcularBloqueo(6, ahora), 120_000);
  assert.equal(calcularBloqueo(7, ahora), 240_000);
});

test("calcularBloqueo: tiene un tope (no crece para siempre)", () => {
  const ahora = 0;
  const bloqueo = calcularBloqueo(20, ahora);
  assert.equal(bloqueo, 30 * 60_000);
});
