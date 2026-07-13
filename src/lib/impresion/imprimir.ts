"use client";
// Punto único de despacho de impresión. Elige el camino según la VERSIÓN del
// agente (Sprint 11A · agente tonto):
//   • v>=2  → la app RENDERIZA los bytes ESC-POS (escpos.ts) y los manda a
//             /imprimir-crudo; el agente solo los empuja a la impresora. Así un
//             cambio de layout del ticket nunca vuelve a tocar el binario.
//   • v1    → camino legado: POST /imprimir con el TicketVenta JSON (el agente
//             viejo renderiza). Se acompaña de un aviso "actualiza el agente"
//             (ver useAgenteImpresion), y 11B lo pone al día solo.
//   • sin agente / falla → fallback: window.print() del recibo del DOM
//             (recibo-termico.tsx), como siempre.
// El health-check corre en loopback (127.0.0.1 — exento del Local Network
// Access de Chrome y de mixed-content aunque la página sea HTTPS, ver
// Arquitectura_de_Impresion.md §3.2). Los puntos de llamada en /cobro no
// cambian: siguen llamando imprimir(payload) igual.

import type { TicketVenta } from "./ticket";
import { saludAgente, imprimirEnAgente, imprimirCrudoEnAgente } from "./agente-cliente";
import { leerConfigAgente } from "./agente-config";
import { renderizarEscPos } from "./escpos";
import { caminoImpresion } from "./camino";

export { caminoImpresion, VERSION_AGENTE_CRUDO, type CaminoImpresion } from "./camino";

// Ancho de rollo por defecto si la instalación no lo fijó (histórico: 80mm).
const ANCHO_DEFECTO_MM = 80;

export async function imprimir(payload: TicketVenta): Promise<void> {
  const config = leerConfigAgente();
  const salud = await saludAgente(config);
  const camino = caminoImpresion(salud?.version ?? null);

  if (camino !== "navegador") {
    try {
      if (camino === "crudo") {
        const bytes = renderizarEscPos(payload, config.anchoPapel ?? ANCHO_DEFECTO_MM);
        await imprimirCrudoEnAgente(bytes, config);
      } else {
        // Agente v1: el agente renderiza (camino legado). El ticket sale, aunque
        // sin adornos nuevos si el agente aún no se actualizó (ver caso-borde §4).
        await imprimirEnAgente(payload, config);
      }
      return; // impreso en silencio por el agente — nada de window.print()
    } catch (e) {
      // El health-check pasó pero el POST falló (token, impresora apagada,
      // etc.) — no dejamos el ticket sin salir, caemos al navegador.
      console.error("imprimir: el agente respondió pero falló al imprimir, cae al navegador:", e);
    }
  }

  window.print();
}
