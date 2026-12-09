"use server";
// Acciones del servidor para el catálogo de productos (Sprint 2 · E1).
// Toda mutación valida que el usuario pertenezca al tenant (RLS lo garantiza
// en la base, pero verificamos sesión aquí también como defensa en profundidad).

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireRol, requireSesion, tieneRol } from "@/lib/auth/dal";
import { leerTodas } from "@/lib/supabase/leer-todas";
import type { PrecioNivel, Producto } from "@/lib/types";
import { ErrorDeNegocio, errorDeBase } from "@/lib/acciones/errores";
import { comoResultado } from "@/lib/acciones/servidor";

// Select con los niveles de precio embebidos (Sprint 9A). El precio "normal"
// sigue en producto.precio; los niveles adicionales vienen como sub-arreglo
// `niveles` (aliased desde la tabla precio_nivel). RLS por tenant aplica al
// embed, así que solo llegan los niveles del propio tenant.
//
// Columnas explícitas, SIN `costo` (auditoría 9-dic-2026, M1): la cajera no
// puede leer costos — `authenticated` ya no tiene SELECT sobre esa columna,
// así que un `*` truena. El dueño los recibe aparte con costos_productos().
const PRODUCTO_COLUMNAS =
  "id, tenant_id, codigo_barras, nombre, marca, presentacion, categoria, unidad_venta, precio, activo, created_at, updated_at, existencia, stock_minimo, vendido_por";
const PRODUCTO_SELECT = `${PRODUCTO_COLUMNAS}, niveles:precio_nivel(id, nombre, precio, cantidad_minima, orden)`;

// Costos del dueño: { producto_id: costo }. Solo dueño (la RPC lo exige).
async function leerCostos(
  supabase: Awaited<ReturnType<typeof createClient>>,
  ids?: string[],
): Promise<Record<string, number>> {
  const { data, error } = await supabase.rpc("costos_productos", ids ? { _ids: ids } : {});
  if (error) throw errorDeBase(error);
  return (data ?? {}) as Record<string, number>;
}

// Precio y costo en centavos: enteros; precio > 0 y costo >= 0 (la base lo
// exige también con CHECK — hallazgo A6). null = "sin capturar".
function validarDinero(precio: number | null | undefined, costo: number | null | undefined) {
  if (precio != null && (!Number.isInteger(precio) || precio <= 0)) {
    throw new ErrorDeNegocio("El precio debe ser mayor a $0.");
  }
  if (costo != null && (!Number.isInteger(costo) || costo < 0)) {
    throw new ErrorDeNegocio("El costo no puede ser negativo.");
  }
}

