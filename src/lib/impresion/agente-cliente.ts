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

export async function agenteDisponible(config: ConfigAgenteLocal): Promise<boolean> {
  try {
    const res = await fetch(urlAgente(config, "/salud"), {
      method: "GET",
      signal: AbortSignal.timeout(TIMEOUT_SALUD_MS),
    });
    return res.ok;
  } catch {
    // Agente apagado, puerto equivocado, timeout — cualquier falla de red se
    // trata igual: "no está", nunca se propaga como error.
    return false;
  }
}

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
