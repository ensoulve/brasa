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
import type { FormaPago } from "@/lib/types";
import { STORE_ABONOS, STORE_CONTADOR, STORE_PENDIENTES, eliminar, guardar, obtenerTodos, solicitud, transaccion } from "./db";
import { ErrorDeAccion, desenvolver, mensajeDeError } from "@/lib/acciones/resultado";
import {
  CODIGO_OTRA_SESION,
  CODIGO_OTRA_TIENDA,
  type DuenoOperacion,
  type MotivoEspera,
  type OperacionEsperada,
} from "@/lib/acciones/dueno-operacion";
import { operadorActual } from "./operador";

export type EstadoPendiente = "pendiente" | "error";

// Campos comunes a todo lo que espera en una cola offline (M4): de quién es
// la operación y, si el servidor no la aceptó con la sesión actual, por qué
// sigue esperando (no es un error: se sube sola cuando entre su dueño).
// Las operaciones encoladas antes de este cambio no traen `dueno` y se suben
// como antes, con la sesión que haya.
export interface DuenoEnCola {
  dueno?: DuenoOperacion;
  esperando?: MotivoEspera;
}

export function esperadoDe(registro: DuenoEnCola): OperacionEsperada | undefined {
  return registro.dueno ? { tenantId: registro.dueno.tenantId, usuarioId: registro.dueno.usuarioId } : undefined;
}

export function motivoDeEsperaDelError(e: unknown): MotivoEspera | null {
  if (!(e instanceof ErrorDeAccion)) return null;
  return e.codigo === CODIGO_OTRA_SESION || e.codigo === CODIGO_OTRA_TIENDA ? e.codigo : null;
}

// Cómo subir un registro: normal (solo con la sesión de su dueño) o, cuando
// el dueño de la tienda lo decide desde "Revisar pendientes", a su nombre.
export interface OpcionesProcesar {
  aMiNombre?: boolean;
}

export interface VentaPendiente extends DuenoEnCola {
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

export interface AbonoPendiente extends DuenoEnCola {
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
      dueno: operadorActual() ?? undefined,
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
    dueno: operadorActual() ?? undefined,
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

// Procesa UNA venta pendiente. Éxito -> se borra de la cola. Error de red o de
// sesión -> "cortar" (seguimos sin conexión real; el registro sigue
// "pendiente"). Cualquier otro error -> se marca ese registro y se sigue con
// el siguiente, para que un ítem con un problema real (p. ej. el producto se
// desactivó mientras tanto) no atore el resto. El orden entre colas lo pone
// sincronizar.ts (cronológico único: ventas, abonos y eventos de turno juntos).
export async function procesarVentaPendiente(
  registro: VentaPendiente,
  opciones: OpcionesProcesar = {},
): Promise<"listo" | "cortar"> {
  try {
    desenvolver(await crearVenta(registro.lineas, registro.pagos, {
      idempotencia: registro.idempotencia,
      creadoEn: registro.creadoEn,
      clienteId: registro.clienteId,
      permitirSobregiro: registro.permitirSobregiro,
      esperado: opciones.aMiNombre ? undefined : esperadoDe(registro),
    }));
  } catch (e) {
    if (esErrorDeRed(e) || esErrorDeSesion(e)) return "cortar";
    const espera = motivoDeEsperaDelError(e);
    if (espera) {
      // De otra persona u otra tienda: sigue pendiente, sin atorar el resto.
      await guardar<VentaPendiente>(STORE_PENDIENTES, { ...registro, estado: "pendiente", esperando: espera, ultimoError: undefined });
      return "listo";
    }
    await guardar<VentaPendiente>(STORE_PENDIENTES, {
      ...registro,
      estado: "error",
      ultimoError: mensajeDeError(e, "Error desconocido al sincronizar."),
    });
    return "listo";
  }
  // El folio real queda en el servidor; la cola solo necesita saber que ya no está pendiente.
  await eliminar(STORE_PENDIENTES, registro.idempotencia);
  return "listo";
}

// Igual que procesarVentaPendiente, para un abono (store distinto, misma
// política de red/negocio).
export async function procesarAbonoPendiente(
  registro: AbonoPendiente,
  opciones: OpcionesProcesar = {},
): Promise<"listo" | "cortar"> {
  try {
    desenvolver(await registrarAbono(registro.clienteId, registro.monto, registro.forma, {
      idempotencia: registro.idempotencia,
      creadoEn: registro.creadoEn,
      permitirSaldoAFavor: registro.permitirSaldoAFavor,
      esperado: opciones.aMiNombre ? undefined : esperadoDe(registro),
    }));
  } catch (e) {
    if (esErrorDeRed(e) || esErrorDeSesion(e)) return "cortar";
    const espera = motivoDeEsperaDelError(e);
    if (espera) {
      await guardar<AbonoPendiente>(STORE_ABONOS, { ...registro, estado: "pendiente", esperando: espera, ultimoError: undefined });
      return "listo";
    }
    await guardar<AbonoPendiente>(STORE_ABONOS, {
      ...registro,
      estado: "error",
      ultimoError: mensajeDeError(e, "Error desconocido al sincronizar el abono."),
    });
    return "listo";
  }
  await eliminar(STORE_ABONOS, registro.idempotencia);
  return "listo";
}

// Quita una operación de la cola sin subirla. Solo la llama "Revisar
// pendientes" DESPUÉS de dejar la resolución registrada en el servidor
// (descartada con motivo); ver src/components/pendientes-dialog.tsx.
export async function quitarVentaPendiente(idempotencia: string): Promise<void> {
  await eliminar(STORE_PENDIENTES, idempotencia);
}

export async function quitarAbonoPendiente(idempotencia: string): Promise<void> {
  await eliminar(STORE_ABONOS, idempotencia);
}
