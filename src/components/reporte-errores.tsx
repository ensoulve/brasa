"use client";
// Reporta al servidor lo que truena en el JavaScript de la caja
// (observabilidad, 9-dic-2026). Sin esto, un error en el mostrador solo lo ve
// la cajera, y solo si sabe abrir la consola. Va a /api/errores → log del
// Worker. Mejor esfuerzo y con tope: a lo más 10 por carga de página, sin
// repetir el mismo mensaje, y nunca interrumpe nada (sendBeacon no espera
// respuesta). Sin red, se pierde: el error de red no es lo que se busca aquí.

import { useEffect } from "react";

const TOPE_POR_CARGA = 10;

export function reportarError(tipo: string, error: unknown) {
  if (typeof window === "undefined") return;
  const estado = ((window as unknown as { __brasaErrores?: { n: number; vistos: Set<string> } }).__brasaErrores ??= {
    n: 0,
    vistos: new Set<string>(),
  });
  const mensaje = error instanceof Error ? error.message : String(error);
  // Los cortes de red son lo normal en modo offline, no un error del sistema.
  if (error instanceof TypeError && /fetch|network|load failed/i.test(mensaje)) return;
  const clave = `${tipo}:${mensaje}`;
  if (estado.n >= TOPE_POR_CARGA || estado.vistos.has(clave)) return;
  estado.n += 1;
  estado.vistos.add(clave);
  const cuerpo = JSON.stringify({
    tipo,
    mensaje: mensaje.slice(0, 500),
    pila: error instanceof Error ? (error.stack ?? "").slice(0, 3_000) : null,
    ruta: window.location.pathname,
  });
  try {
    navigator.sendBeacon?.("/api/errores", new Blob([cuerpo], { type: "application/json" }));
  } catch {
    // nada: reportar nunca debe tronar
  }
}

export function ReporteErrores() {
  useEffect(() => {
    function alError(e: ErrorEvent) {
      reportarError("error", e.error ?? e.message);
    }
    function alRechazo(e: PromiseRejectionEvent) {
      reportarError("promesa", e.reason);
    }
    window.addEventListener("error", alError);
    window.addEventListener("unhandledrejection", alRechazo);
    return () => {
      window.removeEventListener("error", alError);
      window.removeEventListener("unhandledrejection", alRechazo);
    };
  }, []);
  return null;
}
