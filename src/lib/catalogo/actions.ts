"use server";
// Acciones del servidor para el catálogo de productos (Sprint 2 · E1).
// Toda mutación valida que el usuario pertenezca al tenant (RLS lo garantiza
// en la base, pero verificamos sesión aquí también como defensa en profundidad).

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireSesion } from "@/lib/auth/dal";
import type { Producto } from "@/lib/types";

// ---------------------------------------------------------------------------
// Lectura
// ---------------------------------------------------------------------------

export async function listarProductos(opts: {
  query?: string;
  soloActivos?: boolean;
}): Promise<Producto[]> {
  const supabase = await createClient();
  let q = supabase
    .from("producto")
    .select("*")
    .order("nombre", { ascending: true });

  if (opts.soloActivos) q = q.eq("activo", true);
  if (opts.query) {
    const like = `%${opts.query}%`;
    q = q.or(`nombre.ilike.${like},codigo_barras.eq.${opts.query}`);
  }

  const { data, error } = await q;
  if (error) throw new Error(error.message);
  return (data ?? []) as Producto[];
}

export async function buscarPorBarcode(
  barcode: string,
  opts: { soloActivos?: boolean } = {},
): Promise<Producto | null> {
  const supabase = await createClient();
  let q = supabase.from("producto").select("*").eq("codigo_barras", barcode);
  if (opts.soloActivos) q = q.eq("activo", true);
  const { data } = await q.maybeSingle();
  return (data as Producto | null);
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
    .select()
    .single();

  if (error) throw new Error(error.message);
  revalidatePath("/catalogo");
  return data as Producto;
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
    .select()
    .single();

  if (error) throw new Error(error.message);
  revalidatePath("/catalogo");
  return data as Producto;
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
