import { test } from "node:test";
import assert from "node:assert/strict";
import { mensajeDeErrorAuth, problemaConContrasenaNueva } from "./contrasena.ts";

test("acepta una contraseña nueva válida", () => {
  assert.equal(problemaConContrasenaNueva("k7mq-x3vd-hp9t", "tienda-del-rancho-2026", "tienda-del-rancho-2026"), null);
});

test("rechaza corta, igual a la actual, con espacios al borde o sin confirmar", () => {
  assert.match(problemaConContrasenaNueva("vieja-larga-1", "corta", "corta") ?? "", /al menos 10/);
  assert.match(problemaConContrasenaNueva("misma-contra-1", "misma-contra-1", "misma-contra-1") ?? "", /distinta/);
  assert.match(problemaConContrasenaNueva("vieja-larga-1", " con-espacio-1", " con-espacio-1") ?? "", /espacios/);
  assert.match(problemaConContrasenaNueva("vieja-larga-1", "nueva-larga-12", "nueva-larga-13") ?? "", /no coincide/);
});

test("rechaza más de 72 bytes (lo que bcrypt alcanza a usar)", () => {
  const larga = "ñ".repeat(37); // 74 bytes en UTF-8
  assert.match(problemaConContrasenaNueva("vieja-larga-1", larga, larga) ?? "", /demasiado larga/);
});

test("traduce los códigos de Supabase Auth que se pueden explicar", () => {
  assert.match(mensajeDeErrorAuth("same_password") ?? "", /distinta/);
  assert.match(mensajeDeErrorAuth("weak_password") ?? "", /débil/);
  assert.equal(mensajeDeErrorAuth("unexpected_failure"), null);
  assert.equal(mensajeDeErrorAuth(undefined), null);
});
