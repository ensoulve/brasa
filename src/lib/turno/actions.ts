"use server";
// Acciones del servidor para turnos y corte de caja (Sprint 5 · E4).
// abrirTurnoBase()/cerrarTurnoBase() son wrappers delgados sobre los RPC
// (SECURITY DEFINER, única puerta de escritura — ver
// supabase/migrations/20260702000001_turnos_inventario.sql). turnoAbierto()
// y resumenTurno() son de solo lectura: RLS ya filtra por tenant, no
// necesitan RPC.

import { createClient } from "@/lib/supabase/server";
import { leerTodas } from "@/lib/supabase/leer-todas";
import { requireSesion } from "@/lib/auth/dal";
import type {
  EstadoVenta,
  FormaPago,
  MovimientoCaja,
  MovimientoCuenta,
  Turno,
} from "@/lib/types";
import { ErrorDeNegocio, errorDeBase } from "@/lib/acciones/errores";
import { comoResultado, exigirDuenoOperacion } from "@/lib/acciones/servidor";
import { rpcIdempotente } from "@/lib/acciones/rpc-idempotente";
import type { OperacionEsperada } from "@/lib/acciones/dueno-operacion";

export async function turnoAbierto(): Promise<Turno | null> {
  await requireSesion();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("turno")
    .select("*")
    .eq("estado", "abierto")
    .maybeSingle();

  if (error) throw errorDeBase(error);
  return data as Turno | null;
}

// Clave de reintento + hora real (Sprint 20 · Parte A3, offline): igual
// patrón que crearVenta — si el turno ya se abrió con esta misma clave,
// abrir_turno() la regresa tal cual en vez de chocar con "ya hay un turno
// abierto" (que sería justo el turno que este mismo reintento creó antes).
export type AbrirTurnoOpciones = {
  idempotencia?: string;
  creadoEn?: string;
  // Cola offline (M4): de quién es la operación. Si no coincide con la
  // sesión, no se registra y regresa el código "otra_sesion"/"otra_tienda".
  esperado?: OperacionEsperada;
};

async function abrirTurnoBase(fondoInicial: number, opciones: AbrirTurnoOpciones = {}): Promise<Turno> {
  exigirDuenoOperacion(await requireSesion(), opciones.esperado);
  const supabase = await createClient();
  const idempotencia = opciones.idempotencia ?? crypto.randomUUID();
  const { data, error } = await rpcIdempotente(() =>
    supabase.rpc("abrir_turno", {
      _fondo_inicial: fondoInicial,
      _idempotencia: idempotencia,
      _creado_en: opciones.creadoEn ?? null,
    }),
  );

  if (error) throw errorDeBase(error);
  return data as Turno;
}

export type CerrarTurnoOpciones = {
  idempotencia?: string;
  creadoEn?: string;
  // Cola offline (M4): de quién es la operación. Si no coincide con la
  // sesión, no se registra y regresa el código "otra_sesion"/"otra_tienda".
  esperado?: OperacionEsperada;
};

async function cerrarTurnoBase(
  turnoId: string,
  conteoEfectivo: number,
  opciones: CerrarTurnoOpciones = {},
): Promise<Turno> {
  exigirDuenoOperacion(await requireSesion(), opciones.esperado);
  const supabase = await createClient();
  const idempotencia = opciones.idempotencia ?? crypto.randomUUID();
  const { data, error } = await rpcIdempotente(() =>
    supabase.rpc("cerrar_turno", {
      _turno_id: turnoId,
      _conteo_efectivo: conteoEfectivo,
      _idempotencia: idempotencia,
      _cerrado_en: opciones.creadoEn ?? null,
    }),
  );

  if (error) throw errorDeBase(error);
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
  // Devoluciones del turno (Sprint 10A). El reembolso SIEMPRE sale en efectivo,
  // así que BAJA el efectivo esperado. Espejo en vivo de turno.total_devoluciones.
  totalDevoluciones: number; // centavos
  // Movimientos de caja del turno (Sprint 13), NETOS de reversos. Las entradas
  // SUMAN y las salidas RESTAN al efectivo esperado. Espejo en vivo de
  // turno.total_entradas_caja / total_salidas_caja.
  totalEntradasCaja: number; // centavos (≥ 0)
  totalSalidasCaja: number;  // centavos (≥ 0)
  // Efectivo esperado en vivo (espejo de cerrar_turno): fondo + efectivo FÍSICO
  // que entró por ventas (TODAS, sin filtrar estado) + abonos efectivo −
  // devoluciones + entradas de caja − salidas de caja. NO cuenta las ventas sin
  // turno (se muestran aparte).
  efectivoEsperado: number; // centavos
  // Ventas cobradas en la misma ventana de tiempo de este turno que no
  // quedaron con turno_id (p. ej. otro cajero cobró en el mismo dispositivo
  // sin turno propio) — se muestran, nunca se esconden (ver nota de
  // cabecera de la migración de Sprint 5 sobre por qué turno_id es nullable).
  ventasSinTurno: number;
};

