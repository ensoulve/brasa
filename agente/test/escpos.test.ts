// Prueba del renderizador ESC-POS: un TicketVenta produce los bytes correctos
// (contenido + comandos de control), SIN impresora física.

import { test } from "node:test";
import assert from "node:assert/strict";
import { renderizarTicket } from "../src/escpos";
import { TICKET_EFECTIVO, TICKET_TARJETA } from "./fixtures";

// Comandos ESC-POS que nos importan afirmar (EPSON):
const CORTE = Buffer.from([0x1d, 0x56]); // GS V — corte de papel
const CAJON = Buffer.from([0x1b, 0x70]); // ESC p — pulso de cajón

test("el ticket incluye negocio, folio, líneas, total, pago y cambio", () => {
  const texto = renderizarTicket(TICKET_EFECTIVO).toString("latin1");

  assert.ok(texto.includes("TIENDA PILOTO (COMERCIO)"), "falta el nombre del negocio");
  assert.ok(texto.includes("C1-000025"), "falta el folio");
  assert.ok(texto.includes("Cajero Piloto"), "falta el cajero");
  assert.ok(texto.includes("Coca cola"), "falta una línea de producto");
  assert.ok(texto.includes("Sabritas"), "falta una línea de producto");
  assert.ok(texto.includes("Subtotal"), "falta el subtotal");
  assert.ok(texto.includes("TOTAL"), "falta el total");
  assert.ok(texto.includes("50.50"), "falta el importe del total ($50.50)");
  assert.ok(texto.includes("Efectivo"), "falta la forma de pago");
  assert.ok(texto.includes("Cambio"), "falta la etiqueta de cambio");
  assert.ok(texto.includes("49.50"), "falta el monto del cambio ($49.50)");
  assert.ok(texto.includes("Gracias"), "falta el pie del ticket");
});

test("venta en efectivo: pulsa el cajón y corta el papel", () => {
  const bytes = renderizarTicket(TICKET_EFECTIVO);
  assert.ok(bytes.includes(CAJON), "debe incluir el pulso de cajón (ESC p)");
  assert.ok(bytes.includes(CORTE), "debe incluir el corte de papel (GS V)");
});

test("venta con tarjeta: corta el papel pero NO abre el cajón", () => {
  const bytes = renderizarTicket(TICKET_TARJETA);
  assert.ok(!bytes.includes(CAJON), "no debe abrir el cajón en pago con tarjeta");
  assert.ok(bytes.includes(CORTE), "sí debe cortar el papel");
});

test("ticket con tarjeta no imprime línea de Cambio", () => {
  const texto = renderizarTicket(TICKET_TARJETA).toString("latin1");
  assert.ok(!texto.includes("Cambio"), "un pago con tarjeta no lleva cambio");
});
