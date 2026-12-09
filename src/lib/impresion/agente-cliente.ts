"use client";
// Cliente HTTP del navegador hacia el agente de impresión local, en loopback
// (127.0.0.1 — exento del Local Network Access de Chrome y de mixed-content
// aunque la página sea HTTPS, ver Arquitectura_de_Impresion.md §3.2). Habla
// los mismos dos endpoints que expone agente/src/servidor.ts.

import type { TicketVenta } from "./ticket";
import type { ConfigAgenteLocal } from "./agente-config";

// Loopback + un servicio propio: si está prendido responde en milisegundos.
// Corto a propósito para que un agente ausente no demore el fallback al
// navegador en el momento de cerrar una venta.
const TIMEOUT_SALUD_MS = 800;
const TIMEOUT_IMPRIMIR_MS = 5_000;

function urlAgente(config: ConfigAgenteLocal, ruta: string): string {
  return `http://127.0.0.1:${config.puerto}${ruta}`;
}

// Health-check que además devuelve la VERSIÓN del agente (Sprint 11A). La app
// la usa para elegir el camino de impresión: v>=2 soporta /imprimir-crudo (la
// app renderiza los bytes), v1 solo tiene /imprimir (JSON, el agente renderiza).
// Devuelve null si el agente no responde (apagado, puerto, timeout). Un agente
// que responde pero sin campo `version` se trata como v1 (el más viejo).
export async function saludAgente(
  config: ConfigAgenteLocal,
): Promise<{ version: number } | null> {
  try {
    const res = await fetch(urlAgente(config, "/salud"), {
      method: "GET",
      signal: AbortSignal.timeout(TIMEOUT_SALUD_MS),
    });
    if (!res.ok) return null;
    const cuerpo = (await res.json().catch(() => null)) as { version?: number } | null;
    const version =
      typeof cuerpo?.version === "number" && Number.isInteger(cuerpo.version) && cuerpo.version > 0
        ? cuerpo.version
        : 1; // sin campo version = agente viejo (v1)
    return { version };
  } catch {
    // Agente apagado, puerto equivocado, timeout — cualquier falla de red se
    // trata igual: "no está", nunca se propaga como error.
    return null;
  }
}

// Compat: booleano simple para los llamadores que solo quieren saber si el
// agente está prendido (indicador de estado, setup de impresora). Reusa
// saludAgente para no duplicar el fetch/timeout.
export async function agenteDisponible(config: ConfigAgenteLocal): Promise<boolean> {
  return (await saludAgente(config)) !== null;
}

// Camino LEGADO (agente v1): manda el TicketVenta como JSON a /imprimir y el
// agente lo renderiza. Se conserva para instalaciones viejas mientras 11B las
// actualiza solas. Los tickets nuevos van por imprimirCrudoEnAgente (v>=2).
export async function imprimirEnAgente(ticket: TicketVenta, config: ConfigAgenteLocal): Promise<void> {
  const res = await fetch(urlAgente(config, "/imprimir"), {
    method: "POST",
    headers: { "content-type": "application/json", "x-agente-token": config.token },
    body: JSON.stringify(ticket),
    signal: AbortSignal.timeout(TIMEOUT_IMPRIMIR_MS),
  });
  if (!res.ok) {
    const cuerpo = (await res.json().catch(() => null)) as { error?: string } | null;
    throw new Error(cuerpo?.error ?? `El agente respondió ${res.status}.`);
  }
}

// Camino AGENTE TONTO (v>=2, Sprint 11A): manda los bytes ESC-POS YA
// renderizados por la app (escpos.ts) a /imprimir-crudo; el agente solo los
// empuja a la impresora. Así un cambio de layout del ticket nunca toca el
// binario. `bytes` es octet-stream crudo, no JSON.
export async function imprimirCrudoEnAgente(bytes: Uint8Array, config: ConfigAgenteLocal): Promise<void> {
  const res = await fetch(urlAgente(config, "/imprimir-crudo"), {
    method: "POST",
    headers: { "content-type": "application/octet-stream", "x-agente-token": config.token },
    // Uint8Array es un BodyInit válido; se copia a un ArrayBuffer fresco para
    // evitar el tipado quisquilloso de SharedArrayBuffer en fetch.
    body: new Uint8Array(bytes),
    signal: AbortSignal.timeout(TIMEOUT_IMPRIMIR_MS),
  });
  if (!res.ok) {
    const cuerpo = (await res.json().catch(() => null)) as { error?: string } | null;
    throw new Error(cuerpo?.error ?? `El agente respondió ${res.status}.`);
  }
}

