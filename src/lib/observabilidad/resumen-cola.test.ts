import { test } from "node:test";
import assert from "node:assert/strict";
import { describirNavegador, mismoResumen, resumirCola } from "./resumen-cola.ts";

test("resume ventas, abonos y turno juntos", () => {
  const r = resumirCola(
    [
      { estado: "pendiente", creadoEn: "2026-12-09T15:00:00.000Z" },
      { estado: "error", creadoEn: "2026-12-09T14:00:00.000Z" },
    ],
    [{ estado: "pendiente", creadoEn: "2026-12-09T16:00:00.000Z", esperando: "otra_sesion" }],
    [],
  );
  assert.deepEqual(r, { pendientes: 3, conError: 1, enEspera: 1, masViejoEn: "2026-12-09T14:00:00.000Z" });
});

test("cola vacía", () => {
  assert.deepEqual(resumirCola([], [], []), { pendientes: 0, conError: 0, enEspera: 0, masViejoEn: null });
});

test("mismoResumen compara todo", () => {
  const a = resumirCola([{ estado: "pendiente", creadoEn: "2026-12-09T15:00:00.000Z" }]);
  assert.ok(mismoResumen(a, { ...a }));
  assert.ok(!mismoResumen(a, { ...a, conError: 1 }));
  assert.ok(!mismoResumen(null, a));
});

test("describirNavegador", () => {
  assert.equal(
    describirNavegador("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36"),
    "Windows · Chrome",
  );
  assert.equal(
    describirNavegador("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36 Edg/131.0"),
    "Windows · Edge",
  );
  assert.equal(
    describirNavegador("Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36"),
    "Android · Chrome",
  );
});
