"use server";
// Acciones del servidor para "Ventas del día" y DEVOLUCIONES (Sprint 10A).
// Solo dueño-admin (el gate de UI vive en /ventas/page.tsx; el RPC lo reafirma).
//
// Lectura (listar/detalle): SELECT bajo RLS — mismo patrón que /reportes,
// /panel: el candado "tabla que guarda dinero -> RPC" no aplica a leer.
// Escritura (devolver/cancelar): SOLO por registrar_devolucion() (SECURITY
// DEFINER) — el cliente manda venta_linea_id + cantidad, jamás un monto; el
// servidor valida rol, "pendiente" (anti-sobre-devolución) y recalcula el
// reembolso del precio congelado. Ver supabase/migrations/20260712000001_devoluciones.sql.

import { createClient } from "@/lib/supabase/server";
import { leerTodas } from "@/lib/supabase/leer-todas";
import { requireSesion } from "@/lib/auth/dal";
import type { Devolucion, EstadoVenta, FormaPago, Pago, Venta } from "@/lib/types";
import { ErrorDeNegocio, errorDeBase } from "@/lib/acciones/errores";
import { comoResultado } from "@/lib/acciones/servidor";
import { rpcIdempotente } from "@/lib/acciones/rpc-idempotente";

// Zona horaria de la tienda del piloto — mismo valor que panel/reportes/turno
// (duplicado a propósito: un módulo "use server" solo exporta funciones async).
const ZONA_TIENDA = "America/Mazatlan";

// Inicio del día calendario ACTUAL en la zona de la tienda (no en UTC ni en la
// del servidor) — mismo criterio que rangoHoy() de panel/actions.ts.
function inicioDeHoy(): Date {
  const ahora = new Date();
  const partes = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", {
      timeZone: ZONA_TIENDA,
      hourCycle: "h23",
      year: "numeric", month: "2-digit", day: "2-digit",
      hour: "2-digit", minute: "2-digit", second: "2-digit",
    }).formatToParts(ahora).map((p) => [p.type, p.value]),
  );
  const comoUTC = Date.UTC(
    Number(partes.year), Number(partes.month) - 1, Number(partes.day),
    Number(partes.hour), Number(partes.minute), Number(partes.second),
  );
  const offset = comoUTC - ahora.getTime();
  const inicioUTC = Date.UTC(Number(partes.year), Number(partes.month) - 1, Number(partes.day), 0, 0, 0);
  return new Date(inicioUTC - offset);
}

// Fila de la lista "Ventas del día".
export type VentaResumen = {
  id: string;
  folio: string;
  created_at: string;
  estado: EstadoVenta;
  total: number;              // centavos
  cliente_id: string | null;
  formas: FormaPago[];        // formas de pago usadas (para la etiqueta)
  tieneDevoluciones: boolean; // hay al menos una devolución (parcial o total)
};

type VentaListaRow = {
  id: string;
  folio: string;
  created_at: string;
  estado: EstadoVenta;
  total: number;
  cliente_id: string | null;
  pago: { forma: FormaPago }[] | null;
  devolucion: { id: string }[] | null;
};

const SELECT_LISTA = "id, folio, created_at, estado, total, cliente_id, pago ( forma ), devolucion ( id )";

function aResumen(v: VentaListaRow): VentaResumen {
  const formas = Array.from(new Set((v.pago ?? []).map((p) => p.forma)));
  return {
    id: v.id,
    folio: v.folio,
    created_at: v.created_at,
    estado: v.estado,
    total: v.total,
    cliente_id: v.cliente_id,
    formas,
    tieneDevoluciones: (v.devolucion ?? []).length > 0,
  };
}

// Ventas del turno abierto (por defecto). Más reciente primero.
export async function listarVentasDelTurno(turnoId: string): Promise<VentaResumen[]> {
  await requireSesion();
  const supabase = await createClient();
  // Por páginas (A5): un turno largo pasa de 1000 ventas. Se lee de la más
  // vieja a la más nueva (orden estable) y se voltea para mostrar.
  const filas = await leerTodas<VentaListaRow>(
    (desde, hasta) =>
      supabase
        .from("venta")
        .select(SELECT_LISTA, { count: "exact" })
        .eq("turno_id", turnoId)
        .order("created_at", { ascending: true })
        .order("id", { ascending: true })
        .range(desde, hasta)
        .overrideTypes<VentaListaRow[], { merge: false }>(),
    (v) => v.id,
  );
  return filas.reverse().map(aResumen);
}

