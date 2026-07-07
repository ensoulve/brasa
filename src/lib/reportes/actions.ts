"use server";
// Reportes del negocio para el dueño (Sprint 8). Solo lectura: SELECT bajo RLS
// (el candado de permisos requireRol("dueno_admin") vive en la página, no
// aquí — mismo patrón que /panel, ver AGENTS.md "tabla que guarda dinero" no
// aplica porque no se escribe nada). La única pieza de dinero que este sprint
// SÍ tocó es venta_linea.costo_unitario, congelado por crear_venta() —
// ver supabase/migrations/20260707000002_reportes_ganancia_honesta.sql.
//
// Agregación: se trae el rango de fechas ya acotado (índices
// idx_venta_estado_fecha / idx_venta_linea_producto lo hacen barato) y se
// reduce en el SERVIDOR (esta función corre en el servidor, "use server" —
// nunca se manda la lista de líneas cruda al navegador, solo el resumen ya
// calculado). Mismo patrón que resumenHoy()/resumenTurno(); no se introduce
// una vista/RPC nueva de agregación porque el volumen de un piloto (una
// tienda, un mes de ventas) cabe cómodo en memoria del servidor.

import { createClient } from "@/lib/supabase/server";
import { cuentasPorCobrar } from "@/lib/cliente/actions";
import type { FormaPago } from "@/lib/types";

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
  desgloseAbonos: Partial<Record<FormaPago, number>>; // abonos de crédito cobrados en el periodo, por forma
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

type VentaLineaEmbed = {
  producto_id: string | null;
  nombre: string;
  cantidad: number;
  importe: number;
  precio_unitario: number;
  costo_unitario: number | null;
  producto: { costo: number | null; vendido_por: "unidad" | "peso" } | { costo: number | null; vendido_por: "unidad" | "peso" }[] | null;
};
type PagoEmbed = { forma: FormaPago; monto: number };
type VentaEmbed = { id: string; total: number; venta_linea: VentaLineaEmbed[]; pago: PagoEmbed[] };

function unoOPrimero<T>(v: T | T[] | null): T | null {
  return Array.isArray(v) ? (v[0] ?? null) : v;
}