export async function resumenTurno(turno: Turno): Promise<ResumenTurno> {
  await requireSesion();
  const supabase = await createClient();

  // TODAS las ventas del turno (con estado). El DESGLOSE de ventas filtra
  // 'cobrada' en código ("cuánto vendí"), pero el EFECTIVO FÍSICO cuenta el
  // efectivo de todas — una venta cancelada igual metió efectivo al cajón; su
  // reembolso se resta como devolución (filtrar Y restar sería doble-conteo).
  // Espejo exacto de cerrar_turno() (§4 de 20260712000001_devoluciones.sql).
  //
  // Todas las listas van por páginas (auditoría 9-dic-2026, A5): un turno
  // largo pasa de 1000 ventas y PostgREST cortaría en silencio — el
  // efectivo esperado saldría de menos.
  type FilaVenta = { id: string; total: number; estado: EstadoVenta; pago: { forma: FormaPago; monto: number }[] };
  const qVentas = leerTodas<FilaVenta>(
    (desde, hasta) =>
      supabase
        .from("venta")
        .select("id, total, estado, pago ( forma, monto )", { count: "exact" })
        .eq("turno_id", turno.id)
        .order("created_at", { ascending: true })
        .order("id", { ascending: true })
        .range(desde, hasta)
        .overrideTypes<FilaVenta[], { merge: false }>(),
    (v) => v.id,
  );

  // Abonos atribuidos a este turno (por movimiento_cuenta.turno_id, igual que
  // el corte congelado — no por ventana de tiempo), NETOS de reversos: un
  // reverso_abono resta (espejo del neteo de cerrar_turno).
  type FilaAbono = { id: string; forma: FormaPago; monto: number; tipo: MovimientoCuenta["tipo"] };
  const qAbonos = leerTodas<FilaAbono>(
    (desde, hasta) =>
      supabase
        .from("movimiento_cuenta")
        .select("id, forma, monto, tipo", { count: "exact" })
        .eq("turno_id", turno.id)
        .in("tipo", ["abono", "reverso_abono"])
        .order("created_at", { ascending: true })
        .order("id", { ascending: true })
        .range(desde, hasta)
        .overrideTypes<FilaAbono[], { merge: false }>(),
    (a) => a.id,
  );

  // Devoluciones EN EFECTIVO del turno (a_cuenta=false): reembolsos que salieron
  // del cajón y bajan el esperado. Las notas de crédito (a_cuenta=true, Sprint
  // 10B) bajan el saldo del cliente, no el efectivo → se excluyen. Espejo del
  // filtro de cerrar_turno (20260712000002_devolucion_credito.sql).
  const qDevoluciones = leerTodas<{ id: string; total: number }>(
    (desde, hasta) =>
      supabase
        .from("devolucion")
        .select("id, total", { count: "exact" })
        .eq("turno_id", turno.id)
        .eq("a_cuenta", false)
        .order("created_at", { ascending: true })
        .order("id", { ascending: true })
        .range(desde, hasta)
        .overrideTypes<{ id: string; total: number }[], { merge: false }>(),
    (d) => d.id,
  );

  // Movimientos de caja del turno (Sprint 13): entradas suman, salidas restan al
  // esperado, netas de reversos. Espejo del sumando de cerrar_turno.
  type FilaMovimiento = { id: string; tipo: MovimientoCaja["tipo"]; monto: number };
  const qMovimientos = leerTodas<FilaMovimiento>(
    (desde, hasta) =>
      supabase
        .from("movimiento_caja")
        .select("id, tipo, monto", { count: "exact" })
        .eq("turno_id", turno.id)
        .order("created_at", { ascending: true })
        .order("id", { ascending: true })
        .range(desde, hasta)
        .overrideTypes<FilaMovimiento[], { merge: false }>(),
    (m) => m.id,
  );

  let qSinTurno = supabase
    .from("venta")
    .select("id", { count: "exact", head: true })
    .is("turno_id", null)
    .gte("created_at", turno.apertura);
  if (turno.cierre) qSinTurno = qSinTurno.lte("created_at", turno.cierre);

  // Las consultas son independientes (filtros distintos) — van en paralelo.
  const [
    filas,
    abonos,
    devoluciones,
    movimientos,
    { count: ventasSinTurno, error: errorSinTurno },
  ] = await Promise.all([qVentas, qAbonos, qDevoluciones, qMovimientos, qSinTurno]);

  if (errorSinTurno) throw errorDeBase(errorSinTurno);

  const totalesFormaPago: Partial<Record<FormaPago, number>> = {};
  let totalVentas = 0;
  let numVentas = 0;
  let efectivoFisico = 0; // efectivo que entró por ventas, sin filtrar estado
  for (const v of filas) {
    for (const p of v.pago ?? []) {
      if (p.forma === "efectivo") efectivoFisico += p.monto;
    }
    if (v.estado !== "cobrada") continue; // el desglose de VENTAS no cuenta canceladas
    numVentas += 1;
    totalVentas += v.total;
    for (const p of v.pago ?? []) {
      totalesFormaPago[p.forma] = (totalesFormaPago[p.forma] ?? 0) + p.monto;
    }
  }

  const totalesAbonos: Partial<Record<FormaPago, number>> = {};
  for (const a of abonos) {
    const signo = a.tipo === "reverso_abono" ? -1 : 1;
    totalesAbonos[a.forma] = (totalesAbonos[a.forma] ?? 0) + signo * a.monto;
  }

  const totalDevoluciones = devoluciones.reduce((s, d) => s + d.total, 0);

  // Entradas y salidas de caja NETAS de reversos (mismo signo que cerrar_turno):
  // entrada +, reverso_entrada −; salida +, reverso_salida − (cada total ≥ 0).
  let totalEntradasCaja = 0;
  let totalSalidasCaja = 0;
  for (const m of movimientos) {
    if (m.tipo === "entrada") totalEntradasCaja += m.monto;
    else if (m.tipo === "reverso_entrada") totalEntradasCaja -= m.monto;
    else if (m.tipo === "salida") totalSalidasCaja += m.monto;
    else if (m.tipo === "reverso_salida") totalSalidasCaja -= m.monto;
  }

  const efectivoEsperado =
    turno.fondo_inicial +
    efectivoFisico +
    (totalesAbonos.efectivo ?? 0) -
    totalDevoluciones +
    totalEntradasCaja -
    totalSalidasCaja;

  return {
    numVentas,
    totalVentas,
    totalesFormaPago,
    totalesAbonos,
    totalDevoluciones,
    totalEntradasCaja,
    totalSalidasCaja,
    efectivoEsperado,
    ventasSinTurno: ventasSinTurno ?? 0,
  };
}

