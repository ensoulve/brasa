"use server";
// Acciones del servidor para turnos y corte de caja (Sprint 5 · E4).
// abrirTurno()/cerrarTurno() son wrappers delgados sobre los RPC
// (SECURITY DEFINER, única puerta de escritura — ver
// supabase/migrations/20260702000001_turnos_inventario.sql). turnoAbierto()
// y resumenTurno() son de solo lectura: RLS ya filtra por tenant, no
// necesitan RPC.

import { createClient } from "@/lib/supabase/server";
import { requireSesion } from "@/lib/auth/dal";
import type { FormaPago, MovimientoCuenta, Turno } from "@/lib/types";

export async function turnoAbierto(): Promise<Turno | null> {
  await requireSesion();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("turno")
    .select("*")
    .eq("estado", "abierto")
    .maybeSingle();

  if (error) throw new Error(error.message);
  return data as Turno | null;
}

export async function abrirTurno(fondoInicial: number): Promise<Turno> {
  await requireSesion();
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("abrir_turno", {
    _fondo_inicial: fondoInicial,
  });

  if (error) throw new Error(error.message);
  return data as Turno;
}

export async function cerrarTurno(turnoId: string, conteoEfectivo: number): Promise<Turno> {
  await requireSesion();
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("cerrar_turno", {
    _turno_id: turnoId,
    _conteo_efectivo: conteoEfectivo,
  });

  if (error) throw new Error(error.message);
  return data as Turno;
}

export type ResumenTurno = {
  numVentas: number;
  totalVentas: number; // centavos
  totalesFormaPago: Partial<Record<FormaPago, number>>; // centavos — VENTAS por forma
  // Abonos de crédito por forma, atribuidos a este turno (Sprint 7). Espejo en
  // vivo de turno.total_abonos que congela cerrar_turno(). El efectivo de aquí
  // SÍ cuenta para el efectivo esperado del corte; una venta a crédito no.
  totalesAbonos: Partial<Record<FormaPago, number>>; // centavos
  // Ventas cobradas en la misma ventana de tiempo de este turno que no
  // quedaron con turno_id (p. ej. otro cajero cobró en el mismo dispositivo
  // sin turno propio) — se muestran, nunca se esconden (ver nota de
  // cabecera de la migración de Sprint 5 sobre por qué turno_id es nullable).
  ventasSinTurno: number;
};

export async function resumenTurno(turno: Turno): Promise<ResumenTurno> {
  await requireSesion();
  const supabase = await createClient();

  // Solo ventas cobradas (espejo del filtro de cerrar_turno() — ver
  // migración 20260703000002_corte_solo_cobradas.sql). Hoy no hay ventas
  // canceladas, pero el resumen en vivo debe cuadrar con el corte congelado
  // el día que las haya.
  const qVentas = supabase
    .from("venta")
    .select("id, total, pago ( forma, monto )")
    .eq("turno_id", turno.id)
    .eq("estado", "cobrada");

  // Abonos atribuidos a este turno (por movimiento_cuenta.turno_id, igual que
  // el corte congelado — no por ventana de tiempo), NETOS de reversos: un
  // reverso_abono resta (espejo del neteo de cerrar_turno).
  const qAbonos = supabase
    .from("movimiento_cuenta")
    .select("forma, monto, tipo")
    .eq("turno_id", turno.id)
    .in("tipo", ["abono", "reverso_abono"]);

  let qSinTurno = supabase
    .from("venta")
    .select("id", { count: "exact", head: true })
    .is("turno_id", null)
    .gte("created_at", turno.apertura);
  if (turno.cierre) qSinTurno = qSinTurno.lte("created_at", turno.cierre);

  // Las tres consultas son independientes (filtros distintos) — van en paralelo.
  const [
    { data: ventas, error },
    { data: abonos, error: errorAbonos },
    { count: ventasSinTurno, error: errorSinTurno },
  ] = await Promise.all([qVentas, qAbonos, qSinTurno]);

  if (error) throw new Error(error.message);
  if (errorAbonos) throw new Error(errorAbonos.message);
  if (errorSinTurno) throw new Error(errorSinTurno.message);

  const filas = (ventas ?? []) as { id: string; total: number; pago: { forma: FormaPago; monto: number }[] }[];
  const totalesFormaPago: Partial<Record<FormaPago, number>> = {};
  let totalVentas = 0;
  for (const v of filas) {
    totalVentas += v.total;
    for (const p of v.pago ?? []) {
      totalesFormaPago[p.forma] = (totalesFormaPago[p.forma] ?? 0) + p.monto;
    }
  }

  const totalesAbonos: Partial<Record<FormaPago, number>> = {};
  for (const a of (abonos ?? []) as { forma: FormaPago; monto: number; tipo: MovimientoCuenta["tipo"] }[]) {
    const signo = a.tipo === "reverso_abono" ? -1 : 1;
    totalesAbonos[a.forma] = (totalesAbonos[a.forma] ?? 0) + signo * a.monto;
  }

  return {
    numVentas: filas.length,
    totalVentas,
    totalesFormaPago,
    totalesAbonos,
    ventasSinTurno: ventasSinTurno ?? 0,
  };
}
