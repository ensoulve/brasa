"use server";
// Acciones del servidor para el cobro de mostrador (Sprint 3 · E2).
// El carrito vive en el cliente; crearVentaBase() es el único punto que escribe en
// la base, vía el RPC crear_venta() que recalcula precios desde public.producto
// (nunca confía en el total que arma el cliente) y es atómico.

import { createClient } from "@/lib/supabase/server";
import { requireSesion } from "@/lib/auth/dal";
import type { FormaPago, Venta } from "@/lib/types";
import { ErrorDeNegocio, errorDeBase } from "@/lib/acciones/errores";
import { comoResultado, exigirDuenoOperacion } from "@/lib/acciones/servidor";
import { rpcIdempotente } from "@/lib/acciones/rpc-idempotente";
import type { OperacionEsperada } from "@/lib/acciones/dueno-operacion";

export type LineaCarritoInput =
  | {
      producto_id: string;
      cantidad: number;
      // Nivel de precio forzado (Sprint 9A). null/ausente = precio normal
      // (producto.precio). Presente = uuid de un precio_nivel de ESTE producto: el
      // servidor recobra el precio de ese nivel del catálogo (jamás lo manda el
      // cliente) y truena si el nivel no existe o es de otro producto/tenant. El
      // valor viaja intacto por la cola offline (se serializa tal cual a IndexedDB).
      nivel_id?: string | null;
    }
  | {
      // Producto común (Sprint 14): "generico" debe ser explícito true — nunca
      // se infiere de la ausencia de producto_id (para que un bug de frontend
      // no cuele un precio libre por accidente). Única excepción documentada a
      // "el precio siempre sale del catálogo": el servidor valida topes
      // (descripcion ≤60, 0 < precio_unitario ≤ $999,999.00, cantidad entera
      // > 0) pero no lo recalcula de ningún catálogo — no hay uno que consultar.
      generico: true;
      descripcion: string;
      precio_unitario: number; // centavos
      cantidad: number;
    };

// En el cobro, "credito" es una forma de pago más (parte o todo el total va a
// la cuenta del cliente). NO es un FormaPago del libro `pago` (esa parte se
// registra como cargo en movimiento_cuenta) — por eso el tipo aparte.
export type FormaPagoCobro = FormaPago | "credito";

export type PagoInput = {
  forma: FormaPagoCobro;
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
  // Crédito (Sprint 7): a qué cliente se fía y si el cajero confirmó rebasar
  // su límite. crear_venta() exige clienteId cuando hay un pago 'credito'.
  clienteId?: string;
  permitirSobregiro?: boolean;
  // Cola offline (M4): de quién es la operación. Si no coincide con la
  // sesión, no se registra y regresa el código "otra_sesion"/"otra_tienda".
  esperado?: OperacionEsperada;
};

// Recibe SIEMPRE un arreglo de pagos (permite pago mixto: efectivo + crédito).
async function crearVentaBase(
  lineas: LineaCarritoInput[],
  pagos: PagoInput[],
  opciones: CrearVentaOpciones = {},
): Promise<Venta> {
  exigirDuenoOperacion(await requireSesion(), opciones.esperado);
  if (lineas.length === 0) throw new ErrorDeNegocio("El carrito está vacío.");
  if (pagos.length === 0) throw new ErrorDeNegocio("Falta registrar la forma de pago.");

  const idempotencia = opciones.idempotencia ?? crypto.randomUUID();

  const supabase = await createClient();
  const { data, error } = await rpcIdempotente(() =>
    supabase.rpc("crear_venta", {
      _sucursal_id: null,
      _lineas: lineas,
      _pagos: pagos,
      _idempotencia: idempotencia,
      _creado_en: opciones.creadoEn ?? null,
      _cliente_id: opciones.clienteId ?? null,
      _permitir_sobregiro: opciones.permitirSobregiro ?? false,
    }),
  );

  if (error) throw errorDeBase(error);
  return data as Venta;
}

// ---- Acciones que llama la pantalla: regresan Resultado (ver src/lib/acciones/resultado.ts) ----

export async function crearVenta(...args: Parameters<typeof crearVentaBase>) {
  return comoResultado(() => crearVentaBase(...args));
}
