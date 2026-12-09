"use server";
// Acciones del servidor para Proveedores y Compras (Sprint 9): espejo de
// Crédito (src/lib/cliente/actions.ts) del otro lado del mostrador. El
// catálogo de proveedores es metadata editable (CRUD directo bajo RLS por
// tenant, alta/edición solo dueño-admin — ver la migración). La COMPRA es
// dinero-verdad/inventario: solo se escribe vía RPC (registrar_compra()/
// marcar_compra_pagada(), SECURITY DEFINER — ver
// 20260707000003_proveedores_compras.sql). El "saldo" (cuánto se debe) se
// DERIVA de compra.estado, se lee de la vista saldo_proveedor.

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { leerTodas } from "@/lib/supabase/leer-todas";
import { requireSesion, requireRol } from "@/lib/auth/dal";
import type { Compra, Proveedor, SaldoProveedor } from "@/lib/types";
import { ErrorDeNegocio, errorDeBase } from "@/lib/acciones/errores";
import { comoResultado } from "@/lib/acciones/servidor";
import { rpcIdempotente } from "@/lib/acciones/rpc-idempotente";

// ---------------------------------------------------------------------------
// Lectura
// ---------------------------------------------------------------------------

// Proveedor + su saldo pendiente (de la vista) en una sola pasada. Para la
// lista de /proveedores y el picker de "Recibir mercancía".
export async function listarProveedoresConSaldo(opts: {
  soloActivos?: boolean;
} = {}): Promise<SaldoProveedor[]> {
  const supabase = await createClient();
  // Todos, por páginas (A5).
  const filas = await leerTodas<SaldoProveedor>(
    (desde, hasta) => {
      let q = supabase
        .from("saldo_proveedor")
        .select("*", { count: "exact" })
        .order("proveedor_id", { ascending: true })
        .range(desde, hasta);
      if (opts.soloActivos) q = q.eq("activo", true);
      return q;
    },
    (p) => p.proveedor_id,
  );
  return filas.sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
}

export type ProveedorDetalle = {
  proveedor: Proveedor;
  compras: Compra[]; // más reciente primero
  saldo: number;      // centavos, total en compras 'pendiente'
};

export async function obtenerProveedorDetalle(proveedorId: string): Promise<ProveedorDetalle> {
  await requireRol("dueno_admin"); // compras = costos (M1)
  const supabase = await createClient();

  const [
    { data: proveedor, error: errProveedor },
    compras,
  ] = await Promise.all([
    supabase.from("proveedor").select("*").eq("id", proveedorId).maybeSingle(),
    // El saldo se suma de TODAS las compras: por páginas (A5), de la más
    // vieja a la más nueva, y se voltea para mostrar la más reciente primero.
    leerTodas<Compra>(
      (desde, hasta) =>
        supabase
          .from("compra")
          .select("*", { count: "exact" })
          .eq("proveedor_id", proveedorId)
          .order("created_at", { ascending: true })
          .order("id", { ascending: true })
          .range(desde, hasta),
      (c) => c.id,
    ),
  ]);

  if (errProveedor) throw errorDeBase(errProveedor);
  if (!proveedor) throw new ErrorDeNegocio("Proveedor no encontrado.");

  const filas = compras.reverse();
  const saldo = filas.reduce((acc, c) => acc + (c.estado === "pendiente" ? c.total : 0), 0);

  return { proveedor: proveedor as Proveedor, compras: filas, saldo };
}

export type CuentasPorPagar = {
  totalSaldo: number; // centavos
  proveedores: SaldoProveedor[]; // solo con saldo > 0, mayor primero
};

// Reporte para el panel del dueño — espejo exacto de cuentasPorCobrar().
export async function cuentasPorPagar(): Promise<CuentasPorPagar> {
  await requireRol("dueno_admin"); // compras = costos (M1)
  const supabase = await createClient();
  const proveedores = await leerTodas<SaldoProveedor>(
    (desde, hasta) =>
      supabase
        .from("saldo_proveedor")
        .select("*", { count: "exact" })
        .gt("saldo", 0)
        .order("proveedor_id", { ascending: true })
        .range(desde, hasta),
    (p) => p.proveedor_id,
  );
  proveedores.sort((a, b) => b.saldo - a.saldo);
  const totalSaldo = proveedores.reduce((acc, p) => acc + p.saldo, 0);
  return { totalSaldo, proveedores };
}

// ---------------------------------------------------------------------------
// Escritura de proveedores (metadata) — CRUD directo, RLS + requireRol
// dueño-admin (defensa en profundidad: la política ya lo exige en la base).
// ---------------------------------------------------------------------------

export type NuevoProveedorInput = {
  nombre: string;
  contacto?: string | null;
  telefono?: string | null;
};

