"use server";
// Acciones del servidor para Crédito (Sprint 7): clientes, estado de cuenta,
// abonos y cuentas por cobrar. El catálogo de clientes es metadata editable
// (CRUD directo bajo RLS por tenant, como producto). El LIBRO de cuenta
// (movimiento_cuenta) es dinero-verdad: solo se escribe vía RPC
// (crear_venta/registrar_abono, SECURITY DEFINER — ver la migración
// 20260707000001_credito.sql). El saldo se DERIVA (cargos − abonos), nunca
// se guarda: se lee de la vista saldo_cliente.

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireSesion } from "@/lib/auth/dal";
import type { Cliente, FormaPago, MovimientoCuenta, SaldoCliente } from "@/lib/types";

// ---------------------------------------------------------------------------
// Lectura
// ---------------------------------------------------------------------------

export async function listarClientes(opts: {
  query?: string;
  soloActivos?: boolean;
} = {}): Promise<Cliente[]> {
  const supabase = await createClient();
  let q = supabase.from("cliente").select("*").order("nombre", { ascending: true });

  if (opts.soloActivos) q = q.eq("activo", true);
  if (opts.query) {
    const like = `%${opts.query}%`;
    q = q.or(`nombre.ilike.${like},telefono.ilike.${like}`);
  }

  const { data, error } = await q;
  if (error) throw new Error(error.message);
  return (data ?? []) as Cliente[];
}

// Cliente + su saldo (de la vista) en una sola pasada. Útil para el picker de
// crédito en /cobro y la lista de /clientes.
export async function listarClientesConSaldo(opts: {
  soloActivos?: boolean;
} = {}): Promise<SaldoCliente[]> {
  const supabase = await createClient();
  let q = supabase.from("saldo_cliente").select("*").order("nombre", { ascending: true });
  if (opts.soloActivos) q = q.eq("activo", true);
  const { data, error } = await q;
  if (error) throw new Error(error.message);
  return (data ?? []) as SaldoCliente[];
}

export type EstadoDeCuenta = {
  cliente: Cliente;
  movimientos: MovimientoCuenta[];
  saldo: number; // centavos
};

export async function estadoDeCuenta(clienteId: string): Promise<EstadoDeCuenta> {
  const supabase = await createClient();

  // cliente + movimientos son consultas independientes (RLS filtra por tenant);
  // van en paralelo.
  const [
    { data: cliente, error: errCliente },
    { data: movimientos, error: errMovs },
  ] = await Promise.all([
    supabase.from("cliente").select("*").eq("id", clienteId).maybeSingle(),
    supabase
      .from("movimiento_cuenta")
      .select("*")
      .eq("cliente_id", clienteId)
      .order("created_at", { ascending: false }),
  ]);

  if (errCliente) throw new Error(errCliente.message);
  if (errMovs) throw new Error(errMovs.message);
  if (!cliente) throw new Error("Cliente no encontrado.");

  const filas = (movimientos ?? []) as MovimientoCuenta[];
  const saldo = filas.reduce(
    (acc, m) => acc + (m.tipo === "cargo" ? m.monto : -m.monto),
    0,
  );

  return { cliente: cliente as Cliente, movimientos: filas, saldo };
}

export type CuentasPorCobrar = {
  totalSaldo: number; // centavos
  clientes: SaldoCliente[]; // solo con saldo > 0, mayor primero
};

// Reporte para el panel del dueño. Solo lo llama /panel, que ya exige
// dueño-admin (el candado de permiso vive en la página).
export async function cuentasPorCobrar(): Promise<CuentasPorCobrar> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("saldo_cliente")
    .select("*")
    .gt("saldo", 0)
    .order("saldo", { ascending: false });

  if (error) throw new Error(error.message);
  const clientes = (data ?? []) as SaldoCliente[];
  const totalSaldo = clientes.reduce((acc, c) => acc + c.saldo, 0);
  return { totalSaldo, clientes };
}

// ---------------------------------------------------------------------------
// Escritura de clientes (metadata) — CRUD directo, RLS por tenant
// ---------------------------------------------------------------------------

export type NuevoClienteInput = {
  nombre: string;
  telefono?: string | null;
  limite_credito?: number | null; // centavos; null = sin límite
};

export async function crearCliente(input: NuevoClienteInput): Promise<Cliente> {
  const sesion = await requireSesion();
  if (!input.nombre.trim()) throw new Error("El nombre del cliente es obligatorio.");

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("cliente")
    .insert({
      tenant_id:      sesion.tenant.id,
      nombre:         input.nombre.trim(),
      telefono:       input.telefono?.trim() || null,
      limite_credito: input.limite_credito ?? null,
      activo:         true,
    })
    .select()
    .single();

  if (error) throw new Error(error.message);
  revalidatePath("/clientes");
  return data as Cliente;
}

export type ActualizarClienteInput = Partial<
  Pick<Cliente, "nombre" | "telefono" | "limite_credito" | "activo">
>;

export async function actualizarCliente(
  id: string,
  input: ActualizarClienteInput,
): Promise<Cliente> {
  await requireSesion();
  const supabase = await createClient();

  const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (input.nombre !== undefined)         patch.nombre         = input.nombre.trim();
  if (input.telefono !== undefined)       patch.telefono       = input.telefono?.trim() || null;
  if (input.limite_credito !== undefined) patch.limite_credito = input.limite_credito;
  if (input.activo !== undefined)         patch.activo         = input.activo;

  const { data, error } = await supabase
    .from("cliente")
    .update(patch)
    .eq("id", id)
    .select()
    .single();

  if (error) throw new Error(error.message);
  revalidatePath("/clientes");
  return data as Cliente;
}

// ---------------------------------------------------------------------------
// Abono — dinero-verdad: pasa por el RPC SECURITY DEFINER (candado)
// ---------------------------------------------------------------------------

export type RegistrarAbonoOpciones = {
  idempotencia?: string;
  creadoEn?: string;
};

export async function registrarAbono(
  clienteId: string,
  monto: number, // centavos
  forma: FormaPago,
  opciones: RegistrarAbonoOpciones = {},
): Promise<MovimientoCuenta> {
  await requireSesion();
  if (monto <= 0) throw new Error("El abono debe ser mayor a cero.");

  const idempotencia = opciones.idempotencia ?? crypto.randomUUID();

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("registrar_abono", {
    _cliente_id: clienteId,
    _monto: monto,
    _forma: forma,
    _creado_en: opciones.creadoEn ?? null,
    _idempotencia: idempotencia,
  });

  if (error) throw new Error(error.message);
  revalidatePath("/clientes");
  return data as MovimientoCuenta;
}
