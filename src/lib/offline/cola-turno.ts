"use client";
// Cola de eventos de turno sin sincronizar (Sprint 20 · Parte A3): abrir,
// cerrar, y movimientos de caja (registrar/cancelar). Mismo patrón que
// cola.ts (crearVenta): cada evento lleva su clave de idempotencia y se
// reintenta al reconectar; un error de RED corta el drenado aquí mismo
// (seguimos sin conexión real), cualquier OTRO error marca el evento y sigue
// con el siguiente, sin atorar el resto.
//
// Los eventos se procesan EN ORDEN (más viejo primero, mezclados con ventas y
// abonos por sincronizar.ts) — importa de verdad aquí: "cerrar" (o un movimiento) puede
// depender de que "abrir" ya haya sincronizado, si los dos nacieron offline
// en la MISMA racha sin conexión (ver resolverTurnoId).

import {
  abrirTurno,
  cancelarMovimientoCaja,
  cerrarTurno,
  registrarMovimientoCaja,
} from "@/lib/turno/actions";
import { esErrorDeRed, esErrorDeSesion } from "./cola";
import { STORE_TURNO_PENDIENTE, eliminar, guardar, obtenerTodos } from "./db";
import { actualizarTurnoLocalPorApertura, esIdTurnoLocal, leerEstadoTurnoLocal } from "./turno-local";
import { desenvolver, mensajeDeError } from "@/lib/acciones/resultado";

type EstadoPendiente = "pendiente" | "error";

interface Base {
  idempotencia: string;
  creadoEn: string; // ISO — hora real del evento
  estado: EstadoPendiente;
  ultimoError?: string;
}

export interface EventoAbrir extends Base {
  tipo: "abrir";
  fondoInicial: number;
}

export interface EventoCerrar extends Base {
  tipo: "cerrar";
  // turnoId puede ser el id LOCAL temporal (si el turno también se abrió
  // offline) — aperturaIdempotencia es cómo se resuelve al id real, ver abajo.
  turnoId: string;
  aperturaIdempotencia: string | null;
  conteoEfectivo: number;
}

export interface EventoMovimiento extends Base {
  tipo: "movimiento";
  turnoId: string;
  aperturaIdempotencia: string | null;
  movTipo: "entrada" | "salida";
  monto: number;
  motivo: string | null;
}

export interface EventoCancelarMovimiento extends Base {
  tipo: "cancelar_movimiento";
  movimientoId: string;
}

export type EventoTurnoPendiente = EventoAbrir | EventoCerrar | EventoMovimiento | EventoCancelarMovimiento;

// Omit<Union, K> colapsa a solo las propiedades COMPARTIDAS entre variantes
// (keyof de una unión no distribuye) — un condicional distributivo sí
// preserva cada variante con sus propios campos menos estado/ultimoError.
type SinEstado<T> = T extends unknown ? Omit<T, "estado" | "ultimoError"> : never;

export async function encolarEventoTurno(evento: SinEstado<EventoTurnoPendiente>): Promise<void> {
  await guardar<EventoTurnoPendiente>(STORE_TURNO_PENDIENTE, { ...evento, estado: "pendiente" } as EventoTurnoPendiente);
}

export async function listarEventosTurnoPendientes(): Promise<EventoTurnoPendiente[]> {
  const todos = await obtenerTodos<EventoTurnoPendiente>(STORE_TURNO_PENDIENTE);
  return todos.sort((a, b) => a.creadoEn.localeCompare(b.creadoEn));
}

// Quita un evento de la cola SIN sincronizarlo — para cancelar offline un
// movimiento de caja que él mismo todavía no sincronizó: nunca llegó al
// servidor, así que "cancelarlo" es simplemente no mandarlo nunca (ver
// turno-client.tsx::handleCancelarMov).
export async function quitarEventoTurnoPendiente(idempotencia: string): Promise<void> {
  await eliminar(STORE_TURNO_PENDIENTE, idempotencia);
}

