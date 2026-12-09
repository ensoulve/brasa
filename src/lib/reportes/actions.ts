"use server";
// Reportes del negocio para el dueño (Sprint 8). Solo lectura.
//
// Agregación EN LA BASE (auditoría 9-dic-2026, A5): reporte_periodo() hace
// todas las sumas en SQL y regresa solo el resumen. Antes esta función bajaba
// ventas, líneas y catálogo completos para sumarlos aquí, y PostgREST corta
// cada consulta en 1000 filas: un mes con más de 1000 tickets o un catálogo
// de más de 1000 productos sumaba de menos sin avisar. Las reglas de cada
// cifra están documentadas en supabase/migrations/20261209000003_reporte_periodo.sql.
//
// Candado de rol en dos capas: requireRol aquí (una Server Action se puede
// llamar sin pasar por la página) y has_rol('dueno_admin') dentro de la RPC.

import { createClient } from "@/lib/supabase/server";
import { requireRol } from "@/lib/auth/dal";
import type { FormaPago } from "@/lib/types";
import { errorDeBase } from "@/lib/acciones/errores";

// Zona horaria de la tienda del piloto — mismo valor que panel/actions.ts y
// turno/actions.ts (duplicado a propósito: un módulo "use server" solo puede
// exportar funciones async, no constantes planas compartibles con el cliente).
const ZONA_TIENDA = "America/Mazatlan";
const TOP_PRODUCTOS = 10;

// ---------------------------------------------------------------------------
// Periodo — resuelto SIEMPRE en la zona horaria de la tienda, nunca en UTC ni
// en la del servidor (mismo motivo que rangoHoy() en panel/actions.ts: el
// corte de un día no puede caer a medianoche UTC).
// ---------------------------------------------------------------------------

export type PeriodoSeleccion =
  | { tipo: "hoy" }
  | { tipo: "ayer" }
  | { tipo: "semana" } // esta semana, inicia lunes
  | { tipo: "mes" }    // este mes calendario
  | { tipo: "personalizado"; desde: string; hasta: string }; // "YYYY-MM-DD", ambos inclusive

export type PeriodoResuelto = {
  inicio: string;  // ISO, límite inferior inclusive
  fin: string;     // ISO, límite superior exclusivo
  etiqueta: string; // para mostrar en el encabezado
};

// Offset (ms) entre "cómo se lee la hora en `zona`" y la hora UTC real en el
// instante `fecha` — idéntico a offsetMs() de panel/actions.ts.
function offsetMs(fecha: Date, zona: string): number {
  const partes = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", {
      timeZone: zona,
      hourCycle: "h23",
      year: "numeric", month: "2-digit", day: "2-digit",
      hour: "2-digit", minute: "2-digit", second: "2-digit",
    }).formatToParts(fecha).map((p) => [p.type, p.value]),
  );
  const comoUTC = Date.UTC(
    Number(partes.year), Number(partes.month) - 1, Number(partes.day),
    Number(partes.hour), Number(partes.minute), Number(partes.second),
  );
  return comoUTC - fecha.getTime();
}

// Año/mes/día calendario de `fecha` en `zona` (sin hora).
function partesFecha(fecha: Date, zona: string): { year: number; month: number; day: number } {
  const partes = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", {
      timeZone: zona, year: "numeric", month: "2-digit", day: "2-digit",
    }).formatToParts(fecha).map((p) => [p.type, p.value]),
  );
  return { year: Number(partes.year), month: Number(partes.month), day: Number(partes.day) };
}

// Rango [inicio, fin) de un solo día calendario en `zona`, desplazado
// `deltaDias` desde "hoy" (0 = hoy, -1 = ayer).
function rangoDia(ahora: Date, zona: string, deltaDias: number): { inicio: Date; fin: Date } {
  const offset = offsetMs(ahora, zona);
  const { year, month, day } = partesFecha(ahora, zona);
  const inicioUTC = Date.UTC(year, month - 1, day + deltaDias, 0, 0, 0);
  const inicio = new Date(inicioUTC - offset);
  return { inicio, fin: new Date(inicio.getTime() + 24 * 60 * 60 * 1000) };
}

