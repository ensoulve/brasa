"use client";

import { useSearchParams } from "next/navigation";
import { esMotivoSalida, MENSAJE_SALIDA } from "../motivos";

// Explica por qué la sesión se cerró sola (?motivo=… lo pone
// /auth/salir). Sin motivo conocido no muestra nada.
export function AvisoSalida() {
  const motivo = useSearchParams().get("motivo");
  if (!esMotivoSalida(motivo)) return null;
  return (
    <p
      role="status"
      className="mb-4 rounded-md border border-border px-3 py-2 text-sm text-foreground"
    >
      {MENSAJE_SALIDA[motivo]}
    </p>
  );
}