export async function reportePeriodo(seleccion: PeriodoSeleccion): Promise<ReporteVentas> {
  const periodo = resolverPeriodo(seleccion);
  const supabase = await createClient();

  // Ventas del periodo con sus líneas (+ el producto actual embebido, para el
  // costo de respaldo y la unidad de venta) y sus pagos reales — una sola
  // consulta, tres niveles de embed, todo bajo RLS por tenant. Solo cobradas.
  const qVentas = supabase
    .from("venta")
    .select(
      "id, total, venta_linea ( producto_id, nombre, cantidad, importe, precio_unitario, costo_unitario, producto:producto_id ( costo, vendido_por ) ), pago ( forma, monto )",
    )
    .eq("estado", "cobrada")
    .gte("created_at", periodo.inicio)
    .lt("created_at", periodo.fin);

  // Abonos de crédito cobrados en el periodo — independiente de qué ventas
  // caen en el rango (un abono puede pagar una deuda de un periodo anterior).
  const qAbonos = supabase
    .from("movimiento_cuenta")
    .select("forma, monto")
    .eq("tipo", "abono")
    .gte("created_at", periodo.inicio)
    .lt("created_at", periodo.fin);

  // Catálogo completo (para valor de inventario + stock bajo) — no depende
  // del periodo ni de las otras dos consultas.
  const qProductos = supabase
    .from("producto")
    .select("id, nombre, existencia, costo, stock_minimo, activo");

  const [
    { data: ventasData, error: errVentas },
    { data: abonosData, error: errAbonos },
    { data: productosData, error: errProductos },
    porCobrar,
  ] = await Promise.all([qVentas, qAbonos, qProductos, cuentasPorCobrar()]);

  if (errVentas) throw new Error(errVentas.message);
  if (errAbonos) throw new Error(errAbonos.message);
  if (errProductos) throw new Error(errProductos.message);

  const ventas = (ventasData ?? []) as unknown as VentaEmbed[];

  let ventasIngreso = 0;
  let creditoOtorgado = 0;
  const desglosePagos: Partial<Record<FormaPago, number>> = {};
  let gananciaMonto = 0;
  let totalLineas = 0;
  let lineasAproximadas = 0; // costo_unitario ausente, se usó producto.costo ACTUAL como respaldo
  let lineasSinCosto = 0;    // ni costo_unitario ni producto.costo — no se pudo estimar, se excluye de la ganancia
  const porProducto = new Map<string, ProductoVendido>();

  for (const v of ventas) {
    ventasIngreso += v.total;

    let pagosVenta = 0;
    for (const p of v.pago ?? []) {
      pagosVenta += p.monto;
      desglosePagos[p.forma] = (desglosePagos[p.forma] ?? 0) + p.monto;
    }
    // La parte a crédito de esta venta = lo que NO cubrieron pagos reales.
    // Se apoya en el mismo invariante que valida crear_venta() (pagos +
    // crédito = subtotal) — no hace falta otra consulta a movimiento_cuenta.
    creditoOtorgado += Math.max(0, v.total - pagosVenta);

    for (const l of v.venta_linea ?? []) {
      totalLineas += 1;
      const producto = unoOPrimero(l.producto);
      const costoUsado = l.costo_unitario ?? producto?.costo ?? null;
      if (costoUsado == null) {
        // Ni costo histórico ni costo actual: NO se inventa un $0 de costo (eso
        // inflaría la ganancia en silencio) — la línea se excluye del cálculo y
        // se cuenta aparte, para que el reporte lo diga en vez de mostrar una
        // ganancia que en realidad es "no se sabe".
        lineasSinCosto += 1;
      } else {
        if (l.costo_unitario == null) lineasAproximadas += 1; // usó el costo ACTUAL, no el histórico
        gananciaMonto += Math.round((l.precio_unitario - costoUsado) * l.cantidad);
      }

      const clave = l.producto_id ?? `sin-producto:${l.nombre}`;
      const existente = porProducto.get(clave);
      if (existente) {
        existente.cantidad += l.cantidad;
        existente.importe += l.importe;
      } else {
        porProducto.set(clave, {
          productoId: l.producto_id,
          nombre: l.nombre,
          vendidoPor: producto?.vendido_por ?? null,
          cantidad: l.cantidad,
          importe: l.importe,
        });
      }
    }
  }

  const desgloseAbonos: Partial<Record<FormaPago, number>> = {};
  for (const a of (abonosData ?? []) as { forma: FormaPago; monto: number }[]) {
    desgloseAbonos[a.forma] = (desgloseAbonos[a.forma] ?? 0) + a.monto;
  }

  const cobradoEfectivo = (desglosePagos.efectivo ?? 0) + (desgloseAbonos.efectivo ?? 0);

  const masVendidos = [...porProducto.values()]
    .sort((a, b) => b.importe - a.importe)
    .slice(0, TOP_PRODUCTOS);

  const productos = (productosData ?? []) as {
    id: string; nombre: string; existencia: number; costo: number | null;
    stock_minimo: number | null; activo: boolean;
  }[];

  let valorTotal = 0;
  let productosSinCosto = 0;
  const stockBajo: ProductoStockBajo[] = [];
  for (const p of productos) {
    if (p.costo != null) {
      valorTotal += Math.round(p.existencia * p.costo);
    } else if (p.existencia > 0) {
      productosSinCosto += 1;
    }
    if (p.activo && p.stock_minimo != null && p.existencia <= p.stock_minimo) {
      stockBajo.push({ id: p.id, nombre: p.nombre, existencia: p.existencia, stockMinimo: p.stock_minimo });
    }
  }
  stockBajo.sort((a, b) => a.existencia - b.existencia);

  const numTickets = ventas.length;

  return {
    periodo,
    numTickets,
    ventasIngreso,
    creditoOtorgado,
    cobradoEfectivo,
    ticketPromedio: numTickets > 0 ? Math.round(ventasIngreso / numTickets) : 0,
    desglosePagos,
    desgloseAbonos,
    ganancia: {
      monto: gananciaMonto,
      totalLineas,
      lineasAproximadas,
      lineasSinCosto,
    },
    masVendidos,
    inventario: { valorTotal, productosSinCosto, stockBajo },
    cuentasPorCobrarTotal: porCobrar.totalSaldo,
  };
}