// Rango [lunes de esta semana, lunes siguiente) en `zona`. El día de la
// semana se calcula sobre el triplete Y-M-D interpretado como UTC (el día de
// la semana de una fecha calendario no depende de a qué hora del día ni de
// zona horaria se evalúe) — getUTCDay(): 0=domingo...6=sábado; se traduce a
// "días desde el lunes" con (d+6)%7 para que la semana inicie en lunes.
function rangoSemana(ahora: Date, zona: string): { inicio: Date; fin: Date } {
  const offset = offsetMs(ahora, zona);
  const { year, month, day } = partesFecha(ahora, zona);
  const diaSemana = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
  const diasDesdeLunes = (diaSemana + 6) % 7;
  const lunesUTC = Date.UTC(year, month - 1, day - diasDesdeLunes, 0, 0, 0);
  const inicio = new Date(lunesUTC - offset);
  return { inicio, fin: new Date(inicio.getTime() + 7 * 24 * 60 * 60 * 1000) };
}

// Rango [día 1 de este mes, día 1 del siguiente) en `zona`.
function rangoMes(ahora: Date, zona: string): { inicio: Date; fin: Date } {
  const offset = offsetMs(ahora, zona);
  const { year, month } = partesFecha(ahora, zona);
  const inicio = new Date(Date.UTC(year, month - 1, 1, 0, 0, 0) - offset);
  const fin = new Date(Date.UTC(year, month, 1, 0, 0, 0) - offset);
  return { inicio, fin };
}

// Rango personalizado ["YYYY-MM-DD" desde, "YYYY-MM-DD" hasta] — ambos
// inclusive, tal como los captura un <input type="date"> sin zona horaria
// propia: se interpretan directo como fechas calendario de la tienda (mismo
// offset fijo, América/Mazatlán no observa horario de verano).
function rangoPersonalizado(ahora: Date, zona: string, desde: string, hasta: string): { inicio: Date; fin: Date } {
  const offset = offsetMs(ahora, zona);
  const [yd, md, dd] = desde.split("-").map(Number);
  const [yh, mh, dh] = hasta.split("-").map(Number);
  const inicio = new Date(Date.UTC(yd, md - 1, dd, 0, 0, 0) - offset);
  const fin = new Date(Date.UTC(yh, mh - 1, dh + 1, 0, 0, 0) - offset); // +1 día: el "hasta" es inclusive
  return { inicio, fin };
}

function formatoEtiqueta(zona: string, inicio: Date, fin: Date, tipo: PeriodoSeleccion["tipo"]): string {
  const finInclusive = new Date(fin.getTime() - 1000); // para mostrar el último día real, no la medianoche siguiente
  const fmtCorto = (d: Date) =>
    new Intl.DateTimeFormat("es-MX", { timeZone: zona, day: "numeric", month: "short" }).format(d);
  const fmtMes = (d: Date) =>
    new Intl.DateTimeFormat("es-MX", { timeZone: zona, month: "long", year: "numeric" }).format(d);
  const fmtDia = (d: Date) =>
    new Intl.DateTimeFormat("es-MX", { timeZone: zona, weekday: "long", day: "numeric", month: "long" }).format(d);

  switch (tipo) {
    case "hoy": return `Hoy, ${fmtDia(inicio)}`;
    case "ayer": return `Ayer, ${fmtDia(inicio)}`;
    case "semana": return `Esta semana (${fmtCorto(inicio)} – ${fmtCorto(finInclusive)})`;
    case "mes": {
      const label = fmtMes(inicio);
      return label.charAt(0).toUpperCase() + label.slice(1);
    }
    case "personalizado": return `${fmtCorto(inicio)} – ${fmtCorto(finInclusive)}`;
  }
}

// No exportada: en un módulo "use server", Next.js exige que TODO export sea
// una función async (es una Server Action) — esta es un cálculo síncrono
// interno de reportePeriodo(), no una acción en sí misma.
function resolverPeriodo(seleccion: PeriodoSeleccion, ahora: Date = new Date()): PeriodoResuelto {
  let rango: { inicio: Date; fin: Date };
  switch (seleccion.tipo) {
    case "hoy": rango = rangoDia(ahora, ZONA_TIENDA, 0); break;
    case "ayer": rango = rangoDia(ahora, ZONA_TIENDA, -1); break;
    case "semana": rango = rangoSemana(ahora, ZONA_TIENDA); break;
    case "mes": rango = rangoMes(ahora, ZONA_TIENDA); break;
    case "personalizado": rango = rangoPersonalizado(ahora, ZONA_TIENDA, seleccion.desde, seleccion.hasta); break;
  }
  return {
    inicio: rango.inicio.toISOString(),
    fin: rango.fin.toISOString(),
    etiqueta: formatoEtiqueta(ZONA_TIENDA, rango.inicio, rango.fin, seleccion.tipo),
  };
}

