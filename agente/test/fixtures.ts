// TicketVenta de ejemplo para las pruebas — refleja la venta real usada al
// verificar el paso 1 en el navegador (folio C1-000025, Coca cola $18.50,
// recibido $50.00, cambio $31.50).

import type { TicketVenta } from "../src/tipos";

export const TICKET_EFECTIVO: TicketVenta = {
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
};

export const TICKET_TARJETA: TicketVenta = {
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
};
