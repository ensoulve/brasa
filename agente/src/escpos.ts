// Renderiza un TicketVenta a bytes ESC-POS con node-thermal-printer.
// Mismo contenido y orden que el recibo del navegador
// (src/app/(app)/cobro/_components/recibo-termico.tsx), para que el papel
// térmico y el fallback digan exactamente lo mismo.
//
// Esta función SOLO arma los bytes; NO abre la impresora. El envío por red
// vive en impresora-red.ts, para poder probar el ESC-POS sin hardware
// (ver test/escpos.test.ts).

import { ThermalPrinter, PrinterTypes, CharacterSet } from "node-thermal-printer";
import type { TicketVenta, PagoTicket } from "./tipos";
import { formatearPeso, formatearFechaHora } from "./formato";

// 80mm en fuente A ≈ 48 caracteres. node-thermal-printer trunca/rellena
// leftRight a este ancho; si el rollo real es de 58mm el driver reajusta.
const ANCHO = 48;

const ETIQUETA_FORMA: Record<PagoTicket["forma"], string> = {
  efectivo: "Efectivo",
  tarjeta: "Tarjeta",
  transferencia: "Transferencia",
};

export function renderizarTicket(ticket: TicketVenta): Buffer {
  const printer = new ThermalPrinter({
    type: PrinterTypes.EPSON,
    // Interfaz de relleno: NO se conecta aquí (solo se acumulan bytes con
    // getBuffer()); el envío real lo hace impresora-red.ts con la IP de config.
    interface: "tcp://127.0.0.1:9100",
    characterSet: CharacterSet.WPC1252, // Windows-1252: cubre acentos y ñ del español
    removeSpecialCharacters: false,
    width: ANCHO,
  });

  // --- Encabezado ---
  printer.alignCenter();
  printer.bold(true);
  printer.println(ticket.negocio);
  printer.bold(false);
  // TODO(tenant-configurable): domicilio / RFC / teléfono. No se inventan
  // datos fiscales — se imprimen cuando existan en la config del negocio.

  printer.drawLine();

  // --- Folio / fecha / cajero ---
  printer.alignLeft();
  printer.leftRight(`Folio: ${ticket.folio}`, formatearFechaHora(ticket.fecha));
  if (ticket.cajero) printer.println(`Cajero: ${ticket.cajero}`);

  printer.drawLine();

  // --- Líneas ---
  for (const l of ticket.lineas) {
    printer.leftRight(`${l.cantidad}  ${l.nombre}`, formatearPeso(l.importe));
  }

  printer.drawLine();

  // --- Totales ---
  printer.leftRight("Subtotal", formatearPeso(ticket.subtotal));
  printer.bold(true);
  printer.leftRight("TOTAL", formatearPeso(ticket.total));
  printer.bold(false);

  // --- Pagos ---
  for (const p of ticket.pagos) {
    printer.leftRight(ETIQUETA_FORMA[p.forma], formatearPeso(p.recibido ?? p.monto));
    if (p.forma === "efectivo" && p.cambio != null) {
      printer.leftRight("Cambio", formatearPeso(p.cambio));
    }
  }

  printer.drawLine();

  // --- Pie ---
  printer.alignCenter();
  printer.println("¡Gracias por su compra!");
  printer.newLine();

  // Pulso de cajón ANTES del corte: solo si la venta lo amerita (efectivo).
  // `abrirCajon` ya viene decidido en la app (construirTicket) — el agente no
  // lo recalcula, solo lo obedece.
  if (ticket.abrirCajon) printer.openCashDrawer();
  printer.cut();

  return printer.getBuffer();
}
