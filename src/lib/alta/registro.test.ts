import { test } from "node:test";
import assert from "node:assert/strict";
import { normalizarCodigo, problemaConRegistro, tipoDeCodigo } from "./registro.ts";

test("normaliza como la base: mayúsculas y sin guiones ni espacios", () => {
  assert.equal(normalizarCodigo(" t7km-x3vd hp9t-abcd "), "T7KMX3VDHP9TABCD");
});

test("distingue código de tienda y de empleado; rechaza el resto", () => {
  assert.equal(tipoDeCodigo("T7KM-X3VD-HP9T-ABCD"), "tienda");
  assert.equal(tipoDeCodigo("e7km-x3vd-hp9t-abcd"), "empleado");
  assert.equal(tipoDeCodigo("X7KM-X3VD-HP9T-ABCD"), null);
  assert.equal(tipoDeCodigo("T7KM-X3VD-HP9T"), null);
  assert.equal(tipoDeCodigo("T0KM-X3VD-HP9T-ABCD"), null, "0 no está en el alfabeto");
});

test("la tienda solo se exige con código de tienda", () => {
  const base = { codigo: "E7KM-X3VD-HP9T-ABCD", tienda: "", nombre: "Ana", correo: "ana@tienda.mx" };
  assert.equal(problemaConRegistro(base), null);
  assert.match(problemaConRegistro({ ...base, codigo: "T7KM-X3VD-HP9T-ABCD" }) ?? "", /tienda/);
  assert.equal(problemaConRegistro({ ...base, codigo: "T7KM-X3VD-HP9T-ABCD", tienda: "Abarrotes Don Chuy" }), null);
});

test("exige nombre y correo válidos", () => {
  const base = { codigo: "E7KM-X3VD-HP9T-ABCD", tienda: "", nombre: "Ana", correo: "ana@tienda.mx" };
  assert.match(problemaConRegistro({ ...base, nombre: "  " }) ?? "", /nombre/);
  assert.match(problemaConRegistro({ ...base, correo: "ana" }) ?? "", /correo/);
  assert.match(problemaConRegistro({ ...base, codigo: "nada" }) ?? "", /código/);
});