async function crearProveedorBase(input: NuevoProveedorInput): Promise<Proveedor> {
  const sesion = await requireRol("dueno_admin");
  if (!input.nombre.trim()) throw new ErrorDeNegocio("El nombre del proveedor es obligatorio.");

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("proveedor")
    .insert({
      tenant_id: sesion.tenant.id,
      nombre:    input.nombre.trim(),
      contacto:  input.contacto?.trim() || null,
      telefono:  input.telefono?.trim() || null,
      activo:    true,
    })
    .select()
    .single();

  if (error) throw errorDeBase(error);
  revalidatePath("/proveedores");
  return data as Proveedor;
}

export type ActualizarProveedorInput = Partial<
  Pick<Proveedor, "nombre" | "contacto" | "telefono" | "activo">
>;

async function actualizarProveedorBase(
  id: string,
  input: ActualizarProveedorInput,
): Promise<Proveedor> {
  await requireRol("dueno_admin");
  const supabase = await createClient();

  const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (input.nombre !== undefined)   patch.nombre   = input.nombre.trim();
  if (input.contacto !== undefined) patch.contacto = input.contacto?.trim() || null;
  if (input.telefono !== undefined) patch.telefono = input.telefono?.trim() || null;
  if (input.activo !== undefined)   patch.activo   = input.activo;

  const { data, error } = await supabase
    .from("proveedor")
    .update(patch)
    .eq("id", id)
    .select()
    .single();

  if (error) throw errorDeBase(error);
  revalidatePath("/proveedores");
  revalidatePath(`/proveedores/${id}`);
  return data as Proveedor;
}

// ---------------------------------------------------------------------------
// Recibir mercancía — dinero/inventario-verdad: pasa por RPC SECURITY DEFINER
// (candado). SIN gate de rol (ver decisión 1 en la cabecera de la migración:
// es una tarea operativa, como cobrar o abonar). El estado de pago (marcar
// pagada/pendiente) SÍ es dueño-admin — ver más abajo.
// ---------------------------------------------------------------------------

export type LineaCompraInput = {
  productoId: string;
  cantidad: number;
  costo: number; // centavos
};

export type RegistrarCompraOpciones = {
  idempotencia?: string;
  creadoEn?: string;
};

async function registrarCompraBase(
  proveedorId: string,
  lineas: LineaCompraInput[],
  opciones: RegistrarCompraOpciones = {},
): Promise<Compra> {
  await requireSesion();
  if (lineas.length === 0) throw new ErrorDeNegocio("Agrega al menos un producto.");

  const supabase = await createClient();
  const idempotencia = opciones.idempotencia ?? crypto.randomUUID();
  const { data, error } = await rpcIdempotente(() =>
    supabase.rpc("registrar_compra", {
      _proveedor_id: proveedorId,
      _lineas: lineas.map((l) => ({
        producto_id: l.productoId,
        cantidad: l.cantidad,
        costo: l.costo,
      })),
      _idempotencia: idempotencia,
      _creado_en: opciones.creadoEn ?? null,
    }),
  );

  if (error) throw errorDeBase(error);
  revalidatePath("/proveedores");
  revalidatePath(`/proveedores/${proveedorId}`);
  revalidatePath("/catalogo");
  return data as Compra;
}

// Marcar pagada / revertir a pendiente — SOLO dueño-admin (aserción financiera
// "este dinero ya salió", no operación de mostrador). requireRol es defensa en
// profundidad: la RPC (SECURITY DEFINER) ya exige has_rol('dueno_admin') en la
// base, así que un cajero es rechazado aunque llame la Server Action directo.
async function marcarCompraPagadaBase(compraId: string, proveedorId: string): Promise<Compra> {
  await requireRol("dueno_admin");
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("marcar_compra_pagada", {
    _compra_id: compraId,
  });

  if (error) throw errorDeBase(error);
  revalidatePath("/proveedores");
  revalidatePath(`/proveedores/${proveedorId}`);
  return data as Compra;
}

// Deshace un "marcar pagada" equivocado (pagada -> pendiente). También dueño-admin.
async function marcarCompraPendienteBase(compraId: string, proveedorId: string): Promise<Compra> {
  await requireRol("dueno_admin");
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("marcar_compra_pendiente", {
    _compra_id: compraId,
  });

  if (error) throw errorDeBase(error);
  revalidatePath("/proveedores");
  revalidatePath(`/proveedores/${proveedorId}`);
  return data as Compra;
}

// ---- Acciones que llama la pantalla: regresan Resultado (ver src/lib/acciones/resultado.ts) ----

export async function crearProveedor(...args: Parameters<typeof crearProveedorBase>) {
  return comoResultado(() => crearProveedorBase(...args));
}

export async function actualizarProveedor(...args: Parameters<typeof actualizarProveedorBase>) {
  return comoResultado(() => actualizarProveedorBase(...args));
}

export async function registrarCompra(...args: Parameters<typeof registrarCompraBase>) {
  return comoResultado(() => registrarCompraBase(...args));
}

export async function marcarCompraPagada(...args: Parameters<typeof marcarCompraPagadaBase>) {
  return comoResultado(() => marcarCompraPagadaBase(...args));
}

export async function marcarCompraPendiente(...args: Parameters<typeof marcarCompraPendienteBase>) {
  return comoResultado(() => marcarCompraPendienteBase(...args));
}