// ---------------------------------------------------------------------------
// Reporte principal
// ---------------------------------------------------------------------------

export type ProductoVendido = {
  productoId: string | null;
  nombre: string;
  vendidoPor: "unidad" | "peso" | null; // null si el producto ya no existe/no se pudo resolver
  cantidad: number;
  importe: number; // centavos
};

export type ProductoStockBajo = {
  id: string;
  nombre: string;
  existencia: number;
  stockMinimo: number;
};

export type ReporteVentas = {
  periodo: PeriodoResuelto;
  numTickets: number;
  ventasIngreso: number;     // centavos — TODO lo vendido, incluye la parte a crédito
  creditoOtorgado: number;   // centavos — cuánto de ventasIngreso quedó a crédito (no es efectivo)
  cobradoEfectivo: number;   // centavos — flujo real de caja: pagos en efectivo + abonos en efectivo del periodo
  ticketPromedio: number;    // centavos
  desglosePagos: Partial<Record<FormaPago, number>>;  // pagos reales (de las ventas del periodo), por forma
  desgloseAbonos: Partial<Record<FormaPago, number>>; // abonos de crédito cobrados en el periodo, por forma, NETOS de reversos (puede ser negativo si solo hubo reversos)
  ganancia: {
    monto: number;           // centavos — sum((precio - costo) * cantidad), solo de líneas con costo conocido
    totalLineas: number;     // líneas vendidas en el periodo (para dar contexto a las dos cuentas de abajo)
    lineasAproximadas: number; // usaron el costo ACTUAL del producto (no había costo_unitario congelado)
    lineasSinCosto: number;    // ni costo_unitario ni costo actual — excluidas del monto, "no se sabe"
  };
  masVendidos: ProductoVendido[]; // top, rankeado por importe desc
  inventario: {
    valorTotal: number; // centavos — sum(existencia * costo) de todo el catálogo (activo e inactivo: el stock físico no deja de valer por estar "inactivo" en venta)
    productosSinCosto: number; // cuántos productos con existencia > 0 no tienen costo capturado (el valor los subestima)
    stockBajo: ProductoStockBajo[];
  };
  cuentasPorCobrarTotal: number; // centavos — saldo total de clientes (Crédito)
};

// Lo que regresa reporte_periodo(): todo menos el periodo y las dos cifras
// que se derivan aquí (cobradoEfectivo y ticketPromedio).
type ReporteRpc = Omit<ReporteVentas, "periodo" | "cobradoEfectivo" | "ticketPromedio">;

export async function reportePeriodo(seleccion: PeriodoSeleccion): Promise<ReporteVentas> {
  await requireRol("dueno_admin");
  const periodo = resolverPeriodo(seleccion);
  const supabase = await createClient();

  const { data, error } = await supabase.rpc("reporte_periodo", {
    _inicio: periodo.inicio,
    _fin: periodo.fin,
    _top: TOP_PRODUCTOS,
  });
  if (error) throw errorDeBase(error);

  const r = data as ReporteRpc;
  // jsonb trae los numeric (cantidades a granel, existencias) como número;
  // Number() solo blinda por si algún día llegan como texto.
  const masVendidos = r.masVendidos.map((p) => ({ ...p, cantidad: Number(p.cantidad) }));
  const stockBajo = r.inventario.stockBajo.map((p) => ({
    ...p,
    existencia: Number(p.existencia),
    stockMinimo: Number(p.stockMinimo),
  }));

  return {
    periodo,
    numTickets: r.numTickets,
    ventasIngreso: r.ventasIngreso,
    creditoOtorgado: r.creditoOtorgado,
    cobradoEfectivo: (r.desglosePagos.efectivo ?? 0) + (r.desgloseAbonos.efectivo ?? 0),
    ticketPromedio: r.numTickets > 0 ? Math.round(r.ventasIngreso / r.numTickets) : 0,
    desglosePagos: r.desglosePagos,
    desgloseAbonos: r.desgloseAbonos,
    ganancia: r.ganancia,
    masVendidos,
    inventario: { ...r.inventario, stockBajo },
    cuentasPorCobrarTotal: r.cuentasPorCobrarTotal,
  };
}