// ---- Movimientos de caja: entradas / salidas de efectivo (Sprint 13) --------
// Wrappers delgados sobre los RPC SECURITY DEFINER (única puerta de escritura,
// ver supabase/migrations/20260715000001_movimientos_caja.sql). El listado es
// de solo lectura: RLS filtra por tenant.

export async function listarMovimientosCaja(turnoId: string): Promise<MovimientoCaja[]> {
  await requireSesion();
  const supabase = await createClient();
  // Por páginas (A5), del más viejo al más nuevo, y se voltea para mostrar.
  const filas = await leerTodas<MovimientoCaja>(
    (desde, hasta) =>
      supabase
        .from("movimiento_caja")
        .select("*", { count: "exact" })
        .eq("turno_id", turnoId)
        .order("created_at", { ascending: true })
        .order("id", { ascending: true })
        .range(desde, hasta),
    (m) => m.id,
  );
  return filas.reverse();
}

async function registrarMovimientoCajaBase(
  turnoId: string,
  tipo: "entrada" | "salida",
  monto: number,
  opciones: { motivo?: string; idempotencia?: string; creadoEn?: string; esperado?: OperacionEsperada } = {},
): Promise<MovimientoCaja> {
  exigirDuenoOperacion(await requireSesion(), opciones.esperado);
  if (monto <= 0) throw new ErrorDeNegocio("El monto del movimiento debe ser mayor a cero.");
  const motivo = opciones.motivo?.trim() ?? "";
  if (tipo === "salida" && motivo === "") {
    throw new ErrorDeNegocio("Indica el motivo de la salida de efectivo.");
  }

  const supabase = await createClient();
  const idempotencia = opciones.idempotencia ?? crypto.randomUUID();
  const { data, error } = await rpcIdempotente(() =>
    supabase.rpc("registrar_movimiento_caja", {
      _turno_id: turnoId,
      _tipo: tipo,
      _monto: monto,
      _motivo: motivo === "" ? null : motivo,
      _idempotencia: idempotencia,
      _creado_en: opciones.creadoEn ?? null,
    }),
  );

  if (error) throw errorDeBase(error);
  return data as MovimientoCaja;
}

async function cancelarMovimientoCajaBase(
  movimientoId: string,
  opciones: { idempotencia?: string; esperado?: OperacionEsperada } = {},
): Promise<MovimientoCaja> {
  exigirDuenoOperacion(await requireSesion(), opciones.esperado);
  const supabase = await createClient();
  const idempotencia = opciones.idempotencia ?? crypto.randomUUID();
  const { data, error } = await rpcIdempotente(() =>
    supabase.rpc("cancelar_movimiento_caja", {
      _movimiento_id: movimientoId,
      _idempotencia: idempotencia,
    }),
  );

  if (error) throw errorDeBase(error);
  return data as MovimientoCaja;
}

// ---- Acciones que llama la pantalla: regresan Resultado (ver src/lib/acciones/resultado.ts) ----

export async function abrirTurno(...args: Parameters<typeof abrirTurnoBase>) {
  return comoResultado(() => abrirTurnoBase(...args));
}

export async function cerrarTurno(...args: Parameters<typeof cerrarTurnoBase>) {
  return comoResultado(() => cerrarTurnoBase(...args));
}

export async function registrarMovimientoCaja(...args: Parameters<typeof registrarMovimientoCajaBase>) {
  return comoResultado(() => registrarMovimientoCajaBase(...args));
}

export async function cancelarMovimientoCaja(...args: Parameters<typeof cancelarMovimientoCajaBase>) {
  return comoResultado(() => cancelarMovimientoCajaBase(...args));
}
