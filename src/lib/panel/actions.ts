"use server";
// Lecturas de solo lectura para el Panel del dueño (Sprint 6 · E6).
// Sin RPC ni escrituras: solo SELECT sobre las mismas tablas que ya usa 
// /turno, bajo el mismo RLS por tenant (ver AGENTS.md — "tabla que guarda
// dinero" no aplica aquí porque no se escribe nada).

import { requireRol } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";
import { leerTodas } from "@/lib/supabase/leer-todas";
import { resumenTurno } from "@/lib/turno/actions";
import type { FormaPago, Turno } from "@/lib/types";
import { errorDeBase } from "@/lib/acciones/errores";

// Zona horaria de la tienda del piloto (Mazatlán, Sinaloa). "Hoy" se calcula
// en esta zona, no en UTC (ni en la del servidor) — si el corte fuera a
// medianoche UTC, entre ~17:00 y 24:00 hora local ya contaría como "mañana".
// TODO: tenant-configurable — la columna `sucursal.zona_horaria` ya existe
// (ver /configuracion), falta exponerla aquí cuando haya más de un tenant.
const ZONA_TIENDA = "America/Mazatlan";

// Diferencia (ms) entre "cómo se lee la hora en `zona`" y la hora UTC real,
// evaluada en el instante `fecha`. Truco estándar sin librería de fechas:
// formatea `fecha` en `zona`, reinterpreta esos mismos números como si
// fueran UTC, y resta el instante real — la diferencia es el offset vigente
// en ese momento (soporta DST si la zona lo tuviera; America/Mazatlan hoy
// no, pero el cálculo no depende de asumirlo).
function offsetMs(fecha: Date, zona: string): number {
  const partes = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", {
      timeZone: zona,
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    })
      .formatToParts(fecha)
      .map((p) => [p.type, p.value]),
  );
  const comoUTC = Date.UTC(
    Number(partes.year),
    Number(partes.month) - 1,
    Number(partes.day),
    Number(partes.hour),
    Number(partes.minute),
    Number(partes.second),
  );
  return comoUTC - fecha.getTime();
}

// Rango [inicio, fin) del "día de hoy" en `zona`, como instantes UTC listos
// para filtrar `created_at` (que Postgres guarda en UTC).
function rangoHoy(zona: string, ahora: Date): { inicio: string; fin: string } {
  const offset = offsetMs(ahora, zona);
  const partes = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", {
      timeZone: zona,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    })
      .formatToParts(ahora)
      .map((p) => [p.type, p.value]),
  );
  const medianocheComoUTC = Date.UTC(
    Number(partes.year),
    Number(partes.month) - 1,
    Number(partes.day),
    0,
    0,
    0,
  );
  const inicio = new Date(medianocheComoUTC - offset);
  const fin = new Date(inicio.getTime() + 24 * 60 * 60 * 1000);
  return { inicio: inicio.toISOString(), fin: fin.toISOString() };
}

export type ResumenHoy = {
  fechaLabel: string; // "hoy" en la zona de la tienda, ya formateado para mostrar
  numVentas: number;
  totalVentas: number; // centavos
  totalesFormaPago: Partial<Record<FormaPago, number>>; // centavos
};

export async function resumenHoy(): Promise<ResumenHoy> {
  await requireRol("dueno_admin");
  const supabase = await createClient();
  const ahora = new Date();
  const { inicio, fin } = rangoHoy(ZONA_TIENDA, ahora);

  // Por páginas (A5): un día con más de 1000 tickets no debe sumar de menos.
  type FilaVenta = { id: string; total: number; pago: { forma: FormaPago; monto: number }[] };
  const filas = await leerTodas<FilaVenta>(
    (desde, hasta) =>
      supabase
        .from("venta")
        .select("id, total, pago ( forma, monto )", { count: "exact" })
        .eq("estado", "cobrada")
        .gte("created_at", inicio)
        .lt("created_at", fin)
        .order("created_at", { ascending: true })
        .order("id", { ascending: true })
        .range(desde, hasta)
        .overrideTypes<FilaVenta[], { merge: false }>(),
    (v) => v.id,
  );

  const totalesFormaPago: Partial<Record<FormaPago, number>> = {};
  let totalVentas = 0;
  for (const v of filas) {
    totalVentas += v.total;
    for (const p of v.pago ?? []) {
      totalesFormaPago[p.forma] = (totalesFormaPago[p.forma] ?? 0) + p.monto;
    }
  }

  const fechaLabel = new Intl.DateTimeFormat("es-MX", {
    timeZone: ZONA_TIENDA,
    weekday: "long",
    day: "numeric",
    month: "long",
  }).format(ahora);

  return { fechaLabel, numVentas: filas.length, totalVentas, totalesFormaPago };
}

