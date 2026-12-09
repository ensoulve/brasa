// Entrada/salida de efectivo desde Cobro (Sprint 21 · B), con el mismo
// respaldo offline que /turno (Sprint 20 · Parte A3): en línea va directo a
// registrar_movimiento_caja(); sin red (o con un turno abierto offline que
// todavía no sincroniza) se encola con su clave y el corte LOCAL se ajusta de
// inmediato, igual que en /turno.
//
// No escribe nada nuevo: usa la acción y la cola que ya existían. /turno
// conserva su propio código. Las dos pantallas aplican la misma regla de
// quién puede mover efectivo (src/lib/turno/permiso.ts), por eso el turno
// resuelto lleva su cajero.
import { desenvolver } from "@/lib/acciones/resultado";
import { registrarMovimientoCaja, turnoAbierto } from "@/lib/turno/actions";
import { esErrorDeRed } from "./cola";
import { encolarEventoTurno } from "./cola-turno";
import { ajustarMovimientoCajaLocal, esIdTurnoLocal, leerEstadoTurnoLocalCrudo } from "./turno-local";

export interface TurnoParaMovimiento {
  id: string;
  // Quien abrió el turno (null en uno abierto sin red en este dispositivo).
  cajero_id: string | null;
  // Clave de la apertura, si este dispositivo la conoce: con ella la cola
  // resuelve el id real de un turno que se abrió offline.
  aperturaIdempotencia: string | null;
}

// El turno abierto de la tienda. Primero el servidor (la verdad); sin red, o
// si el turno se abrió offline y aún no sube, el que conoce este dispositivo.
// null = no hay turno abierto.
export async function resolverTurnoParaMovimiento(): Promise<TurnoParaMovimiento | null> {
  const local = await leerEstadoTurnoLocalCrudo();
  const turnoLocal = local?.turno ?? null;
  const delLocal = (): TurnoParaMovimiento | null =>
    turnoLocal
      ? { id: turnoLocal.id, cajero_id: turnoLocal.cajero_id, aperturaIdempotencia: local?.idempotenciaApertura ?? null }
      : null;

  try {
    const enServidor = await turnoAbierto();
    if (enServidor) {
      return {
        id: enServidor.id,
        cajero_id: enServidor.cajero_id,
        aperturaIdempotencia: turnoLocal?.id === enServidor.id ? (local?.idempotenciaApertura ?? null) : null,
      };
    }
    // El servidor no ve turno: solo cuenta uno abierto offline que no ha subido.
    return turnoLocal && esIdTurnoLocal(turnoLocal.id) ? delLocal() : null;
  } catch (e) {
    if (!esErrorDeRed(e)) throw e;
    return delLocal();
  }
}

export async function registrarMovimientoCajaConRespaldo(
  turno: TurnoParaMovimiento,
  tipo: "entrada" | "salida",
  monto: number,
  motivo: string,
): Promise<{ pendiente: boolean }> {
  const idempotencia = crypto.randomUUID();
  const creadoEn = new Date().toISOString();
  const motivoLimpio = motivo.trim();

  if (!esIdTurnoLocal(turno.id)) {
    try {
      desenvolver(await registrarMovimientoCaja(turno.id, tipo, monto, { motivo: motivoLimpio, idempotencia, creadoEn }));
      await ajustarMovimientoCajaLocal(tipo, monto, 1);
      return { pendiente: false };
    } catch (e) {
      if (!esErrorDeRed(e)) throw e;
    }
  }

  await encolarEventoTurno({
    idempotencia,
    tipo: "movimiento",
    turnoId: turno.id,
    aperturaIdempotencia: turno.aperturaIdempotencia,
    movTipo: tipo,
    monto,
    motivo: motivoLimpio || null,
    creadoEn,
  });
  await ajustarMovimientoCajaLocal(tipo, monto, 1);
  return { pendiente: true };
}
