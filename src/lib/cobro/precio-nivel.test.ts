// Prueba unitaria del helper de niveles (Sprint 9B). Lógica pura, sin navegador.
// Corre con `node --test` (Node 24 hace type-stripping nativo, sin deps): ver el
// script `test:unit` en package.json.
import { test } from "node:test";
import assert from "node:assert/strict";
import { resolverNivelId, nivelPorId, siguienteNivelManual } from "./precio-nivel.ts";
import type { PrecioNivel } from "@/lib/types";

// Factory de nivel (los tipos se borran en runtime; esto solo arma el objeto).
function nivel(id: string, precio: number, cantidad_minima: number | null, orden: number): PrecioNivel {
  return { id, nombre: id, precio, cantidad_minima, orden };
}

// Producto de abarrotes: normal + medio mayoreo (desde 6) + mayoreo (desde 12).
const prod = {
  niveles: [
    nivel("medio", 1900, 6, 0),
    nivel("mayoreo", 1800, 12, 1),
    nivel("especial", 1700, null, 2), // sin umbral: solo forzado a mano, nunca auto
  ],
};

test("auto: bajo el umbral más bajo → Normal", () => {
  assert.equal(resolverNivelId(prod, 1, undefined), null);
  assert.equal(resolverNivelId(prod, 5, undefined), null); // 5 < 6
});

test("auto: al alcanzar un umbral → ese nivel", () => {
  assert.equal(resolverNivelId(prod, 6, undefined), "medio");
  assert.equal(resolverNivelId(prod, 11, undefined), "medio");
});

test("auto: varios umbrales alcanzados → el de MAYOR cantidad_minima", () => {
  assert.equal(resolverNivelId(prod, 12, undefined), "mayoreo");
  assert.equal(resolverNivelId(prod, 100, undefined), "mayoreo");
});

test("auto: nivel sin umbral (cantidad_minima null) nunca se autoselecciona", () => {
  const soloManual = { niveles: [nivel("especial", 1700, null, 0)] };
  assert.equal(resolverNivelId(soloManual, 999, undefined), null);
});

test("auto: producto sin niveles → siempre Normal", () => {
  assert.equal(resolverNivelId({ niveles: [] }, 999, undefined), null);
});

test("manual: nivelManual definido IGNORA el umbral", () => {
  // Forzar Normal aunque la cantidad cruce todos los umbrales.
  assert.equal(resolverNivelId(prod, 100, null), null);
  // Forzar un nivel aunque la cantidad esté por debajo de su umbral.
  assert.equal(resolverNivelId(prod, 1, "mayoreo"), "mayoreo");
  // Forzar un nivel sin umbral (solo alcanzable a mano).
  assert.equal(resolverNivelId(prod, 1, "especial"), "especial");
});

test("manual: nivel forzado que ya NO existe localmente cae a Normal (no al id borrado)", () => {
  // Caso borde real: el dueño borró el nivel con el carrito abierto (misma
  // sesión, online) — producto.niveles ya no lo tiene. Antes del arreglo esto
  // devolvía el id borrado tal cual (la UI mostraba Normal vía nivelPorId,
  // pero se enviaba el id borrado y crear_venta tronaba al cobrar). Ahora
  // debe caer a Normal para que lo mostrado y lo enviado coincidan.
  assert.equal(resolverNivelId(prod, 1, "idQueNoExiste"), null);
});

test("peso: el umbral se compara en kg (decimales)", () => {
  // Forraje por kg: mayoreo desde 20 kg (un saco).
  const forraje = { niveles: [nivel("saco", 1500, 20, 0)] };
  assert.equal(resolverNivelId(forraje, 19.999, undefined), null);
  assert.equal(resolverNivelId(forraje, 20, undefined), "saco");
  assert.equal(resolverNivelId(forraje, 20.5, undefined), "saco");
});

test("nivelPorId: encuentra el nivel, o null si Normal o si el id ya no existe", () => {
  assert.equal(nivelPorId(prod, "mayoreo")?.precio, 1800);
  assert.equal(nivelPorId(prod, null), null);
  assert.equal(nivelPorId(prod, "borrado"), null);
});

test("ciclo del botón: Auto → niveles (en orden) → Normal → Auto (idempotente)", () => {
  // Recorre el ciclo completo y confirma que vuelve al inicio (caso-borde #6).
  const esperado: (string | null | undefined)[] = [
    "medio",     // Auto → primer nivel
    "mayoreo",   // → segundo
    "especial",  // → tercero
    null,        // → Normal
    undefined,   // → Auto (cierra el ciclo)
  ];
  let actual: string | null | undefined = undefined;
  for (const paso of esperado) {
    actual = siguienteNivelManual(prod, actual);
    assert.equal(actual, paso);
  }
});

test("ciclo del botón: desde un id borrado cae en Auto", () => {
  assert.equal(siguienteNivelManual(prod, "borrado"), undefined);
});

test("ciclo del botón: sin niveles alterna Auto ↔ Normal", () => {
  const vacio = { niveles: [] };
  assert.equal(siguienteNivelManual(vacio, undefined), null); // Auto → Normal
  assert.equal(siguienteNivelManual(vacio, null), undefined); // Normal → Auto
});