// El turno referenciado por un evento puede tener un id LOCAL (si se abrió
// offline en esta misma racha): se resuelve contra el mapa de aperturas ya
// sincronizadas EN ESTA MISMA CORRIDA de sincronizarTodoEnOrden (la apertura,
// siempre más vieja que su cierre/movimientos, ya se habrá procesado antes
// por el orden cronológico de la cola).
//
// El mapa `resueltos` es efímero (vive solo dentro de una corrida) — si la
// apertura sincronizó en una corrida ANTERIOR (p. ej. una conexión que
// alcanzó para un solo request y se cayó justo entre "abrir" y "cerrar" de
// la misma racha offline; el escenario exacto que este sprint existe para
// cubrir), `resueltos` ya no la tiene, pero `actualizarTurnoLocalPorApertura`
// SÍ la dejó guardada de forma durable en turno-local.ts al sincronizar —
// se consulta ahí como respaldo antes de rendirse. Sin este respaldo, un
// "cerrar"/"movimiento" que quedó huérfano de su "abrir" por una corrida
// fallaba PARA SIEMPRE con "todavía no sincroniza su apertura", aunque la
// apertura ya hubiera sincronizado hace rato (autorevisión, 27-jul-2026).
async function resolverTurnoId(
  turnoId: string,
  aperturaIdempotencia: string | null,
  resueltos: Map<string, string>,
): Promise<string | null> {
  if (!esIdTurnoLocal(turnoId)) return turnoId;
  if (aperturaIdempotencia && resueltos.has(aperturaIdempotencia)) return resueltos.get(aperturaIdempotencia)!;
  if (aperturaIdempotencia) {
    const local = await leerEstadoTurnoLocal();
    if (local.idempotenciaApertura === aperturaIdempotencia && local.turno && !esIdTurnoLocal(local.turno.id)) {
      return local.turno.id;
    }
  }
  return null;
}

// Resultado de intentar UN registro de cualquier cola offline: "listo" (se
// sincronizó o quedó marcado "error" por una razón de negocio, y se sigue con
// el siguiente) o "cortar" (sin red real o sin sesión: no tiene caso seguir,
// el registro sigue "pendiente" y se reintenta en el próximo ciclo).
export type ResultadoSincronizacion = "listo" | "cortar";

// Procesa UN evento de turno. `resueltos` (idempotencia de apertura -> id
// real) lo comparte toda la corrida — ver resolverTurnoId.
export async function procesarEventoTurno(
  evento: EventoTurnoPendiente,
  resueltos: Map<string, string>,
): Promise<ResultadoSincronizacion> {
  try {
    if (evento.tipo === "abrir") {
      const turno = desenvolver(await abrirTurno(evento.fondoInicial, {
        idempotencia: evento.idempotencia,
        creadoEn: evento.creadoEn,
      }));
      resueltos.set(evento.idempotencia, turno.id);
      await actualizarTurnoLocalPorApertura(evento.idempotencia, turno);
    } else if (evento.tipo === "cerrar") {
      const turnoId = await resolverTurnoId(evento.turnoId, evento.aperturaIdempotencia, resueltos);
      if (!turnoId) throw new Error("El turno a cerrar todavía no sincroniza su apertura.");
      desenvolver(await cerrarTurno(turnoId, evento.conteoEfectivo, {
        idempotencia: evento.idempotencia,
        creadoEn: evento.creadoEn,
      }));
    } else if (evento.tipo === "movimiento") {
      const turnoId = await resolverTurnoId(evento.turnoId, evento.aperturaIdempotencia, resueltos);
      if (!turnoId) throw new Error("El turno de este movimiento todavía no sincroniza su apertura.");
      desenvolver(await registrarMovimientoCaja(turnoId, evento.movTipo, evento.monto, {
        motivo: evento.motivo ?? undefined,
        idempotencia: evento.idempotencia,
        creadoEn: evento.creadoEn,
      }));
    } else {
      desenvolver(await cancelarMovimientoCaja(evento.movimientoId, { idempotencia: evento.idempotencia }));
    }
  } catch (e) {
    if (esErrorDeRed(e) || esErrorDeSesion(e)) return "cortar"; // sin red real, o sin sesión — reintentable
    await guardar<EventoTurnoPendiente>(STORE_TURNO_PENDIENTE, {
      ...evento,
      estado: "error",
      ultimoError: mensajeDeError(e, "Error desconocido al sincronizar."),
    });
    return "listo";
  }
  await eliminar(STORE_TURNO_PENDIENTE, evento.idempotencia);
  return "listo";
}
