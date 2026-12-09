"use server";
// Acciones del servidor para el catálogo de productos (Sprint 2 · E1).
// Toda mutación valida que el usuario pertenezca al tenant (RLS lo garantiza
// en la base, pero verificamos sesión aquí también como defensa en profundidad).

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireSesion } from "@/lib/auth/dal";
import { leerTodas } from "@/lib/supabase/leer-todas";
import type { PrecioNivel, Producto } from "@/lib/types";

// Select con los niveles de precio embebidos (Sprint 9A). El precio "normal"
// sigue en producto.precio; los niveles adicionales vienen como sub-arreglo
// `niveles` (aliased desde la tabla precio_nivel). RLS por tenant aplica al
// embed, así que solo llegan los niveles del propio tenant.
const PRODUCTO_SELECT = "*, niveles:precio_nivel(id, nombre, precio, cantidad_minima, orden)";

// Ordena los niveles embebidos por `orden` (y nombre como desempate estable) —
// el ciclo del botón de nivel en /cobro depende de ese orden. Deja niveles=[]
// si el producto no tiene, para que Producto.niveles nunca sea undefined.
function normalizarProducto(row: Record<string, unknown>): Producto {
  const niveles = ((row.niveles as PrecioNivel[] | null) ?? [])
    .slice()
    .sort((a, b) => a.orden - b.orden || a.nombre.localeCompare(b.nombre));
  return { ...row, niveles } as Producto;
}

// ---------------------------------------------------------------------------
// Lectura
// ---------------------------------------------------------------------------

// Catálogo COMPLETO, por páginas (auditoría 9-dic-2026, A5): /cobro busca y
// escanea sobre esta lista (también sin internet), así que un producto que no
// llegara aquí "no existe" en el mostrador. Se pagina por created_at + id (no
// cambian) y se ordena por nombre ya en memoria. Ya no acepta texto de
// búsqueda: nadie lo usaba y armaba el filtro de PostgREST con el texto del
// usuario (hallazgo B4).
export async function listarProductos(opts: { soloActivos?: boolean } = {}): Promise<Producto[]> {
  const supabase = await createClient();
  const filas = await leerTodas(
    (desde, hasta) => {
      let q = supabase
        .from("producto")
        .select(PRODUCTO_SELECT, { count: "exact" })
        .order("created_at", { ascending: true })
        .order("id", { ascending: true })
        .range(desde, hasta);
      if (opts.soloActivos) q = q.eq("activo", true);
      return q;
    },
    (row) => (row as { id: string }).id,
  );
  return filas
    .map((row) => normalizarProducto(row as Record<string, unknown>))
    .sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
}

export async function buscarPorBarcode(
  barcode: string,
  opts: { soloActivos?: boolean } = {},
): Promise<Producto | null> {
  const supabase = await createClient();
  let q = supabase.from("producto").select(PRODUCTO_SELECT).eq("codigo_barras", barcode);
  if (opts.soloActivos) q = q.eq("activo", true);
  const { data } = await q.maybeSingle();
  return data ? normalizarProducto(data as Record<string, unknown>) : null;
}

// ---------------------------------------------------------------------------
// Creación
// ---------------------------------------------------------------------------

export type NuevoProductoInput = {
  codigo_barras?: string;
  nombre: string;
  marca?: string;
  presentacion?: string;
  categoria?: string;
  unidad_venta?: string;
  vendido_por?: "unidad" | "peso"; // Sprint 6
  precio?: number | null;   // centavos
  costo?: number | null;
  stock_minimo?: number | null; // Sprint 5 — umbral de alerta, no es inventario de verdad
};

