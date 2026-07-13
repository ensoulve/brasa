// Prueba de PARIDAD del renderizador ESC-POS de la app (Sprint 11A · agente
// tonto) contra el golden hex del agente Go (agente-go/internal/agente/
// escpos_test.go). Es la prueba MADRE: si `renderizarEscPos` no produce los
// MISMOS bytes que producía el agente, el test truena — así mover el render del
// binario a la app es seguro (el papel no cambia ni un byte). Corre con
// `node --test` (Node 24, type-stripping): ver `test:unit` en package.json.
import { test } from "node:test";
import assert from "node:assert/strict";
import { renderizarEscPos, formatearFechaHora, componentesOffset, formatearPeso } from "./escpos.ts";
import type { TicketVenta } from "@/lib/impresion/ticket";

// Golden EXACTO capturado del agente Node (node-thermal-printer EPSON) con
// TZ=America/Mazatlan (UTC-7). Copiado tal cual de escpos_test.go — misma fuente
// de verdad. Cualquier diferencia de un byte hace fallar la prueba.
const goldenEfectivo =
  "1b74101b61011b45015449454e44412050494c4f544f2028434f4d455243494f290a1b45002d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d0a1b6100466f6c696f3a2043312d30303030323520202020202020202020202020202030342f30372c2031313a333020612e6d2e0a43616a65726f3a2043616a65726f2050696c6f746f0a2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d0a312020436f636120636f6c612020202020202020202020202020202020202020202020202020202020202431382e35300a3220205361627269746173202020202020202020202020202020202020202020202020202020202020202433322e30300a2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d0a537562746f74616c202020202020202020202020202020202020202020202020202020202020202020202435302e35300a1b4501544f54414c202020202020202020202020202020202020202020202020202020202020202020202020202435302e35300a1b4500456665637469766f202020202020202020202020202020202020202020202020202020202020202020243130302e30300a43616d62696f2020202020202020202020202020202020202020202020202020202020202020202020202434392e35300a2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d0a1b6101a14772616369617320706f7220737520636f6d707261210a0a1b70001b70011b64041b64041d56001b40";

const goldenTarjeta =
  "1b74101b61011b45015449454e44412050494c4f544f2028434f4d455243494f290a1b45002d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d0a1b6100466f6c696f3a2043312d30303030323620202020202020202020202020202030342f30372c2031313a333520612e6d2e0a43616a65726f3a2043616a65726f2050696c6f746f0a2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d0a3120204c65636865202020202020202020202020202020202020202020202020202020202020202020202432362e30300a2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d0a537562746f74616c202020202020202020202020202020202020202020202020202020202020202020202432362e30300a1b4501544f54414c202020202020202020202020202020202020202020202020202020202020202020202020202432362e30300a1b45005461726a65746120202020202020202020202020202020202020202020202020202020202020202020202432362e30300a2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d0a1b6101a14772616369617320706f7220737520636f6d707261210a0a1b64041b64041d56001b40";

// Fecha determinista: mismo offset fijo -7 (Mazatlán sin DST) que zonaFija() de
// Go, para reproducir "04/07, 11:30 a.m." byte a byte.
const fechaFija = (iso: string) => formatearFechaHora(iso, (i) => componentesOffset(i, -7));

function hex(bytes: Uint8Array): string {
  return Buffer.from(bytes).toString("hex");
}

// Fixtures = jsonEfectivo / jsonTarjeta de comun_test.go, tal cual.
const ticketEfectivo = {
  area: "ticket",
  negocio: "TIENDA PILOTO (COMERCIO)",
  folio: "C1-000025",
  fecha: "2026-07-04T18:30:00.000Z",
  cajero: "Cajero Piloto",
  lineas: [
    { nombre: "Coca cola", cantidad: 1, precioUnitario: 1850, importe: 1850 },
    { nombre: "Sabritas", cantidad: 2, precioUnitario: 1600, importe: 3200 },
  ],
  subtotal: 5050,
  total: 5050,
  pagos: [{ forma: "efectivo", monto: 5050, recibido: 10000, cambio: 4950 }],
  abrirCajon: true,
} as TicketVenta;

