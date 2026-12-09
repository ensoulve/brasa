// Orden único de sincronización offline (auditoría 9-dic-2026, A2). Lógica
// pura; corre con `npm run test:unit`.
import { test } from "node:test";
import assert from "node:assert/strict";
import { ordenarCronologico, type ItemSincronizable } from "./orden-sincronizacion.ts";

function turno(tipo: "abrir" | "cerrar" | "movimiento", creadoEn: string, id: string): ItemSincronizable {
  const base = { idempotencia: id, creadoEn, estado: "pendiente" as const };
  if (tipo === "abrir") return { clase: "turno", creadoEn, registro: { ...base, tipo, fondoInicial: 0 } };
  if (tipo === "cerrar") {
    return {
      clase: "turno",
      creadoEn,
      registro: { ...base, tipo, turnoId: "local-x", aperturaIdempotencia: "a1", conteoEfectivo: 0 },
    };
  }
  return {
    clase: "turno",
    creadoEn,
    registro: { ...base, tipo, turnoId: "local-x", aperturaIdempotencia: "a1", movTipo: "entrada", monto: 100, motivo: null },
  };
}

function venta(creadoEn: string, id: string): ItemSincronizable {
  return {
    clase: "venta",
    creadoEn,
    registro: { idempotencia: id, folioLocal: id, lineas: [], pagos: [], creadoEn, estado: "pendiente" },
  };
}

function abono(creadoEn: string, id: string): ItemSincronizable {
  return {
    clase: "abono",
    creadoEn,
    registro: { idempotencia: id, clienteId: "c", monto: 100, forma: "efectivo", creadoEn, estado: "pendiente" },
  };
}

const ids = (xs: ItemSincronizable[]) => xs.map((x) => x.registro.idempotencia);

test("un día completo offline: las ventas de T1 llegan ANTES de cerrar T1", () => {
  // Así llegaban antes: todas las de turno primero, luego ventas y abonos.
  const entrada = [
    turno("abrir", "2026-12-08T14:00:00.000Z", "a1"),
    turno("cerrar", "2026-12-08T23:00:00.000Z", "c1"),
    turno("abrir", "2026-12-09T14:00:00.000Z", "a2"),
    venta("2026-12-08T15:00:00.000Z", "v1"),
    venta("2026-12-09T15:00:00.000Z", "v2"),
    abono("2026-12-08T18:00:00.000Z", "ab1"),
    turno("movimiento", "2026-12-08T16:00:00.000Z", "m1"),
  ];
  assert.deepEqual(ids(ordenarCronologico(entrada)), ["a1", "v1", "m1", "ab1", "c1", "a2", "v2"]);
});

test("empate exacto de hora: abrir primero, cerrar al final", () => {
  const t = "2026-12-08T20:00:00.000Z";
  const entrada = [turno("cerrar", t, "c1"), venta(t, "v1"), turno("abrir", t, "a1"), abono(t, "ab1")];
  assert.deepEqual(ids(ordenarCronologico(entrada)), ["a1", "v1", "ab1", "c1"]);
});

test("compara por instante, no por texto (zonas/formatos distintos)", () => {
  const entrada = [venta("2026-12-08T20:00:00-07:00", "tarde"), venta("2026-12-09T01:00:00.000Z", "mismo-o-despues")];
  // 20:00 -07:00 = 03:00Z del día 9, que es DESPUÉS de 01:00Z.
  assert.deepEqual(ids(ordenarCronologico(entrada)), ["mismo-o-despues", "tarde"]);
});

test("no muta la entrada", () => {
  const entrada = [venta("2026-12-08T21:00:00.000Z", "b"), venta("2026-12-08T20:00:00.000Z", "a")];
  ordenarCronologico(entrada);
  assert.deepEqual(ids(entrada), ["b", "a"]);
});