// ---- Emparejamiento y configuración de un clic (Configuración) ----
// El agente las expone en loopback; el navegador manda el Origin de la app
// automáticamente (POST cross-origin) — el agente exige que esté en su lista de
// origenesPermitidos, así una página ajena no puede emparejar ni configurar.

const TIMEOUT_SETUP_MS = 4_000;

async function leerError(res: Response): Promise<string> {
  const cuerpo = (await res.json().catch(() => null)) as { error?: string } | null;
  return cuerpo?.error ?? `El agente respondió ${res.status}.`;
}

/**
 * Fija el token compartido en el agente (POST /emparejar). El agente lo guarda
 * en su config.json. No requiere token previo (lo está estableciendo), pero sí
 * que la petición venga de un Origin permitido — de eso se encarga el navegador.
 */
// tokenVigente: el que este navegador ya tenía. Si el agente ya está
// emparejado, solo acepta cambiar el token presentando el vigente (409 si no;
// su mensaje explica cómo desemparejar desde la computadora del agente).
export async function emparejarAgente(config: ConfigAgenteLocal, token: string, tokenVigente?: string): Promise<void> {
  const headers: Record<string, string> = { "content-type": "application/json" };
  if (tokenVigente) headers["x-agente-token"] = tokenVigente;
  const res = await fetch(urlAgente(config, "/emparejar"), {
    method: "POST",
    headers,
    body: JSON.stringify({ token }),
    signal: AbortSignal.timeout(TIMEOUT_SETUP_MS),
  });
  if (!res.ok) throw new Error(await leerError(res));
}

export type EstadoImpresoras =
  | { estado: "ok"; impresoras: string[] }
  | { estado: "sin-emparejar" } // 401: el agente está, pero el token no autoriza
  | { estado: "error"; mensaje: string };

/**
 * Lista las impresoras instaladas del SO (GET /impresoras). Distingue el 401
 * (agente sin emparejar / token equivocado) del resto, para que la UI sepa si
 * ofrecer "Conectar" o mostrar la lista.
 */
export async function listarImpresoras(config: ConfigAgenteLocal): Promise<EstadoImpresoras> {
  try {
    const res = await fetch(urlAgente(config, "/impresoras"), {
      method: "GET",
      headers: { "x-agente-token": config.token },
      signal: AbortSignal.timeout(TIMEOUT_SETUP_MS),
    });
    if (res.status === 401) return { estado: "sin-emparejar" };
    if (!res.ok) return { estado: "error", mensaje: await leerError(res) };
    const cuerpo = (await res.json()) as { impresoras?: string[] };
    return { estado: "ok", impresoras: Array.isArray(cuerpo.impresoras) ? cuerpo.impresoras : [] };
  } catch {
    return { estado: "error", mensaje: "No se pudo consultar el agente." };
  }
}

export interface ConfigurarBody {
  transporte: "red" | "usb";
  impresoraUsb?: string;
  impresora?: { ip: string; puerto?: number };
  /** Ancho físico del rollo (mm): 58 u 80. Universal — cada tienda pone el suyo. */
  anchoPapel?: 58 | 80;
}

/** Elige transporte/impresora en el agente (POST /configurar). Exige token. */
export async function configurarAgente(config: ConfigAgenteLocal, body: ConfigurarBody): Promise<void> {
  const res = await fetch(urlAgente(config, "/configurar"), {
    method: "POST",
    headers: { "content-type": "application/json", "x-agente-token": config.token },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(TIMEOUT_SETUP_MS),
  });
  if (!res.ok) throw new Error(await leerError(res));
}
