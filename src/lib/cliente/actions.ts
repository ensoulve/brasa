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
import { leerTodas } from "@/lib/supabase/leer-todas";
import { requireSesion, requireRol } from "@/lib/auth/dal";
import type { Cliente, FormaPago, MovimientoCuenta, SaldoCliente } from "@/lib/types";
import { ErrorDeNegocio, errorDeBase } from "@/lib/acciones/errores";
import { comoResultado, exigirDuenoOperacion } from "@/lib/acciones/servidor";
import { rpcIdempotente } from "@/lib/acciones/rpc-idempotente";
import type { OperacionEsperada } from "@/lib/acciones/dueno-operacion";

// Saldo derivado del libro: cargo (+), abono (−), reverso_abono (+, deshace el
// abono), nota_credito (−, devolución a crédito). Misma regla que la vista
// saldo_cliente y que registrar_abono.
function signoMovimiento(tipo: MovimientoCuenta["tipo"]): 1 | -1 {
  return tipo === "abono" || tipo === "nota_credito" ? -1 : 1;
}

// ---------------------------------------------------------------------------
// Lectura
// ---------------------------------------------------------------------------

// Cliente + su saldo (de la vista) en una sola pasada. Útil para el picker de
// crédito en /cobro y la lista de /clientes.
// Todos, por páginas (A5): el picker de crédito busca sobre esta lista.
export async function listarClientesConSaldo(opts: {
  soloActivos?: boolean;
} = {}): Promise<SaldoCliente[]> {
  const supabase = await createClient();
  const filas = await leerTodas<SaldoCliente>(
    (desde, hasta) => {
      let q = supabase
        .from("saldo_cliente")
        .select("*", { count: "exact" })
        .order("cliente_id", { ascending: true })
        .range(desde, hasta);
      if (opts.soloActivos) q = q.eq("activo", true);
      return q;
    },
    (c) => c.cliente_id,
  );
  return filas.sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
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
    movimientos,
  ] = await Promise.all([
    supabase.from("cliente").select("*").eq("id", clienteId).maybeSingle(),
    // El saldo se suma de TODOS los movimientos: por páginas (A5), del más
    // viejo al más nuevo, y se voltea para mostrar el más reciente primero.
    leerTodas<MovimientoCuenta>(
      (desde, hasta) =>
        supabase
          .from("movimiento_cuenta")
          .select("*", { count: "exact" })
          .eq("cliente_id", clienteId)
          .order("created_at", { ascending: true })
          .order("id", { ascending: true })
          .range(desde, hasta),
      (m) => m.id,
    ),
  ]);

  if (errCliente) throw errorDeBase(errCliente);
  if (!cliente) throw new ErrorDeNegocio("Cliente no encontrado.");

  const filas = movimientos.reverse();
  const saldo = filas.reduce((acc, m) => acc + signoMovimiento(m.tipo) * m.monto, 0);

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
  const clientes = await leerTodas<SaldoCliente>(
    (desde, hasta) =>
      supabase
        .from("saldo_cliente")
        .select("*", { count: "exact" })
        .gt("saldo", 0)
        .order("cliente_id", { ascending: true })
        .range(desde, hasta),
    (c) => c.cliente_id,
  );
  clientes.sort((a, b) => b.saldo - a.saldo);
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

async function crearClienteBase(input: NuevoClienteInput): Promise<Cliente> {
  const sesion = await requireSesion();
  if (!input.nombre.trim()) throw new ErrorDeNegocio("El nombre del cliente es obligatorio.");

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

  if (error) throw errorDeBase(error);
  revalidatePath("/clientes");
  return data as Cliente;
}

export type ActualizarClienteInput = Partial<
  Pick<Cliente, "nombre" | "telefono" | "limite_credito" | "activo">
>;

async function actualizarClienteBase(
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

  if (error) throw errorDeBase(error);
  revalidatePath("/clientes");
  return data as Cliente;
}

// ---------------------------------------------------------------------------
// Abono — dinero-verdad: pasa por el RPC SECURITY DEFINER (candado)
// ---------------------------------------------------------------------------

