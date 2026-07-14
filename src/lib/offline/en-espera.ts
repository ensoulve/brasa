"use client";
// Tickets en espera (Sprint 12: ventas en espera / varios tickets, paridad
// Eleventa/Loyverse). Un ticket en espera es puro estado de CLIENTE en
// IndexedDB: aparcarlo NUNCA llama una RPC ni escribe ningún store de
// dinero/inventario — la venta se materializa solo al cobrar, por
// crear_venta de siempre (ver docs/06-entrega/Backlog_Piloto_Comercio.md
// §Sprint 12, "Candado (línea roja)"). NO confundir con STORE_PENDIENTES
// ("ventas_pendientes" = ventas YA COBRADAS offline esperando subir).

import {
  STORE_EN_ESPERA,
  eliminar as eliminarDb,
  guardar as guardarDb,
  obtenerTodos,
  obtenerUno,
} from "./db";
import { estaCaducado, siguienteNumeroDe, type TicketEnEspera } from "./en-espera-util";

export { estaCaducado, siguienteNumeroDe, type TicketEnEspera } from "./en-espera-util";

// Tope generoso (plan §Sprint 12, "Bordes a cubrir"): no es un límite de
// negocio, solo un candado de sanidad para que aparcar sin nunca recuperar no
// acumule tickets sin fin en una sola caja.
const CAP_TICKETS = 20;

// Fallback en memoria (plan §Sprint 12, "Bordes a cubrir"): si IndexedDB no
// está disponible (modo privado, navegador viejo) ninguna función de abajo
// truena — degradan a este arreglo con una advertencia en consola. Se pierde
// al cerrar la pestaña, pero el cobro (que no depende de este archivo) sigue
// funcionando igual.
let memoria: TicketEnEspera[] | null = null;

function advertir(e: unknown, accion: string) {
  console.warn(`[ventas-en-espera] ${accion} sin IndexedDB — degradando a memoria.`, e);
}

export async function listar(): Promise<TicketEnEspera[]> {
  if (memoria) return [...memoria].sort((a, b) => b.actualizadoEn - a.actualizadoEn);
  try {
    const todos = await obtenerTodos<TicketEnEspera>(STORE_EN_ESPERA);
    return todos.sort((a, b) => b.actualizadoEn - a.actualizadoEn);
  } catch (e) {
    advertir(e, "listar()");
    memoria = [];
    return [];
  }
}

export async function obtener(id: string): Promise<TicketEnEspera | undefined> {
  if (memoria) return memoria.find((t) => t.id === id);
  try {
    return await obtenerUno<TicketEnEspera>(STORE_EN_ESPERA, id);
  } catch (e) {
    advertir(e, "obtener()");
    memoria = [];
    return undefined;
  }
}

// Upsert por id, sellando `actualizadoEn` ahora mismo (sync-ready: cada
// ticket sale con id + actualizadoEn desde el día uno, aunque hoy no exista
// sync — ver decisión 4 del plan). Truena si se intenta aparcar un ticket
// NUEVO con el tope ya lleno (los que ya existen se pueden seguir
// actualizando: recuperarlo y volver a aparcar el mismo id nunca debe
// bloquearse por el tope).
export async function guardar(t: Omit<TicketEnEspera, "actualizadoEn">): Promise<TicketEnEspera> {
  const actuales = await listar();
  const esNuevo = !actuales.some((x) => x.id === t.id);
  if (esNuevo && actuales.length >= CAP_TICKETS) {
    throw new Error(`Ya hay ${CAP_TICKETS} tickets en espera — cobra o descarta alguno antes de aparcar otro.`);
  }

  const registro: TicketEnEspera = { ...t, actualizadoEn: Date.now() };
  if (memoria) {
    memoria = [...memoria.filter((x) => x.id !== registro.id), registro];
    return registro;
  }
  try {
    await guardarDb(STORE_EN_ESPERA, registro);
    return registro;
  } catch (e) {
    advertir(e, "guardar()");
    memoria = [registro];
    return registro;
  }
}

export async function borrar(id: string): Promise<void> {
  if (memoria) {
    memoria = memoria.filter((t) => t.id !== id);
    return;
  }
  try {
    await eliminarDb(STORE_EN_ESPERA, id);
  } catch (e) {
    advertir(e, "borrar()");
    memoria = [];
  }
}

export async function siguienteNumero(): Promise<number> {
  return siguienteNumeroDe(await listar());
}

// Barrido de caducidad (plan §Sprint 12, decisión 5): corre al montar
// /cobro, borra los tickets cuyo `actualizadoEn` sea más viejo que
// `umbralDias` (default 4, paridad Eleventa). No es una migración de datos —
// es limpieza normal de uso, corre en cada visita a /cobro.
export async function barrerCaducados(umbralDias: number = 4): Promise<void> {
  const ahora = Date.now();
  const tickets = await listar();
  for (const t of tickets) {
    if (estaCaducado(t.actualizadoEn, umbralDias, ahora)) {
      await borrar(t.id);
    }
  }
}