// Ordena los niveles embebidos por `orden` (y nombre como desempate estable) —
// el ciclo del botón de nivel en /cobro depende de ese orden. Deja niveles=[]
// si el producto no tiene, para que Producto.niveles nunca sea undefined.
function normalizarProducto(row: Record<string, unknown>): Producto {
  const niveles = ((row.niveles as PrecioNivel[] | null) ?? [])
    .slice()
    .sort((a, b) => a.orden - b.orden || a.nombre.localeCompare(b.nombre));
  return { ...row, costo: (row.costo as number | null | undefined) ?? null, niveles } as Producto;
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
//
// conCostos: si quien pide es el dueño, agrega el costo de cada producto (a
// la cajera le llegan en null). La sesión sale de la caché del request, en
// paralelo con la lectura del catálogo.
export async function listarProductos(
  opts: { soloActivos?: boolean; conCostos?: boolean } = {},
): Promise<Producto[]> {
  const supabase = await createClient();
  const costosPromesa: Promise<Record<string, number> | null> = opts.conCostos
    ? requireSesion().then((s) => (tieneRol(s, "dueno_admin") ? leerCostos(supabase) : null))
    : Promise.resolve(null);
  const [filas, costos] = await Promise.all([leerTodas(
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
  ), costosPromesa]);
  return filas
    .map((row) => normalizarProducto(row as Record<string, unknown>))
    .map((p) => (costos ? { ...p, costo: costos[p.id] ?? null } : p))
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

// La cajera puede dar de alta un producto con su precio (queda en la
// bitácora cambio_precio); el costo solo lo captura el dueño (A6/M1).
async function crearProductoBase(input: NuevoProductoInput): Promise<Producto> {
  const sesion = await requireSesion();
  validarDinero(input.precio, input.costo);
  const esDueno = tieneRol(sesion, "dueno_admin");
  if (input.costo != null && !esDueno) {
    throw new ErrorDeNegocio("Solo el dueño puede capturar el costo.");
  }

  // Verificar duplicado.
  if (input.codigo_barras) {
    const existe = await buscarPorBarcode(input.codigo_barras);
    if (existe) throw new ErrorDeNegocio(`El código ${input.codigo_barras} ya existe en el catálogo.`);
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

  if (error) throw errorDeBase(error);
  revalidatePath("/catalogo");
  // niveles = [] recién creado; el costo es el que se acaba de capturar.
  return { ...normalizarProducto(data as Record<string, unknown>), costo: input.costo ?? null };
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

async function actualizarProductoBase(
  id: string,
  input: ActualizarProductoInput,
): Promise<Producto> {
  const sesion = await requireSesion();
  validarDinero(input.precio, input.costo);
  const esDueno = tieneRol(sesion, "dueno_admin");
  // Precio y costo de un producto existente: solo el dueño (A6). La base
  // también lo exige (trigger trg_vigilar_precio_producto).
  if ((input.precio !== undefined || input.costo !== undefined) && !esDueno) {
    throw new ErrorDeNegocio("Solo el dueño puede cambiar precios y costos.");
  }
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

  if (error) throw errorDeBase(error);
  revalidatePath("/catalogo");
  const producto = normalizarProducto(data as Record<string, unknown>);
  if (!esDueno) return producto; // la cajera no ve costos
  const costos = await leerCostos(supabase, [id]);
  return { ...producto, costo: costos[id] ?? null };
}

// ---------------------------------------------------------------------------
// Ajuste de precio en lote
// ---------------------------------------------------------------------------

async function actualizarPrecioLoteBase(
  ids: string[],
  precio: number, // centavos
): Promise<void> {
  if (ids.length === 0) return;
  await requireRol("dueno_admin");
  validarDinero(precio, null);
  const supabase = await createClient();

  const { error } = await supabase
    .from("producto")
    .update({ precio })
    .in("id", ids);

  if (error) throw errorDeBase(error);
  revalidatePath("/catalogo");
}

// ---------------------------------------------------------------------------
// Borrado lógico (toggle activo)
// ---------------------------------------------------------------------------

// Solo el dueño (Sprint 21 · D): la base lo exige también (trigger
// vigilar_precio_producto, migración 20261209000007).
async function toggleActivoBase(id: string, activo: boolean): Promise<void> {
  await cambiarActivoLoteBase([id], activo);
}

// En lote ("Desactivar seleccionados"). Por tandas: cada id viaja en la URL
// del filtro `in.(…)` de PostgREST, y cientos de UUID juntos la harían
// demasiado larga. Cuenta lo que de verdad cambió: un id que RLS esconde (de
// otra tienda o ya borrado) no truena solo, se quedaría sin cambiar callado.
const TANDA_ACTIVO = 100;
async function cambiarActivoLoteBase(ids: string[], activo: boolean): Promise<number> {
  await requireRol("dueno_admin");
  const unicos = [...new Set(ids)];
  if (unicos.length === 0) throw new ErrorDeNegocio("No hay productos seleccionados.");
  const supabase = await createClient();
  let cambiados = 0;
  for (let i = 0; i < unicos.length; i += TANDA_ACTIVO) {
    const tanda = unicos.slice(i, i + TANDA_ACTIVO);
    const { data, error } = await supabase
      .from("producto")
      .update({ activo })
      .in("id", tanda)
      .select("id");
    if (error) throw errorDeBase(error);
    cambiados += data?.length ?? 0;
  }
  revalidatePath("/catalogo");
  if (cambiados !== unicos.length) {
    throw new ErrorDeNegocio(
      `Se ${activo ? "activaron" : "desactivaron"} ${cambiados} de ${unicos.length} productos; los demás ya no existen. Recarga la página.`,
    );
  }
  return cambiados;
}

// ---------------------------------------------------------------------------
// Niveles de precio (Sprint 9A) — CRUD de catálogo, aislado por tenant (RLS).
// ---------------------------------------------------------------------------
// precio_nivel NO va bajo SECURITY DEFINER (es catálogo, no libro financiero —
// venta_linea congela el precio cobrado, ver la migración 20260709000001). El
// aislamiento lo da la policy `precio_nivel_rw` (tenant_id = current_tenant_id()).
// Rol: solo dueño-admin (auditoría 9-dic-2026, A6) — como el precio del
// producto. La base lo exige con la policy precio_nivel_write y deja cada
// cambio en la bitácora cambio_precio.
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
  if (!nombre) throw new ErrorDeNegocio("El nivel necesita un nombre.");
  if (!Number.isInteger(input.precio) || input.precio <= 0) {
    throw new ErrorDeNegocio("El precio del nivel debe ser mayor a cero.");
  }
  const cantidad_minima = input.cantidad_minima ?? null;
  if (cantidad_minima != null && !(cantidad_minima > 0)) {
    throw new ErrorDeNegocio("La cantidad mínima debe ser mayor a cero (o dejarse vacía).");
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
  if (error) throw errorDeBase(error);
  return (data ?? []) as PrecioNivel[];
}

async function crearNivelBase(productoId: string, input: NivelInput): Promise<PrecioNivel[]> {
  const sesion = await requireRol("dueno_admin");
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
  if (error) throw errorDeBase(error);
  revalidatePath("/catalogo");
  return listarNivelesDe(supabase, productoId);
}

async function actualizarNivelBase(
  nivelId: string,
  productoId: string,
  input: NivelInput,
): Promise<PrecioNivel[]> {
  await requireRol("dueno_admin");
  const { nombre, precio, cantidad_minima } = validarNivel(input);
  const supabase = await createClient();
  // La policy (USING tenant_id = current) impide tocar niveles de otro tenant.
  const { error } = await supabase
    .from("precio_nivel")
    .update({ nombre, precio, cantidad_minima })
    .eq("id", nivelId);
  if (error) throw errorDeBase(error);
  revalidatePath("/catalogo");
  return listarNivelesDe(supabase, productoId);
}

async function eliminarNivelBase(nivelId: string, productoId: string): Promise<PrecioNivel[]> {
  await requireRol("dueno_admin");
  const supabase = await createClient();
  // A diferencia de `producto` (borrado lógico), aquí SÍ se borra la fila: el
  // dueño quita un nivel que ya no usa. venta_linea guarda el snapshot del
  // nombre, así que el historial no se ve afectado.
  const { error } = await supabase.from("precio_nivel").delete().eq("id", nivelId);
  if (error) throw errorDeBase(error);
  revalidatePath("/catalogo");
  return listarNivelesDe(supabase, productoId);
}

// ---- Acciones que llama la pantalla: regresan Resultado (ver src/lib/acciones/resultado.ts) ----

export async function crearProducto(...args: Parameters<typeof crearProductoBase>) {
  return comoResultado(() => crearProductoBase(...args));
}

export async function actualizarProducto(...args: Parameters<typeof actualizarProductoBase>) {
  return comoResultado(() => actualizarProductoBase(...args));
}

export async function actualizarPrecioLote(...args: Parameters<typeof actualizarPrecioLoteBase>) {
  return comoResultado(() => actualizarPrecioLoteBase(...args));
}

export async function toggleActivo(...args: Parameters<typeof toggleActivoBase>) {
  return comoResultado(() => toggleActivoBase(...args));
}

export async function cambiarActivoLote(...args: Parameters<typeof cambiarActivoLoteBase>) {
  return comoResultado(() => cambiarActivoLoteBase(...args));
}

export async function crearNivel(...args: Parameters<typeof crearNivelBase>) {
  return comoResultado(() => crearNivelBase(...args));
}

export async function actualizarNivel(...args: Parameters<typeof actualizarNivelBase>) {
  return comoResultado(() => actualizarNivelBase(...args));
}

export async function eliminarNivel(...args: Parameters<typeof eliminarNivelBase>) {
  return comoResultado(() => eliminarNivelBase(...args));
}
