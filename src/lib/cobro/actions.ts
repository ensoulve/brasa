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

export type CrearVentaOpciones = {
  // Clave de reintento (Sprint 4 · offline): si la misma venta se reenvía
  // tras una reconexión, crear_venta() la detecta por esta clave y regresa
  // la ya creada en vez de duplicarla. Se genera siempre, incluso en línea,
  // como protección barata contra doble clic.
  idempotencia?: string;
  // Hora real en que el cajero cobró (puede ser antes de que esto llegue al
  // servidor, si se cobró sin internet) — preserva el orden cronológico real.
  creadoEn?: string;
};

export async function crearVenta(
  lineas: LineaCarritoInput[],
  pago: PagoInput,
  opciones: CrearVentaOpciones = {},
): Promise<Venta> {
  await requireSesion();
  if (lineas.length === 0) throw new Error("El carrito está vacío.");

  const idempotencia = opciones.idempotencia ?? crypto.randomUUID();

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("crear_venta", {
    _sucursal_id: null,
    _lineas: lineas,
    _pagos: [pago],
    _idempotencia: idempotencia,
    _creado_en: opciones.creadoEn ?? null,
  });

  if (error) throw new Error(error.message);
  return data as Venta;
}