// Todas las ventas de HOY (calendario de la tienda), tengan o no turno.
export async function listarVentasDeHoy(): Promise<VentaResumen[]> {
  await requireSesion();
  const supabase = await createClient();
  const inicio = inicioDeHoy().toISOString();
  const filas = await leerTodas<VentaListaRow>(
    (desde, hasta) =>
      supabase
        .from("venta")
        .select(SELECT_LISTA, { count: "exact" })
        .gte("created_at", inicio)
        .order("created_at", { ascending: true })
        .order("id", { ascending: true })
        .range(desde, hasta)
        .overrideTypes<VentaListaRow[], { merge: false }>(),
    (v) => v.id,
  );
  return filas.reverse().map(aResumen);
}

// ---- Detalle de una venta ---------------------------------------------------

export type LineaDetalle = {
  id: string;               // venta_linea id
  producto_id: string | null;
  nombre: string;
  precio_unitario: number;  // centavos (congelado al vender)
  cantidad: number;         // vendida
  importe: number;          // centavos
  nivel_precio: string;
  vendido_por: "unidad" | "peso"; // del producto — decide si el devolver acepta decimales
  devuelta: number;         // Σ devolucion_linea.cantidad de esta línea
  pendiente: number;        // cantidad − devuelta (lo que aún se puede devolver)
};

export type VentaDetalle = {
  venta: Venta;
  lineas: LineaDetalle[];
  pagos: Pago[];
  esCredito: boolean;       // tiene cargo a crédito -> la devolución es una nota de crédito (10B), no efectivo
  totalDevuelto: number;    // centavos ya reembolsados / abonados a cuenta de esta venta
  numDevoluciones: number;
  // Cliente + su saldo actual (Sprint 10B) — presente si la venta es a crédito.
  // La UI muestra que la devolución a crédito baja este saldo (nota de crédito).
  cliente: { id: string; nombre: string; saldo: number } | null;
  // Cajero que hizo la venta (Sprint 10C) — para reconstruir el ticket al
  // reimprimir la copia. null si el perfil no se conoce (ventas sin cajero real).
  cajero: string | null;
};

type VentaLineaRow = {
  id: string;
  producto_id: string | null;
  nombre: string;
  precio_unitario: number;
  cantidad: number;
  importe: number;
  nivel_precio: string;
  producto: { vendido_por: "unidad" | "peso" } | { vendido_por: "unidad" | "peso" }[] | null;
};

export async function detalleVenta(ventaId: string): Promise<VentaDetalle | null> {
  await requireSesion();
  const supabase = await createClient();

  const { data: venta, error } = await supabase
    .from("venta")
    .select(
      "*, venta_linea ( id, producto_id, nombre, precio_unitario, cantidad, importe, nivel_precio, producto:producto_id ( vendido_por ) ), pago ( * ), cajero:cajero_id ( nombre )",
    )
    .eq("id", ventaId)
    .maybeSingle();
  if (error) throw errorDeBase(error);
  if (!venta) return null;

  const v = venta as unknown as Venta & {
    venta_linea: VentaLineaRow[] | null;
    pago: Pago[] | null;
    cajero: { nombre: string } | { nombre: string }[] | null;
  };
  // El cajero original (para reimprimir): el embed puede venir como objeto o
  // arreglo según lo resuelva PostgREST — se normaliza igual que producto.
  const cajeroRow = Array.isArray(v.cajero) ? v.cajero[0] : v.cajero;
  const cajero = cajeroRow?.nombre ?? null;
  const lineasRaw = v.venta_linea ?? [];
  const lineIds = lineasRaw.map((l) => l.id);

  // Cuánto se ha devuelto por línea + cuántas devoluciones tiene la venta + si
  // es a crédito. Consultas independientes -> en paralelo. Un `.in(..., [])`
  // vacío es válido (no devuelve filas): no hace falta ramificar por lineIds.
  const qDevLineas = supabase
    .from("devolucion_linea")
    .select("venta_linea_id, cantidad")
    .in("venta_linea_id", lineIds);
  const qDevoluciones = supabase.from("devolucion").select("total").eq("venta_id", ventaId);
  const qCargo = supabase
    .from("movimiento_cuenta")
    .select("id", { count: "exact", head: true })
    .eq("venta_id", ventaId)
    .eq("tipo", "cargo");
  // Saldo del cliente (Sprint 10B): solo si la venta es a crédito. Su cliente_id
  // ya se conoce del venta cargado arriba, así que va en el mismo lote paralelo.
  const qCliente = v.cliente_id
    ? supabase.from("saldo_cliente").select("cliente_id, nombre, saldo").eq("cliente_id", v.cliente_id).maybeSingle()
    : Promise.resolve({ data: null, error: null });

  const [
    { data: devLineas, error: errDevL },
    { data: devoluciones, error: errDev },
    { count: cargos, error: errCargo },
    { data: clienteRow, error: errCliente },
  ] = await Promise.all([qDevLineas, qDevoluciones, qCargo, qCliente]);

  if (errDevL) throw errorDeBase(errDevL);
  if (errDev) throw errorDeBase(errDev);
  if (errCargo) throw errorDeBase(errCargo);
  if (errCliente) throw errorDeBase(errCliente);

  const devueltoPorLinea = new Map<string, number>();
  for (const d of (devLineas ?? []) as { venta_linea_id: string; cantidad: number }[]) {
    devueltoPorLinea.set(d.venta_linea_id, (devueltoPorLinea.get(d.venta_linea_id) ?? 0) + d.cantidad);
  }

  const lineas: LineaDetalle[] = lineasRaw.map((l) => {
    const devuelta = devueltoPorLinea.get(l.id) ?? 0;
    const prod = Array.isArray(l.producto) ? l.producto[0] : l.producto;
    return {
      id: l.id,
      producto_id: l.producto_id,
      nombre: l.nombre,
      precio_unitario: l.precio_unitario,
      cantidad: l.cantidad,
      importe: l.importe,
      nivel_precio: l.nivel_precio,
      vendido_por: prod?.vendido_por ?? "unidad",
      devuelta,
      // round a 3 decimales: la resta de numeric puede arrastrar ruido flotante.
      pendiente: Math.max(0, Math.round((l.cantidad - devuelta) * 1000) / 1000),
    };
  });

  const totalDevuelto = ((devoluciones ?? []) as { total: number }[]).reduce((s, d) => s + d.total, 0);

  const cr = clienteRow as { cliente_id: string; nombre: string; saldo: number } | null;
  const cliente = cr ? { id: cr.cliente_id, nombre: cr.nombre, saldo: cr.saldo } : null;

  return {
    venta: { ...v, venta_linea: undefined, pago: undefined, cajero: undefined } as unknown as Venta,
    lineas,
    pagos: v.pago ?? [],
    esCredito: (cargos ?? 0) > 0,
    totalDevuelto,
    numDevoluciones: (devoluciones ?? []).length,
    cliente,
    cajero,
  };
}