export type TurnoActualPanel = {
  turno: Turno;
  cajeroNombre: string | null;
  efectivoEsperado: number; // centavos: fondo_inicial + efectivo cobrado en curso
} | null;

type CajeroEmbed = { nombre: string } | { nombre: string }[] | null;

export async function turnoActual(): Promise<TurnoActualPanel> {
  await requireRol("dueno_admin");
  const supabase = await createClient();
  // Trae el turno y el nombre del cajero en una sola consulta (embed) — dos
  // consultas en serie aquí no se pueden paralelizar (la segunda depende del
  // cajero_id de la primera), así que evitarlas de raíz es mejor que
  // paralelizarlas (ver AGENTS.md "sesión por request").
  const { data, error } = await supabase
    .from("turno")
    .select("*, cajero:cajero_id ( nombre )")
    .eq("estado", "abierto")
    .maybeSingle();

  if (error) throw errorDeBase(error);
  if (!data) return null;

  const { cajero, ...turno } = data as Turno & { cajero: CajeroEmbed };
  const cajeroNombre = Array.isArray(cajero) ? (cajero[0]?.nombre ?? null) : (cajero?.nombre ?? null);

  // Mismo efectivo esperado que /turno y que cerrar_turno(): resumenTurno ya lo
  // calcula completo (fondo + efectivo de ventas + abonos − devoluciones +
  // entradas − salidas de caja). Antes aquí se re-sumaba a mano solo fondo +
  // ventas + abonos, y el panel del dueño mostraba otra cifra que el corte en
  // cuanto había una devolución o un movimiento de caja.
  const resumen = await resumenTurno(turno);
  return { turno, cajeroNombre, efectivoEsperado: resumen.efectivoEsperado };
}

// ---- Dinero fuera de corte (auditoría 9-dic-2026, A1/A2) --------------------
// Todo movimiento de EFECTIVO de los últimos DIAS_FUERA_DE_CORTE días que no
// entró en ningún corte de caja:
//   * "Llegó después del corte": venta o abono offline que se sincronizó cuando
//     su turno ya estaba cerrado (fuera_de_corte = true). Se queda en su turno
//     real, pero el corte congelado no lo incluye — la diferencia de ese corte
//     se explica con esto.
//   * "Sin turno": se cobró, se abonó o se devolvió sin ningún turno abierto.
// Solo lectura (RLS por tenant). Se muestra en el panel del dueño para que el
// dinero no "desaparezca" en silencio.
const DIAS_FUERA_DE_CORTE = 30;

export type MovimientoFueraDeCorte = {
  id: string;
  clase: "venta" | "abono" | "reverso_abono" | "devolucion";
  motivo: "tarde" | "sin_turno";
  referencia: string | null; // folio de la venta, si aplica
  creadoEn: string;
  efectivo: number; // centavos, con signo: + entró al cajón, − salió del cajón
};

export type DineroFueraDeCorte = {
  dias: number;
  movimientos: MovimientoFueraDeCorte[]; // más reciente primero
  netoEfectivo: number; // centavos
};

