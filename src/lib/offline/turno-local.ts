"use client";
// Estado de turno conocido por ESTE dispositivo (Sprint 20 · Parte A3). Es la
// fuente que /cobro consulta para decidir "hay turno abierto" SIN depender de
// la foto congelada del último render del servidor — turno-client.tsx la
// mantiene al día en cada cambio real (online u offline). Ver el hueco #3 de
// A.0 del plan: sin esto, un turno abierto offline (tras cerrar el de ayer)
// nunca se reflejaba en /cobro, porque esa pantalla es un Server Component
// que no puede volver a renderizarse sin red — la tienda seguía sin poder
// vender aunque el turno "ya estuviera abierto" según /turno.
//
// También lleva el CORTE corriendo del turno actual, incrementado en vivo por
// cada venta/movimiento que se complete (online o encolado) — es lo único
// que permite calcular el corte SIN poder preguntarle al servidor (Decisión
// 1 de la arquitectura, ya cerrada: gana el corte local).
//
// Devoluciones y abonos de crédito quedan FUERA a propósito: no son
// encolables en la Parte A (eso es Parte C), así que su aporte real siempre
// es 0 mientras el turno completo transcurrió offline — omitirlos aquí no es
// una simplificación, es el cálculo correcto para lo que SÍ puede pasar sin
// internet en esta parte del sprint.

import { STORE_TURNO_LOCAL, guardar, obtenerUno } from "./db";
import type { FormaPago, MovimientoCaja, Turno } from "@/lib/types";

const ID_FIJO = "actual";
const PREFIJO_ID_LOCAL = "local-";

export interface TurnoLocalEstado {
  id: "actual";
  turno: Turno | null;
  // Clave de idempotencia con la que se abrió ESTE turno (haya sincronizado
  // ya o no) — cerrar_turno()/registrar_movimiento_caja() offline la
  // necesitan para resolver el id real si la apertura todavía no sincronizó
  // (ver cola-turno.ts::resolverTurnoId).
  idempotenciaApertura: string | null;
  numVentas: number;
  totalVentas: number; // centavos — total de venta (incluye la parte a crédito, si la hubo)
  totalesFormaPago: Partial<Record<FormaPago, number>>; // centavos — SOLO pagos reales (nunca 'credito')
  entradasAcumuladas: number; // centavos
  salidasAcumuladas: number;  // centavos
  actualizadoEn: string;
}

function vacio(): TurnoLocalEstado {
  return {
    id: ID_FIJO,
    turno: null,
    idempotenciaApertura: null,
    numVentas: 0,
    totalVentas: 0,
    totalesFormaPago: {},
    entradasAcumuladas: 0,
    salidasAcumuladas: 0,
    actualizadoEn: new Date().toISOString(),
  };
}

export function esIdTurnoLocal(id: string): boolean {
  return id.startsWith(PREFIJO_ID_LOCAL);
}

// Turno "de mentiras" para que /cobro y /turno puedan operar de inmediato tras
// abrir offline, antes de que exista un id real del servidor. Los campos que
// solo el servidor calcula (totales, diferencia…) quedan null, como cualquier
// turno recién abierto.
export function crearTurnoLocalTemporal(idempotencia: string, fondoInicial: number, creadoEn: string): Turno {
  return {
    id: `${PREFIJO_ID_LOCAL}${idempotencia}`,
    tenant_id: "",
    sucursal_id: null,
    cajero_id: null,
    fondo_inicial: fondoInicial,
    apertura: creadoEn,
    cierre: null,
    estado: "abierto",
    conteo_efectivo: null,
    efectivo_esperado: null,
    diferencia: null,
    totales_forma_pago: null,
    total_abonos: null,
    total_devoluciones: null,
    total_entradas_caja: null,
    total_salidas_caja: null,
    created_at: creadoEn,
  };
}

// Movimiento "de mentiras" para que la lista de /turno muestre de inmediato
// una entrada/salida registrada offline, antes de que exista un id real del
// servidor (mismo criterio que crearTurnoLocalTemporal). Si el cajero lo
// cancela ANTES de que sincronice, turno-client.tsx simplemente lo quita de
// la cola sin mandar nada — nunca llegó al servidor, así que no hace falta
// un reverso.
export function crearMovimientoCajaLocalTemporal(
  idempotencia: string,
  turnoId: string,
  tipo: "entrada" | "salida",
  monto: number,
  motivo: string | null,
  creadoEn: string,
): MovimientoCaja {
  return {
    id: `${PREFIJO_ID_LOCAL}${idempotencia}`,
    tenant_id: "",
    turno_id: turnoId,
    tipo,
    monto,
    motivo,
    usuario_id: null,
    reverso_de: null,
    idempotencia,
    created_at: creadoEn,
  };
}

export async function leerEstadoTurnoLocal(): Promise<TurnoLocalEstado> {
  const estado = await obtenerUno<TurnoLocalEstado>(STORE_TURNO_LOCAL, ID_FIJO);
  return estado ?? vacio();
}

