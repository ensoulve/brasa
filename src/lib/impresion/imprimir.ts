"use client";
// Punto único de despacho de impresión (Sprint 6 · impresión, paso 1/6). Hoy
// solo implementa el fallback por navegador: el recibo ya vive renderizado
// (y oculto en pantalla) en el DOM vía <ReciboTermico>, montado siempre por
// CobroClient — aquí solo se dispara window.print().
//
// TODO(paso 2 — agente de impresión, ver Arquitectura_de_Impresion.md §3.2):
// antes de imprimir por navegador, intentar un health-check a
// http://127.0.0.1:PUERTO (loopback — exento del Local Network Access de
// Chrome, no dispara prompt ni mixed-content) y, si el agente responde,
// mandarle `payload` por POST en vez de usar window.print() (silencioso,
// abre el cajón según `payload.abrirCajon`). Los puntos de llamada en
// /cobro no cambian: siguen llamando imprimir(payload) igual.
import type { TicketVenta } from "./ticket";

export function imprimir(payload: TicketVenta): void {
  // El payload ya está reflejado en el DOM por el caller antes de invocar
  // esta función (ver el efecto en cobro-client.tsx que espera al commit del
  // render antes de llamar aquí) — por ahora no hace falta usarlo para nada
  // más que dejar la firma lista para cuando el agente sí necesite mandarlo.
  void payload;
  window.print();
}
