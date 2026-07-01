"use server";
// Acciones del servidor para el cobro de mostrador (Sprint 3 · E2).
// El carrito vive en el cliente; crearVenta() es el único punto que escribe en
// la base, vía el RPC crear_venta() que recalcula precios desde public.producto
// (nunca confía en el total que arma el cliente) y es atómico.

import { createClient } from "@/lib/supabase/server";
import { requireSesion } from "@/lib/auth/dal";
import type { FormaPago, Venta } from "@/lib/types";

export type LineaCarritoInput = {
  producto_id: string;
  cantidad: number;
};

export type PagoInput = {
  forma: FormaPago;
  monto: number;      // centavos
  recibido?: number;  // centavos; solo efectivo
};

export async function crearVenta(
  lineas: LineaCarritoInput[],
  pago: PagoInput,
): Promise<Venta> {
  await requireSesion();
  if (lineas.length === 0) throw new Error("El carrito está vacío.");

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("crear_venta", {
    _sucursal_id: null,
    _lineas: lineas,
    _pagos: [pago],
  });

  if (error) throw new Error(error.message);
  return data as Venta;
}
