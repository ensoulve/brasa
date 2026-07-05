"use client";
// Punto único de despacho de impresión (Sprint 6 · impresión, paso 4 —
// integración app <-> agente). Antes de imprimir, intenta un health-check al
// agente local en loopback (127.0.0.1:PUERTO — exento del Local Network
// Access de Chrome y de mixed-content aunque la página sea HTTPS, ver
// Arquitectura_de_Impresion.md §3.2). Si el agente responde, le manda el
// TicketVenta por POST /imprimir (silencioso: sin diálogo, abre el cajón
// según `payload.abrirCajon` — eso ya lo decide el agente, ver
// agente/src/escpos.ts). Si el agente no está o el POST falla, cae al
// fallback de siempre: window.print() del recibo ya renderizado en el DOM
// (ver recibo-termico.tsx). Los puntos de llamada en /cobro no cambian:
// siguen llamando imprimir(payload) igual, ahora es async.

import type { TicketVenta } from "./ticket";
import { agenteDisponible, imprimirEnAgente } from "./agente-cliente";
import { leerConfigAgente } from "./agente-config";

export async function imprimir(payload: TicketVenta): Promise<void> {
  const config = leerConfigAgente();

  if (await agenteDisponible(config)) {
    try {
      await imprimirEnAgente(payload, config);
      return; // impreso en silencio por el agente — nada de window.print()
    } catch (e) {
      // El health-check pasó pero el POST falló (token, impresora apagada,
      // etc.) — no dejamos el ticket sin salir, caemos al navegador.
      console.error("imprimir: el agente respondió pero falló al imprimir, cae al navegador:", e);
    }
  }

  window.print();
}