// `undefined` = este dispositivo NUNCA ha guardado un estado de turno local
// (nunca se visitó /turno) — distinto de "sí se guardó, y es que no hay
// ninguno abierto" (que devuelve un objeto con `turno: null`). El gate de
// /cobro (cobro-gate.tsx) necesita esta distinción: sin ella no puede saber
// si debe confiar en el local o en la foto del servidor cuando el local
// "dice que no hay turno" — podría ser verdad, o simplemente que este
// dispositivo nunca lo supo.
export async function leerEstadoTurnoLocalCrudo(): Promise<TurnoLocalEstado | undefined> {
  return obtenerUno<TurnoLocalEstado>(STORE_TURNO_LOCAL, ID_FIJO);
}

// Se llama cuando SE SABE con certeza cuál es el turno vigente: tras un fetch
// online exitoso (turnoAbierto()) o justo al abrir/cerrar (online u offline).
// El corte corriendo se reinicia SOLO si cambia de identidad de turno (abrir
// uno nuevo) — cerrar no lo reinicia (el corte final ya se leyó antes de
// llegar aquí, ver calcularCorteLocal).
export async function fijarTurnoLocal(turno: Turno | null, idempotenciaApertura: string | null = null): Promise<void> {
  const anterior = await leerEstadoTurnoLocal();
  const mismoTurno = anterior.turno != null && turno != null && anterior.turno.id === turno.id;
  await guardar<TurnoLocalEstado>(STORE_TURNO_LOCAL, {
    id: ID_FIJO,
    turno,
    idempotenciaApertura: turno ? (mismoTurno ? anterior.idempotenciaApertura : idempotenciaApertura) : null,
    numVentas: mismoTurno ? anterior.numVentas : 0,
    totalVentas: mismoTurno ? anterior.totalVentas : 0,
    totalesFormaPago: mismoTurno ? anterior.totalesFormaPago : {},
    entradasAcumuladas: mismoTurno ? anterior.entradasAcumuladas : 0,
    salidasAcumuladas: mismoTurno ? anterior.salidasAcumuladas : 0,
    actualizadoEn: new Date().toISOString(),
  });
}

// abrir_turno() sincronizó: el turno pasa de un id LOCAL a uno real del
// servidor. Se identifica por la clave de apertura (no por el id, que
// justamente está cambiando) y se preserva TODO el corte acumulado — es el
// MISMO turno, solo cambia su identidad servidor.
export async function actualizarTurnoLocalPorApertura(aperturaIdempotencia: string, turnoReal: Turno): Promise<void> {
  const actual = await leerEstadoTurnoLocal();
  if (actual.idempotenciaApertura !== aperturaIdempotencia) return;
  await guardar<TurnoLocalEstado>(STORE_TURNO_LOCAL, {
    ...actual,
    turno: turnoReal,
    actualizadoEn: new Date().toISOString(),
  });
}

// Se llama tras CUALQUIER venta que se complete (online o encolada) mientras
// el turno esté abierto — cobro-client.tsx la invoca justo después de mostrar
// el ticket. `pagos` es la lista real que se mandó al servidor: se filtra
// 'credito' (nunca genera una fila `pago`, se acumula como cargo — igual
// criterio que resumenTurno/cerrar_turno).
export async function registrarVentaLocal(
  pagos: { forma: string; monto: number }[],
  total: number,
): Promise<void> {
  const actual = await leerEstadoTurnoLocal();
  if (!actual.turno) return; // sin turno local conocido, no hay dónde acumular
  const totalesFormaPago = { ...actual.totalesFormaPago };
  for (const p of pagos) {
    if (p.forma === "credito") continue;
    const forma = p.forma as FormaPago;
    totalesFormaPago[forma] = (totalesFormaPago[forma] ?? 0) + p.monto;
  }
  await guardar<TurnoLocalEstado>(STORE_TURNO_LOCAL, {
    ...actual,
    numVentas: actual.numVentas + 1,
    totalVentas: actual.totalVentas + total,
    totalesFormaPago,
    actualizadoEn: new Date().toISOString(),
  });
}

// Se llama tras registrar/cancelar un movimiento de caja (online o
// encolado). `signo` -1 es para revertir (cancelación) el monto que ya se
// había sumado — nunca se registra un reverso_entrada/reverso_salida como su
// propio tipo aquí, se ajusta el mismo acumulador que su original.
export async function ajustarMovimientoCajaLocal(
  tipo: "entrada" | "salida",
  monto: number,
  signo: 1 | -1 = 1,
): Promise<void> {
  const actual = await leerEstadoTurnoLocal();
  if (!actual.turno) return;
  const delta = monto * signo;
  await guardar<TurnoLocalEstado>(STORE_TURNO_LOCAL, {
    ...actual,
    entradasAcumuladas: tipo === "entrada" ? actual.entradasAcumuladas + delta : actual.entradasAcumuladas,
    salidasAcumuladas: tipo === "salida" ? actual.salidasAcumuladas + delta : actual.salidasAcumuladas,
    actualizadoEn: new Date().toISOString(),
  });
}

// El corte local (Decisión 1 de la arquitectura, ya cerrada: gana el corte
// local — el servidor recalcula al sincronizar y, si no coincide, registra
// la discrepancia de forma visible, nunca corrige en silencio).
export function calcularEfectivoEsperadoLocal(estado: TurnoLocalEstado): number {
  const fondo = estado.turno?.fondo_inicial ?? 0;
  const efectivo = estado.totalesFormaPago.efectivo ?? 0;
  return fondo + efectivo + estado.entradasAcumuladas - estado.salidasAcumuladas;
}
