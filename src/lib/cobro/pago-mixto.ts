// Pago mixto (Sprint 21 · C): una venta cobrada con dos o tres formas reales
// (efectivo, tarjeta, transferencia), p. ej. $60 en efectivo + $40 con tarjeta.
// crear_venta() ya suma cualquier número de pagos de esas formas y exige que
// cuadren exacto con el total; esto solo arma ese arreglo desde lo que captura
// la cajera. El crédito no entra aquí: sigue con su propio flujo (cliente,
// límite, "paga ahora en efectivo").
//
// Reglas:
//   * Una fila por forma (máximo tres). Una sola fila puede quedar vacía: vale
//     "lo que falta" (lo más común: se captura la primera y la otra se llena
//     sola).
//   * Tarjeta y transferencia nunca pasan del total: no dan cambio.
//   * Si lo capturado pasa del total, la diferencia es cambio y solo puede
//     salir del efectivo (el cliente da un billete de $100 para los $60 que le
//     tocan en efectivo). Al servidor el efectivo va con monto = lo que se queda
//     y recibido = lo que entregó, igual que un cobro en efectivo normal.
//
// El lector de montos llega como parámetro (en la pantalla, parsePeso de
// @/lib/catalogo/formato): así este archivo no importa nada en tiempo de
// ejecución y la prueba unitaria corre con `node --test` sin alias.
import type { FormaPago } from "@/lib/types";

export type FormaReal = Extract<FormaPago, "efectivo" | "tarjeta" | "transferencia">;
export const FORMAS_REALES: FormaReal[] = ["efectivo", "tarjeta", "transferencia"];

export interface FilaPagoMixto {
  forma: FormaReal;
  montoStr: string; // lo que tecleó la cajera; "" = lo que falta
}

export interface PagoMixtoPago {
  forma: FormaReal;
  monto: number;      // centavos que se quedan en la venta
  recibido?: number;  // solo efectivo
}

export interface PagoMixtoTicket {
  forma: FormaReal;
  monto: number;
  recibido: number | null;
  cambio: number | null;
}

export type ResultadoPagoMixto =
  | {
      ok: true;
      pagos: PagoMixtoPago[];
      pagosTicket: PagoMixtoTicket[];
      // Lo que vale cada fila (la vacía, con lo que falta), en el orden de las
      // filas: para mostrarlo en pantalla.
      montos: number[];
      cambio: number;
      restante: 0;
    }
  | {
      ok: false;
      error: string;
      montos: (number | null)[];
      // Lo que falta por cubrir con lo capturado hasta ahora (0 si ya cubre).
      restante: number;
    };

export function calcularPagoMixto(
  total: number,
  filas: FilaPagoMixto[],
  parsePeso: (s: string) => number | null,
): ResultadoPagoMixto {
  const capturados = filas.map((f) => (f.montoStr.trim() ? parsePeso(f.montoStr) : null));
  const sumaCapturada = capturados.reduce<number>((s, m) => s + (m ?? 0), 0);
  const restante = Math.max(total - sumaCapturada, 0);
  const fallo = (error: string): ResultadoPagoMixto => ({ ok: false, error, montos: capturados, restante });

  if (filas.length < 2) return fallo("Agrega otra forma de pago.");
  if (new Set(filas.map((f) => f.forma)).size !== filas.length) {
    return fallo("Cada forma de pago va una sola vez.");
  }
  const invalida = filas.findIndex((f, i) => f.montoStr.trim() !== "" && capturados[i] == null);
  if (invalida >= 0) return fallo(`El monto de ${filas[invalida].forma} no es válido.`);

  const vacias = capturados.filter((m) => m == null).length;
  if (vacias > 1) return fallo("Captura el monto de cada forma (solo una puede quedar vacía: toma lo que falta).");

  const montos = capturados.map((m) => m ?? restante);
  if (montos.some((m) => m <= 0)) {
    return fallo(
      vacias === 1 && restante === 0
        ? "Lo capturado ya cubre el total: quita la forma que sobra."
        : "Cada forma de pago debe llevar un monto mayor a $0.",
    );
  }

  const noEfectivo = filas.reduce((s, f, i) => s + (f.forma === "efectivo" ? 0 : montos[i]), 0);
  if (noEfectivo > total) return fallo("Tarjeta y transferencia no pueden pasar del total (no dan cambio).");

  const suma = montos.reduce((s, m) => s + m, 0);
  if (suma < total) return fallo(`Faltan ${pesos(total - suma)} por cubrir.`);

  const cambio = suma - total;
  const iEfectivo = filas.findIndex((f) => f.forma === "efectivo");
  if (cambio > 0 && iEfectivo < 0) return fallo(`Sobran ${pesos(cambio)}: solo el efectivo puede dar cambio.`);
  if (cambio > 0 && montos[iEfectivo] - cambio <= 0) {
    return fallo("El efectivo sobra: las otras formas ya cubren el total.");
  }

  const pagos: PagoMixtoPago[] = [];
  const pagosTicket: PagoMixtoTicket[] = [];
  filas.forEach((f, i) => {
    if (f.forma === "efectivo") {
      const queda = montos[i] - cambio;
      pagos.push({ forma: "efectivo", monto: queda, recibido: montos[i] });
      pagosTicket.push({ forma: "efectivo", monto: queda, recibido: montos[i], cambio });
    } else {
      pagos.push({ forma: f.forma, monto: montos[i] });
      pagosTicket.push({ forma: f.forma, monto: montos[i], recibido: null, cambio: null });
    }
  });
  return { ok: true, pagos, pagosTicket, montos, cambio, restante: 0 };
}

// La siguiente forma que todavía no está en las filas (para "Agregar otra").
export function siguienteFormaLibre(filas: FilaPagoMixto[], preferida?: FormaReal): FormaReal | null {
  const usadas = new Set(filas.map((f) => f.forma));
  if (preferida && !usadas.has(preferida)) return preferida;
  return FORMAS_REALES.find((f) => !usadas.has(f)) ?? null;
}

function pesos(centavos: number): string {
  const [entero, dec] = (centavos / 100).toFixed(2).split(".");
  return `$${entero.replace(/\B(?=(\d{3})+(?!\d))/g, ",")}.${dec}`;
}