// ---- Devolver / cancelar (escritura vía RPC) --------------------------------

export type LineaDevolucionInput = { venta_linea_id: string; cantidad: number };

// Devolución parcial: el cliente elige qué líneas y cuántas unidades. El RPC
// valida rol/pendiente y recalcula el reembolso del precio congelado.
async function registrarDevolucionBase(
  ventaId: string,
  lineas: LineaDevolucionInput[],
  opciones: { motivo?: string; idempotencia?: string } = {},
): Promise<Devolucion> {
  await requireSesion();
  if (lineas.length === 0) throw new ErrorDeNegocio("Selecciona al menos una unidad para devolver.");

  const supabase = await createClient();
  const idempotencia = opciones.idempotencia ?? crypto.randomUUID();
  const { data, error } = await rpcIdempotente(() =>
    supabase.rpc("registrar_devolucion", {
      _venta_id: ventaId,
      _lineas: lineas,
      _motivo: opciones.motivo ?? null,
      _idempotencia: idempotencia,
    }),
  );
  if (error) throw errorDeBase(error);
  return data as Devolucion;
}

// Cancelar venta = devolver TODO lo pendiente de un golpe. El pendiente se
// resuelve en el SERVIDOR (no se confía en cantidades del cliente); el RPC lo
// re-valida bajo FOR UPDATE, así que una carrera solo puede tronar, nunca
// sobre-devolver.
async function cancelarVentaBase(
  ventaId: string,
  opciones: { motivo?: string; idempotencia?: string } = {},
): Promise<Devolucion> {
  await requireSesion();
  const detalle = await detalleVenta(ventaId);
  if (!detalle) throw new ErrorDeNegocio("Venta no encontrada.");

  const lineas = detalle.lineas
    .filter((l) => l.pendiente > 0)
    .map((l) => ({ venta_linea_id: l.id, cantidad: l.pendiente }));
  if (lineas.length === 0) throw new ErrorDeNegocio("Esta venta ya no tiene nada por devolver.");

  return registrarDevolucionBase(ventaId, lineas, opciones);
}

// ---- Acciones que llama la pantalla: regresan Resultado (ver src/lib/acciones/resultado.ts) ----

export async function registrarDevolucion(...args: Parameters<typeof registrarDevolucionBase>) {
  return comoResultado(() => registrarDevolucionBase(...args));
}

export async function cancelarVenta(...args: Parameters<typeof cancelarVentaBase>) {
  return comoResultado(() => cancelarVentaBase(...args));
}
