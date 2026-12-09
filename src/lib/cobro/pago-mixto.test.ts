// Prueba unitaria del pago mixto (Sprint 21 · C). Lógica pura, sin navegador.
import { test } from "node:test";
import assert from "node:assert/strict";
import { calcularPagoMixto, siguienteFormaLibre, type FilaPagoMixto } from "./pago-mixto.ts";

// Lector simple de pesos a centavos (la pantalla usa parsePeso).
function peso(s: string): number | null {
  const n = Number(s.replace(/[$,\s]/g, ""));
  return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) : null;
}
const f = (forma: FilaPagoMixto["forma"], montoStr: string): FilaPagoMixto => ({ forma, montoStr });

test("$60 efectivo + $40 tarjeta cuadra exacto, sin cambio", () => {
  const r = calcularPagoMixto(10000, [f("efectivo", "60"), f("tarjeta", "40")], peso);
  assert.ok(r.ok);
  assert.deepEqual(r.pagos, [
    { forma: "efectivo", monto: 6000, recibido: 6000 },
    { forma: "tarjeta", monto: 4000 },
  ]);
  assert.equal(r.cambio, 0);
});

test("la fila vacía toma lo que falta", () => {
  const r = calcularPagoMixto(10000, [f("efectivo", "60"), f("tarjeta", "")], peso);
  assert.ok(r.ok);
  assert.deepEqual(r.montos, [6000, 4000]);
  assert.equal(r.pagos.reduce((s, p) => s + p.monto, 0), 10000);
});

test("billete grande para la parte en efectivo: el cambio sale del efectivo", () => {
  const r = calcularPagoMixto(10000, [f("tarjeta", "40"), f("efectivo", "100")], peso);
  assert.ok(r.ok);
  assert.equal(r.cambio, 4000);
  assert.deepEqual(r.pagos, [
    { forma: "tarjeta", monto: 4000 },
    { forma: "efectivo", monto: 6000, recibido: 10000 },
  ]);
  assert.deepEqual(r.pagosTicket[1], { forma: "efectivo", monto: 6000, recibido: 10000, cambio: 4000 });
});

test("tres formas", () => {
  const r = calcularPagoMixto(10000, [f("efectivo", "20"), f("tarjeta", "30"), f("transferencia", "")], peso);
  assert.ok(r.ok);
  assert.deepEqual(r.pagos.map((p) => p.monto), [2000, 3000, 5000]);
});

test("tarjeta o transferencia no pasan del total ni dan cambio", () => {
  const r1 = calcularPagoMixto(10000, [f("tarjeta", "120"), f("efectivo", "")], peso);
  assert.ok(!r1.ok);
  const r2 = calcularPagoMixto(10000, [f("tarjeta", "60"), f("transferencia", "60")], peso);
  assert.ok(!r2.ok);
  assert.match(r2.error, /pasar del total/);
});

test("el efectivo que sobra entero no se acepta (monto 0 al servidor)", () => {
  const r = calcularPagoMixto(10000, [f("tarjeta", "100"), f("efectivo", "50")], peso);
  assert.ok(!r.ok);
  assert.match(r.error, /efectivo sobra/);
});

test("falta dinero: dice cuánto", () => {
  const r = calcularPagoMixto(10000, [f("efectivo", "30"), f("tarjeta", "20")], peso);
  assert.ok(!r.ok);
  assert.match(r.error, /Faltan \$50\.00/);
  assert.equal(r.restante, 5000);
});

test("fila vacía cuando lo demás ya cubre: pide quitarla", () => {
  const r = calcularPagoMixto(10000, [f("efectivo", "100"), f("tarjeta", "")], peso);
  assert.ok(!r.ok);
  assert.match(r.error, /quita la forma que sobra/);
});

test("dos vacías, monto inválido, forma repetida o una sola fila: no se cobra", () => {
  assert.ok(!calcularPagoMixto(10000, [f("efectivo", ""), f("tarjeta", "")], peso).ok);
  assert.ok(!calcularPagoMixto(10000, [f("efectivo", "abc"), f("tarjeta", "")], peso).ok);
  assert.ok(!calcularPagoMixto(10000, [f("tarjeta", "50"), f("tarjeta", "50")], peso).ok);
  assert.ok(!calcularPagoMixto(10000, [f("tarjeta", "100")], peso).ok);
  assert.ok(!calcularPagoMixto(10000, [f("efectivo", "0"), f("tarjeta", "")], peso).ok);
});

test("siguienteFormaLibre respeta la preferida y no repite", () => {
  assert.equal(siguienteFormaLibre([f("efectivo", "")], "tarjeta"), "tarjeta");
  assert.equal(siguienteFormaLibre([f("tarjeta", "")]), "efectivo");
  assert.equal(siguienteFormaLibre([f("efectivo", ""), f("tarjeta", ""), f("transferencia", "")]), null);
});