export type RegistrarAbonoOpciones = {
  idempotencia?: string;
  creadoEn?: string;
  // Confirmación de saldo a favor: un abono mayor a la deuda deja el saldo
  // negativo. La RPC lo rechaza salvo que esto sea true (espejo del sobregiro
  // en una venta a crédito). Lo activa la confirmación de un paso de la UI.
  permitirSaldoAFavor?: boolean;
  // Cola offline (M4): de quién es la operación. Si no coincide con la
  // sesión, no se registra y regresa el código "otra_sesion"/"otra_tienda".
  esperado?: OperacionEsperada;
};

async function registrarAbonoBase(
  clienteId: string,
  monto: number, // centavos
  forma: FormaPago,
  opciones: RegistrarAbonoOpciones = {},
): Promise<MovimientoCuenta> {
  exigirDuenoOperacion(await requireSesion(), opciones.esperado);
  if (monto <= 0) throw new ErrorDeNegocio("El abono debe ser mayor a cero.");

  const idempotencia = opciones.idempotencia ?? crypto.randomUUID();

  const supabase = await createClient();
  const { data, error } = await rpcIdempotente(() =>
    supabase.rpc("registrar_abono", {
      _cliente_id: clienteId,
      _monto: monto,
      _forma: forma,
      _creado_en: opciones.creadoEn ?? null,
      _idempotencia: idempotencia,
      _permitir_saldo_a_favor: opciones.permitirSaldoAFavor ?? false,
    }),
  );

  if (error) throw errorDeBase(error);
  revalidatePath("/clientes");
  return data as MovimientoCuenta;
}

// Revertir un abono equivocado (el "DEV ABONO" de Eleventa) — corrección
// financiera supervisada: SOLO dueño-admin. requireRol es defensa en
// profundidad: la RPC (SECURITY DEFINER) ya exige has_rol('dueno_admin') en la
// base, así que un cajero es rechazado aunque llame la Server Action directo.
// No borra ni edita el abono original: registra un reverso compensatorio.
async function revertirAbonoBase(
  movimientoId: string,
  clienteId: string,
): Promise<MovimientoCuenta> {
  await requireRol("dueno_admin");
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("revertir_abono", {
    _movimiento_id: movimientoId,
  });

  if (error) throw errorDeBase(error);
  revalidatePath("/clientes");
  revalidatePath(`/clientes/${clienteId}`);
  return data as MovimientoCuenta;
}

// "Liquidar" — abona EXACTAMENTE el saldo pendiente (elimina la causa común de
// sobrepago). El monto lo calcula el servidor desde saldo_cliente (nunca el
// cliente), y se registra reusando registrar_abono. Como el abono iguala la
// deuda, el saldo queda en 0 sin activar el candado de saldo a favor.
async function liquidarCuentaBase(
  clienteId: string,
  forma: FormaPago,
): Promise<MovimientoCuenta> {
  await requireSesion();
  const supabase = await createClient();

  const { data: fila, error: errSaldo } = await supabase
    .from("saldo_cliente")
    .select("saldo")
    .eq("cliente_id", clienteId)
    .maybeSingle();
  if (errSaldo) throw errorDeBase(errSaldo);

  const saldo = (fila?.saldo ?? 0) as number;
  if (saldo <= 0) throw new ErrorDeNegocio("Este cliente no tiene saldo pendiente que liquidar.");

  return registrarAbonoBase(clienteId, saldo, forma);
}

// ---- Acciones que llama la pantalla: regresan Resultado (ver src/lib/acciones/resultado.ts) ----

export async function crearCliente(...args: Parameters<typeof crearClienteBase>) {
  return comoResultado(() => crearClienteBase(...args));
}

export async function actualizarCliente(...args: Parameters<typeof actualizarClienteBase>) {
  return comoResultado(() => actualizarClienteBase(...args));
}

export async function registrarAbono(...args: Parameters<typeof registrarAbonoBase>) {
  return comoResultado(() => registrarAbonoBase(...args));
}

export async function revertirAbono(...args: Parameters<typeof revertirAbonoBase>) {
  return comoResultado(() => revertirAbonoBase(...args));
}

export async function liquidarCuenta(...args: Parameters<typeof liquidarCuentaBase>) {
  return comoResultado(() => liquidarCuentaBase(...args));
}