const ticketTarjeta = {
  area: "ticket",
  negocio: "TIENDA PILOTO (COMERCIO)",
  folio: "C1-000026",
  fecha: "2026-07-04T18:35:00.000Z",
  cajero: "Cajero Piloto",
  lineas: [{ nombre: "Leche", cantidad: 1, precioUnitario: 2600, importe: 2600 }],
  subtotal: 2600,
  total: 2600,
  pagos: [{ forma: "tarjeta", monto: 2600, recibido: null, cambio: null }],
  abrirCajon: false,
} as TicketVenta;

test("paridad byte a byte: ticket efectivo == golden del agente Go", () => {
  assert.equal(hex(renderizarEscPos(ticketEfectivo, 80, fechaFija)), goldenEfectivo);
});

test("paridad byte a byte: ticket tarjeta == golden del agente Go", () => {
  assert.equal(hex(renderizarEscPos(ticketTarjeta, 80, fechaFija)), goldenTarjeta);
});

// El ancho 58mm (32 caracteres) cambia el número de guiones de las divisorias:
// verifica que el ancho de verdad afecta los bytes (no un valor ignorado).
test("ancho 58mm dibuja 32 guiones por divisoria; 80mm dibuja 48", () => {
  const b58 = hex(renderizarEscPos(ticketEfectivo, 58, fechaFija));
  const b80 = hex(renderizarEscPos(ticketEfectivo, 80, fechaFija));
  assert.ok(b58.includes("2d".repeat(32)) && !b58.includes("2d".repeat(48)), "58mm = 32 guiones");
  assert.ok(b80.includes("2d".repeat(48)), "80mm = 48 guiones");
});

// ---- Marcadores opcionales (mismos anchores que los tests de escpos.go) ----

const probe = (s: string) => Buffer.from(s, "latin1").toString("hex");

test("reimpresión (10C) marca 'REIMPRESIÓN'; venta normal NO", () => {
  const reimp = { ...ticketEfectivo, reimpresion: true } as TicketVenta;
  assert.ok(hex(renderizarEscPos(reimp, 80, fechaFija)).includes(probe("REIMPRESI")));
  assert.ok(!hex(renderizarEscPos(ticketEfectivo, 80, fechaFija)).includes(probe("REIMPRESI")));
});

test("crédito (7) marca 'A CRÉDITO' + cliente; venta normal NO", () => {
  const credito = {
    ...ticketTarjeta,
    aCredito: true,
    clienteNombre: "Juan Fiado",
    saldoNuevo: 12345,
  } as TicketVenta;
  const h = hex(renderizarEscPos(credito, 80, fechaFija));
  assert.ok(h.includes(probe("A CR")) && h.includes(probe("Juan Fiado")) && h.includes(probe("Saldo")));
  assert.ok(!hex(renderizarEscPos(ticketTarjeta, 80, fechaFija)).includes(probe("A CR")));
});

test("nivel de mayoreo (9A) imprime '(Mayoreo)'; línea normal NO lleva paréntesis", () => {
  const nivel = {
    ...ticketEfectivo,
    lineas: [
      { nombre: "Refresco 2L", cantidad: 3, precioUnitario: 2500, importe: 7500, nivel: "Mayoreo" },
      { nombre: "Pan", cantidad: 1, precioUnitario: 1500, importe: 1500 },
    ],
  } as TicketVenta;
  const h = hex(renderizarEscPos(nivel, 80, fechaFija));
  assert.ok(h.includes(probe("Refresco 2L (Mayoreo)")), "la línea de mayoreo lleva el nivel");
  assert.ok(!h.includes(probe("Pan (")), "la línea normal no lleva paréntesis");
});

test("peso: la cantidad decimal lleva sufijo 'kg'", () => {
  const peso = {
    ...ticketEfectivo,
    lineas: [{ nombre: "Frijol granel", cantidad: 1.5, precioUnitario: 3000, importe: 4500, vendidoPor: "peso" }],
  } as TicketVenta;
  assert.ok(hex(renderizarEscPos(peso, 80, fechaFija)).includes(probe("1.5kg")));
});

test("formatearPeso: miles, negativo y centavos < 10", () => {
  assert.equal(formatearPeso(5050), "$50.50");
  assert.equal(formatearPeso(123456), "$1,234.56");
  assert.equal(formatearPeso(-30000), "-$300.00");
  assert.equal(formatearPeso(1805), "$18.05");
});
