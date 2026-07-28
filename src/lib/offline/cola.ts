"use client";
// Cola de sincronización del cobro offline (Sprint 4 · E3; extendida en Sprint
// 7 para crédito y abonos). Cuando no hay internet, la venta/abono se guarda
// aquí en vez de perderse; al reconectar, se reenvía con la MISMA clave de
// idempotencia con la que se encoló, así que un reintento nunca duplica (ver
// supabase/migrations/20260701000001_venta_idempotencia.sql y el reintento
// idempotente de registrar_abono en 20260707000001_credito.sql).
//
// No hay "resolución de conflictos" más allá de esto: cada venta/abono offline
// es una fila nueva e independiente, nunca una edición compartida con otra.

import { crearVenta, type LineaCarritoInput, type PagoInput } from "@/lib/cobro/actions";
import { registrarAbono } from "@/lib/cliente/actions";
import type { FormaPago, MovimientoCuenta, Venta } from "@/lib/types";
import { STORE_ABONOS, STORE_CONTADOR, STORE_PENDIENTES, eliminar, guardar, obtenerTodos, solicitud, transaccion } from "./db";

export type EstadoPendiente = "pendiente" | "error";

export interface VentaPendiente {
  idempotencia: string;
  folioLocal: string;
  lineas: LineaCarritoInput[];
  pagos: PagoInput[];        // Sprint 7: arreglo (pago mixto: efectivo + crédito)
  clienteId?: string;        // Sprint 7: cliente si hay parte a crédito
  permitirSobregiro?: boolean;
  creadoEn: string;          // ISO — hora real en que el cajero cobró
  estado: EstadoPendiente;
  ultimoError?: string;
}

export interface AbonoPendiente {
  idempotencia: string;
  clienteId: string;
  monto: number;             // centavos
  forma: FormaPago;
  permitirSaldoAFavor?: boolean; // confirmación de saldo a favor tomada al capturar
  creadoEn: string;          // ISO — hora real del abono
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
// vacío, producto inactivo, pago no cuadra, límite de crédito, etc.). Solo el
// primer caso debe mandar la operación a la cola; el segundo debe mostrarse
// tal cual al cajero.
export function esErrorDeRed(e: unknown): boolean {
  return e instanceof TypeError || (e instanceof DOMException && e.name === "AbortError");
}

// Error de sesión vencida (Sprint 20 · Parte A7 — bug real corregido: antes
// esto caía al mismo balde que un error de negocio real y el registro se
// quedaba en "error" para siempre, sin reintentarse). requireSesion() (la
// primera línea de crearVenta/abrirTurno/etc.) llama redirect("/login") si no
// hay sesión; invocada como función directa desde aquí (no un <form
// action>), esto NO navega el navegador — se propaga como una excepción con
// un "digest" que empieza con "NEXT_REDIRECT" (protocolo interno de Next; no
// hay un isRedirectError() en la superficie pública de next/navigation en
// esta versión, ver node_modules/next/dist/client/components/redirect-error.js).
// Se trata igual que un error de red: el drenado se corta AQUÍ (no tiene
// caso seguir intentando el resto sin sesión) y el registro NO se marca
// "error" — sigue "pendiente", así que el próximo ciclo (o el siguiente
// arranque tras un re-login real) lo reintenta solo.
export function esErrorDeSesion(e: unknown): boolean {
  return (
    typeof e === "object" &&
    e !== null &&
    "digest" in e &&
    typeof (e as { digest: unknown }).digest === "string" &&
    (e as { digest: string }).digest.startsWith("NEXT_REDIRECT")
  );
}

// Genera folio local + guarda la venta pendiente en una sola transacción de
// IndexedDB (atómica entre el contador y la cola) — así dos pestañas de la
// misma caja nunca generan el mismo folio local (localStorage no lo
// garantizaría; una transacción de IndexedDB sí).
export async function encolarVenta(
  lineas: LineaCarritoInput[],
  pagos: PagoInput[],
  opciones: { clienteId?: string; permitirSobregiro?: boolean } = {},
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
      pagos,
      clienteId: opciones.clienteId,
      permitirSobregiro: opciones.permitirSobregiro,
      creadoEn: new Date().toISOString(),
      estado: "pendiente",
    };
    await solicitud(tx.objectStore(STORE_PENDIENTES).put(registro));
    return registro;
  });
}

// Encola un abono (no necesita folio local — no imprime un ticket de venta).
export async function encolarAbono(
  clienteId: string,
  monto: number,
  forma: FormaPago,
  opciones: { permitirSaldoAFavor?: boolean } = {},
): Promise<AbonoPendiente> {
  const registro: AbonoPendiente = {
    idempotencia: crypto.randomUUID(),
    clienteId,
    monto,
    forma,
    permitirSaldoAFavor: opciones.permitirSaldoAFavor,
    creadoEn: new Date().toISOString(),
    estado: "pendiente",
  };
  await guardar<AbonoPendiente>(STORE_ABONOS, registro);
  return registro;
}

export async function listarPendientes(): Promise<VentaPendiente[]> {
  const todos = await obtenerTodos<VentaPendiente>(STORE_PENDIENTES);
  return todos.sort((a, b) => a.creadoEn.localeCompare(b.creadoEn));
}

export async function listarAbonosPendientes(): Promise<AbonoPendiente[]> {
  const todos = await obtenerTodos<AbonoPendiente>(STORE_ABONOS);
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
      venta = await crearVenta(registro.lineas, registro.pagos, {
        idempotencia: registro.idempotencia,
        creadoEn: registro.creadoEn,
        clienteId: registro.clienteId,
        permitirSobregiro: registro.permitirSobregiro,
      });
    } catch (e) {
      if (esErrorDeRed(e) || esErrorDeSesion(e)) return; // sin red real, o sin sesión — cortar aquí, reintentable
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

// Igual que procesarCola pero para abonos. Se procesa aparte (store distinto),
// con la misma política de red/negocio.
export async function procesarColaAbonos(): Promise<void> {
  const pendientes = await listarAbonosPendientes();

  for (const registro of pendientes) {
    let mov: MovimientoCuenta;
    try {
      mov = await registrarAbono(registro.clienteId, registro.monto, registro.forma, {
        idempotencia: registro.idempotencia,
        creadoEn: registro.creadoEn,
        permitirSaldoAFavor: registro.permitirSaldoAFavor,
      });
    } catch (e) {
      if (esErrorDeRed(e) || esErrorDeSesion(e)) return;
      await guardar<AbonoPendiente>(STORE_ABONOS, {
        ...registro,
        estado: "error",
        ultimoError: e instanceof Error ? e.message : "Error desconocido al sincronizar el abono.",
      });
      continue;
    }
    void mov;
    await eliminar(STORE_ABONOS, registro.idempotencia);
  }
}
