"use server";
// Lecturas de solo lectura para el Panel del dueño (Sprint 6 · E6). El
// candado de permisos (requireRol("dueno_admin")) vive en la página, no
// aquí — estas funciones asumen que ya se validó. Sin RPC ni escrituras:
// solo SELECT sobre las mismas tablas que ya usa /turno, bajo el mismo RLS
// por tenant (ver AGENTS.md — "tabla que guarda dinero" no aplica aquí
// porque no se escribe nada).

import { createClient } from "@/lib/supabase/server";
import { resumenTurno } from "@/lib/turno/actions";
import type { FormaPago, Turno } from "@/lib/types";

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
  const supabase = await createClient();
  const ahora = new Date();
  const { inicio, fin } = rangoHoy(ZONA_TIENDA, ahora);

  const { data: ventas, error } = await supabase
    .from("venta")
    .select("id, total, pago ( forma, monto )")
    .eq("estado", "cobrada")
    .gte("created_at", inicio)
    .lt("created_at", fin);

  if (error) throw new Error(error.message);

  const filas = (ventas ?? []) as {
    id: string;
    total: number;
    pago: { forma: FormaPago; monto: number }[];
  }[];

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

  if (error) throw new Error(error.message);
  if (!data) return null;

  const { cajero, ...turno } = data as Turno & { cajero: CajeroEmbed };
  const cajeroNombre = Array.isArray(cajero) ? (cajero[0]?.nombre ?? null) : (cajero?.nombre ?? null);

  const resumen = await resumenTurno(turno);
  // El efectivo esperado suma el efectivo de ventas Y los abonos en efectivo
  // del turno (Sprint 7) — espejo de cerrar_turno(). Una venta a crédito no
  // aporta efectivo.
  const efectivoEsperado =
    turno.fondo_inicial +
    (resumen.totalesFormaPago.efectivo ?? 0) +
    (resumen.totalesAbonos.efectivo ?? 0);

  return { turno, cajeroNombre, efectivoEsperado };
}