export async function crearProducto(input: NuevoProductoInput): Promise<Producto> {
  const sesion = await requireSesion();

  // Verificar duplicado.
  if (input.codigo_barras) {
    const existe = await buscarPorBarcode(input.codigo_barras);
    if (existe) throw new Error(`El código ${input.codigo_barras} ya existe en el catálogo.`);
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("producto")
    .insert({
      tenant_id:     sesion.tenant.id,
      codigo_barras: input.codigo_barras ?? null,
      nombre:        input.nombre.trim(),
      marca:         input.marca?.trim() ?? null,
      presentacion:  input.presentacion?.trim() ?? null,
      categoria:     input.categoria?.trim() ?? null,
      unidad_venta:  input.unidad_venta ?? "pieza",
      vendido_por:   input.vendido_por ?? "unidad",
      precio:        input.precio ?? null,
      costo:         input.costo ?? null,
      stock_minimo:  input.stock_minimo ?? null,
      activo:        true,
    })
    .select(PRODUCTO_SELECT)
    .single();

  if (error) throw new Error(error.message);
  revalidatePath("/catalogo");
  return normalizarProducto(data as Record<string, unknown>); // niveles = [] recién creado
}

// ---------------------------------------------------------------------------
// Edición
// ---------------------------------------------------------------------------

// "existencia" nunca se agrega aquí a propósito — inalcanzable tanto por el
// candado de la base (revoke update en la migración de Sprint 5) como por
// omisión en el código, a propósito (dos capas). Solo crear_venta()/
// ajustar_inventario() (SECURITY DEFINER) la tocan.
export type ActualizarProductoInput = Partial<
  Pick<Producto, "nombre" | "marca" | "presentacion" | "categoria" | "unidad_venta" | "vendido_por" | "precio" | "costo" | "activo" | "stock_minimo">
>;

export async function actualizarProducto(
  id: string,
  input: ActualizarProductoInput,
): Promise<Producto> {
  await requireSesion();
  const supabase = await createClient();

  const patch: Record<string, unknown> = {};
  if (input.nombre !== undefined)       patch.nombre       = input.nombre.trim();
  if (input.marca !== undefined)        patch.marca        = input.marca?.trim() ?? null;
  if (input.presentacion !== undefined) patch.presentacion = input.presentacion?.trim() ?? null;
  if (input.categoria !== undefined)    patch.categoria    = input.categoria?.trim() ?? null;
  if (input.unidad_venta !== undefined) patch.unidad_venta = input.unidad_venta;
  if (input.vendido_por !== undefined)  patch.vendido_por  = input.vendido_por;
  if (input.precio !== undefined)       patch.precio       = input.precio;
  if (input.costo !== undefined)        patch.costo        = input.costo;
  if (input.activo !== undefined)       patch.activo       = input.activo;
  if (input.stock_minimo !== undefined) patch.stock_minimo = input.stock_minimo;

  const { data, error } = await supabase
    .from("producto")
    .update(patch)
    .eq("id", id)
    .select(PRODUCTO_SELECT)
    .single();

  if (error) throw new Error(error.message);
  revalidatePath("/catalogo");
  return normalizarProducto(data as Record<string, unknown>);
}

// ---------------------------------------------------------------------------
// Ajuste de precio en lote
// ---------------------------------------------------------------------------

export async function actualizarPrecioLote(
  ids: string[],
  precio: number, // centavos
): Promise<void> {
  if (ids.length === 0) return;
  await requireSesion();
  const supabase = await createClient();

  const { error } = await supabase
    .from("producto")
    .update({ precio })
    .in("id", ids);

  if (error) throw new Error(error.message);
  revalidatePath("/catalogo");
}

// ---------------------------------------------------------------------------
// Borrado lógico (toggle activo)
// ---------------------------------------------------------------------------

export async function toggleActivo(id: string, activo: boolean): Promise<void> {
  await requireSesion();
  const supabase = await createClient();
  const { error } = await supabase
    .from("producto")
    .update({ activo })
    .eq("id", id);
  if (error) throw new Error(error.message);
  revalidatePath("/catalogo");
}

// ---------------------------------------------------------------------------
// Niveles de precio (Sprint 9A) — CRUD de catálogo, aislado por tenant (RLS).
// ---------------------------------------------------------------------------
// precio_nivel NO va bajo SECURITY DEFINER (es catálogo, no libro financiero —
// venta_linea congela el precio cobrado, ver la migración 20260709000001). El
// aislamiento lo da la policy `precio_nivel_rw` (tenant_id = current_tenant_id()).
// Rol: hoy consistente con editar `precio` (cajero y dueño-admin) — la
// restricción por campo se difiere (AGENTS.md). CANDIDATO a "solo dueño-admin"
// en el pase de roles del piloto: definir precios de mayoreo es una decisión
// del dueño, no del cajero.
//
// Sprint 9B: un nivel es { nombre, precio, cantidad_minima }. `cantidad_minima`
// (null o > 0) es el umbral de auto-selección por cantidad: para productos por
// unidad son piezas, por peso son kg (la MISMA unidad que la cantidad del
// carrito, para que crear_venta compare cantidad >= cantidad_minima). null =
// "solo manual" (nunca se autoselecciona). No es regla de seguridad: el servidor
// no valida el umbral, solo cobra el nivel que se le indica (ver la migración).

export type NivelInput = { nombre: string; precio: number; cantidad_minima?: number | null }; // precio centavos > 0; cantidad_minima null o > 0

function validarNivel(input: NivelInput): { nombre: string; precio: number; cantidad_minima: number | null } {
  const nombre = input.nombre.trim();
  if (!nombre) throw new Error("El nivel necesita un nombre.");
  if (!Number.isInteger(input.precio) || input.precio <= 0) {
    throw new Error("El precio del nivel debe ser mayor a cero.");
  }
  const cantidad_minima = input.cantidad_minima ?? null;
  if (cantidad_minima != null && !(cantidad_minima > 0)) {
    throw new Error("La cantidad mínima debe ser mayor a cero (o dejarse vacía).");
  }
  return { nombre, precio: input.precio, cantidad_minima };
}

// Lista los niveles de UN producto ordenados por `orden`. Se usa para devolver
// el conjunto fresco tras cada mutación, para que el cliente reemplace
// producto.niveles sin recargar toda la tabla.
async function listarNivelesDe(
  supabase: Awaited<ReturnType<typeof createClient>>,
  productoId: string,
): Promise<PrecioNivel[]> {
  const { data, error } = await supabase
    .from("precio_nivel")
    .select("id, nombre, precio, cantidad_minima, orden")
    .eq("producto_id", productoId)
    .order("orden", { ascending: true });
  if (error) throw new Error(error.message);
  return (data ?? []) as PrecioNivel[];
}

export async function crearNivel(productoId: string, input: NivelInput): Promise<PrecioNivel[]> {
  const sesion = await requireSesion();
  const { nombre, precio, cantidad_minima } = validarNivel(input);
  const supabase = await createClient();

  // `orden` correlativo (se agrega al final) — el ciclo del botón en /cobro
  // recorre los niveles en este orden (menudeo→mayoreo, como el dueño los cree).
  const existentes = await listarNivelesDe(supabase, productoId);
  const siguienteOrden = existentes.reduce((max, n) => Math.max(max, n.orden), -1) + 1;

  const { error } = await supabase.from("precio_nivel").insert({
    tenant_id:   sesion.tenant.id, // la policy with_check exige que sea el propio tenant
    producto_id: productoId,
    nombre,
    precio,
    cantidad_minima,
    orden:       siguienteOrden,
  });
  if (error) throw new Error(error.message);
  revalidatePath("/catalogo");
  return listarNivelesDe(supabase, productoId);
}

export async function actualizarNivel(
  nivelId: string,
  productoId: string,
  input: NivelInput,
): Promise<PrecioNivel[]> {
  await requireSesion();
  const { nombre, precio, cantidad_minima } = validarNivel(input);
  const supabase = await createClient();
  // La policy (USING tenant_id = current) impide tocar niveles de otro tenant.
  const { error } = await supabase
    .from("precio_nivel")
    .update({ nombre, precio, cantidad_minima })
    .eq("id", nivelId);
  if (error) throw new Error(error.message);
  revalidatePath("/catalogo");
  return listarNivelesDe(supabase, productoId);
}

export async function eliminarNivel(nivelId: string, productoId: string): Promise<PrecioNivel[]> {
  await requireSesion();
  const supabase = await createClient();
  // A diferencia de `producto` (borrado lógico), aquí SÍ se borra la fila: el
  // dueño quita un nivel que ya no usa. venta_linea guarda el snapshot del
  // nombre, así que el historial no se ve afectado.
  const { error } = await supabase.from("precio_nivel").delete().eq("id", nivelId);
  if (error) throw new Error(error.message);
  revalidatePath("/catalogo");
  return listarNivelesDe(supabase, productoId);
}