export async function dineroFueraDeCorte(): Promise<DineroFueraDeCorte> {
  await requireRol("dueno_admin");
  const supabase = await createClient();
  const desde = new Date(Date.now() - DIAS_FUERA_DE_CORTE * 24 * 60 * 60 * 1000).toISOString();
  const filtroTardeOSinTurno = "fuera_de_corte.eq.true,turno_id.is.null";

  // Todo, por páginas (A5): el neto se suma de la lista completa — un tope
  // (antes .limit(200)) lo dejaba de menos sin avisar.
  type FilaVenta = {
    id: string;
    folio: string;
    created_at: string;
    fuera_de_corte: boolean;
    pago: { forma: FormaPago; monto: number }[];
  };
  type FilaCuenta = {
    id: string;
    tipo: "abono" | "reverso_abono";
    monto: number;
    created_at: string;
    fuera_de_corte: boolean;
  };
  type VentaEmbed = { folio: string } | { folio: string }[] | null;
  type FilaDevolucion = { id: string; total: number; created_at: string; venta: VentaEmbed };

  const [ventas, cuenta, devoluciones] = await Promise.all([
    leerTodas<FilaVenta>(
      (ini, fin) =>
        supabase
          .from("venta")
          .select("id, folio, created_at, fuera_de_corte, pago ( forma, monto )", { count: "exact" })
          .or(filtroTardeOSinTurno)
          .gte("created_at", desde)
          .order("created_at", { ascending: true })
          .order("id", { ascending: true })
          .range(ini, fin)
          .overrideTypes<FilaVenta[], { merge: false }>(),
      (v) => v.id,
    ),
    leerTodas<FilaCuenta>(
      (ini, fin) =>
        supabase
          .from("movimiento_cuenta")
          .select("id, tipo, monto, forma, created_at, fuera_de_corte", { count: "exact" })
          .in("tipo", ["abono", "reverso_abono"])
          .eq("forma", "efectivo")
          .or(filtroTardeOSinTurno)
          .gte("created_at", desde)
          .order("created_at", { ascending: true })
          .order("id", { ascending: true })
          .range(ini, fin)
          .overrideTypes<FilaCuenta[], { merge: false }>(),
      (m) => m.id,
    ),
    leerTodas<FilaDevolucion>(
      (ini, fin) =>
        supabase
          .from("devolucion")
          .select("id, total, created_at, venta:venta_id ( folio )", { count: "exact" })
          .is("turno_id", null)
          .eq("a_cuenta", false)
          .gte("created_at", desde)
          .order("created_at", { ascending: true })
          .order("id", { ascending: true })
          .range(ini, fin)
          .overrideTypes<FilaDevolucion[], { merge: false }>(),
      (d) => d.id,
    ),
  ]);

  const movimientos: MovimientoFueraDeCorte[] = [];

  for (const v of ventas) {
    const efectivo = (v.pago ?? []).filter((p) => p.forma === "efectivo").reduce((s, p) => s + p.monto, 0);
    if (efectivo === 0) continue; // tarjeta/transferencia/crédito: no mueve el cajón
    movimientos.push({
      id: v.id,
      clase: "venta",
      motivo: v.fuera_de_corte ? "tarde" : "sin_turno",
      referencia: v.folio,
      creadoEn: v.created_at,
      efectivo,
    });
  }

  for (const m of cuenta) {
    movimientos.push({
      id: m.id,
      clase: m.tipo,
      motivo: m.fuera_de_corte ? "tarde" : "sin_turno",
      referencia: null,
      creadoEn: m.created_at,
      efectivo: m.tipo === "abono" ? m.monto : -m.monto,
    });
  }

  for (const d of devoluciones) {
    if (d.total === 0) continue;
    const venta = Array.isArray(d.venta) ? d.venta[0] : d.venta;
    movimientos.push({
      id: d.id,
      clase: "devolucion",
      motivo: "sin_turno",
      referencia: venta?.folio ?? null,
      creadoEn: d.created_at,
      efectivo: -d.total,
    });
  }

  movimientos.sort((a, b) => Date.parse(b.creadoEn) - Date.parse(a.creadoEn));
  const netoEfectivo = movimientos.reduce((s, m) => s + m.efectivo, 0);
  return { dias: DIAS_FUERA_DE_CORTE, movimientos, netoEfectivo };
}
