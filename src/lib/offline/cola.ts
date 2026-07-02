"use client";
// Cola de sincronización del cobro offline (Sprint 4 · E3). Cuando no hay
// internet, la venta se guarda aquí en vez de perderse; al reconectar,
// procesarCola() la reenvía a crear_venta() con la MISMA clave de
// idempotencia con la que se encoló, así que un reintento nunca duplica
// (ver supabase/migrations/20260701000001_venta_idempotencia.sql).
//
// No hay "resolución de conflictos" más allá de esto: cada venta offline es
// una fila nueva e independiente, nunca una edición compartida con otra.

import { crearVenta, type LineaCarritoInput, type PagoInput } from "@/lib/cobro/actions";
import type { Venta } from "@/lib/types";
import { STORE_CONTADOR, STORE_PENDIENTES, eliminar, guardar, obtenerTodos, solicitud, transaccion } from "./db";

export type EstadoPendiente = "pendiente" | "error";

export interface VentaPendiente {
  idempotencia: string;
  folioLocal: string;
  lineas: LineaCarritoInput[];
  pago: PagoInput;
  creadoEn: string; // ISO — hora real en que el cajero cobró
  estado: EstadoPendiente;
  ultimoError?: string;
}

interface ContadorLocal {
  id: "local";
  siguiente: number;
}

// Un error de red real (fetch nunca llegó al servidor, o se agotó el tiempo
// de espera que nosotros mismos impusimos) — a diferencia de un Error de
// negocio que el servidor sí alcanzó a lanzar deliberadamente (carrito
// vacío, producto inactivo, pago no cuadra, etc.). Solo el primer caso debe
// mandar la venta a la cola; el segundo debe mostrarse tal cual al cajero.
export function esErrorDeRed(e: unknown): boolean {
  return e instanceof TypeError || (e instanceof DOMException && e.name === "AbortError");
}

// Genera folio local + guarda la venta pendiente en una sola transacción de
// IndexedDB (atómica entre el contador y la cola) — así dos pestañas de la
// misma caja nunca generan el mismo folio local (localStorage no lo
// garantizaría; una transacción de IndexedDB sí).
export async function encolarVenta(
  lineas: LineaCarritoInput[],
  pago: PagoInput,
): Promise<VentaPendiente> {
  return transaccion([STORE_CONTADOR, STORE_PENDIENTES], "readwrite", async (tx) => {
    const storeContador = tx.objectStore(STORE_CONTADOR);
    const actual = await solicitud(storeContador.get("local") as IDBRequest<ContadorLocal | undefined>);
    const siguiente = (actual?.siguiente ?? 0) + 1;
    await solicitud(storeContador.put({ id: "local", siguiente } satisfies ContadorLocal));

    const registro: VentaPendiente = {
      idempotencia: crypto.randomUUID(),
      folioLocal: `LOCAL-${String(siguiente).padStart(6, "0")}`,
      lineas,
      pago,
      creadoEn: new Date().toISOString(),
      estado: "pendiente",
    };
    await solicitud(tx.objectStore(STORE_PENDIENTES).put(registro));
    return registro;
  });
}

export async function listarPendientes(): Promise<VentaPendiente[]> {
  const todos = await obtenerTodos<VentaPendiente>(STORE_PENDIENTES);
  return todos.sort((a, b) => a.creadoEn.localeCompare(b.creadoEn));
}

// Reintenta la cola en orden (más vieja primero). Éxito -> se borra de la
// cola. Error de red -> se corta aquí mismo (seguimos sin conexión real, no
// tiene caso seguir intentando los demás). Cualquier otro error -> se marca
// ese registro y se sigue con el siguiente, para que un ítem con un problema
// real (p. ej. el producto se desactivó mientras tanto) no atore el resto.
export async function procesarCola(): Promise<void> {
  const pendientes = await listarPendientes();

  for (const registro of pendientes) {
    let venta: Venta;
    try {
      venta = await crearVenta(registro.lineas, registro.pago, {
        idempotencia: registro.idempotencia,
        creadoEn: registro.creadoEn,
      });
    } catch (e) {
      if (esErrorDeRed(e)) return; // seguimos sin conexión real, cortar aquí
      await guardar<VentaPendiente>(STORE_PENDIENTES, {
        ...registro,
        estado: "error",
        ultimoError: e instanceof Error ? e.message : "Error desconocido al sincronizar.",
      });
      continue;
    }
    void venta; // el folio real queda en el servidor; la cola solo necesita saber que ya no está pendiente
    await eliminar(STORE_PENDIENTES, registro.idempotencia);
  }
}
