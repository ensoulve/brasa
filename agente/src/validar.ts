// Validación estructural del payload que llega por HTTP. Aunque CORS + token
// ya restringen quién puede llamar, NO confiamos en la forma del cuerpo:
// mismo principio que crear_venta() en la base ("nunca confíes en lo que
// manda el cliente"). Si algo no cuadra, tiramos un Error con mensaje claro
// que el servidor traduce a 400.

import type { TicketVenta, LineaTicket, PagoTicket, AreaImpresion } from "./tipos";

const AREAS: readonly AreaImpresion[] = ["ticket", "cocina", "barra"];
const FORMAS: readonly PagoTicket["forma"][] = ["efectivo", "tarjeta", "transferencia"];

function esObjeto(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function exigeEntero(v: unknown, campo: string): number {
  if (typeof v !== "number" || !Number.isFinite(v) || !Number.isInteger(v)) {
    throw new Error(`Campo "${campo}" debe ser un entero (centavos).`);
  }
  return v;
}

function exigeTexto(v: unknown, campo: string): string {
  if (typeof v !== "string" || v.length === 0) {
    throw new Error(`Campo "${campo}" debe ser texto no vacío.`);
  }
  return v;
}

function validarLinea(v: unknown, i: number): LineaTicket {
  if (!esObjeto(v)) throw new Error(`Línea ${i} inválida.`);
  return {
    nombre: exigeTexto(v.nombre, `lineas[${i}].nombre`),
    cantidad: typeof v.cantidad === "number" && v.cantidad > 0
      ? v.cantidad
      : (() => { throw new Error(`lineas[${i}].cantidad debe ser > 0.`); })(),
    precioUnitario: exigeEntero(v.precioUnitario, `lineas[${i}].precioUnitario`),
    importe: exigeEntero(v.importe, `lineas[${i}].importe`),
  };
}

function validarPago(v: unknown, i: number): PagoTicket {
  if (!esObjeto(v)) throw new Error(`Pago ${i} inválido.`);
  if (typeof v.forma !== "string" || !FORMAS.includes(v.forma as PagoTicket["forma"])) {
    throw new Error(`pagos[${i}].forma inválida.`);
  }
  const recibido = v.recibido == null ? null : exigeEntero(v.recibido, `pagos[${i}].recibido`);
  const cambio = v.cambio == null ? null : exigeEntero(v.cambio, `pagos[${i}].cambio`);
  return {
    forma: v.forma as PagoTicket["forma"],
    monto: exigeEntero(v.monto, `pagos[${i}].monto`),
    recibido,
    cambio,
  };
}

export function validarTicket(cuerpo: unknown): TicketVenta {
  if (!esObjeto(cuerpo)) throw new Error("El cuerpo debe ser un objeto TicketVenta.");

  const area = cuerpo.area;
  if (typeof area !== "string" || !AREAS.includes(area as AreaImpresion)) {
    throw new Error(`Campo "area" inválido (esperado: ${AREAS.join(" | ")}).`);
  }

  if (!Array.isArray(cuerpo.lineas) || cuerpo.lineas.length === 0) {
    throw new Error(`Campo "lineas" debe ser un arreglo no vacío.`);
  }
  if (!Array.isArray(cuerpo.pagos) || cuerpo.pagos.length === 0) {
    throw new Error(`Campo "pagos" debe ser un arreglo no vacío.`);
  }

  return {
    area: area as AreaImpresion,
    negocio: exigeTexto(cuerpo.negocio, "negocio"),
    folio: exigeTexto(cuerpo.folio, "folio"),
    fecha: exigeTexto(cuerpo.fecha, "fecha"),
    cajero: cuerpo.cajero == null ? null : exigeTexto(cuerpo.cajero, "cajero"),
    lineas: cuerpo.lineas.map(validarLinea),
    subtotal: exigeEntero(cuerpo.subtotal, "subtotal"),
    total: exigeEntero(cuerpo.total, "total"),
    pagos: cuerpo.pagos.map(validarPago),
    abrirCajon: typeof cuerpo.abrirCajon === "boolean"
      ? cuerpo.abrirCajon
      : (() => { throw new Error(`Campo "abrirCajon" debe ser booleano.`); })(),
  };
}
