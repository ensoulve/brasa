"use client";
// Revocar el PIN local de un cajero (Sprint 20 · Parte A1) — solo
// dueño-admin (ya lo exige la página entera). Surte efecto en el dispositivo
// del cajero en su PRÓXIMA sincronización; offline no hay revocación
// posible (límite honesto ya anotado en §5.1 de la arquitectura).

import { useState, useTransition } from "react";
import { revocarPinLocal } from "@/lib/auth/pin-actions";
import { desenvolver, mensajeDeError } from "@/lib/acciones/resultado";

interface Props {
  usuarioId: string;
  yaRevocado: boolean;
}

export function RevocarPinBoton({ usuarioId, yaRevocado }: Props) {
  const [pending, startTransition] = useTransition();
  const [hecho, setHecho] = useState(yaRevocado);
  const [error, setError] = useState<string | null>(null);

  function revocar() {
    setError(null);
    startTransition(async () => {
      try {
        desenvolver(await revocarPinLocal(usuarioId));
        setHecho(true);
      } catch (e) {
        setError(mensajeDeError(e, "No se pudo revocar el PIN."));
      }
    });
  }

  if (hecho) {
    return <span className="etiqueta text-xs text-muted-foreground">PIN revocado</span>;
  }

  return (
    <span className="flex items-center gap-1.5">
      <button
        type="button"
        onClick={revocar}
        disabled={pending}
        className="h-11 rounded-md border border-border px-2.5 text-xs text-muted-foreground transition-colors hover:bg-accent disabled:opacity-50"
      >
        {pending ? "Revocando…" : "Revocar PIN"}
      </button>
      {error && <span className="text-xs text-destructive">{error}</span>}
    </span>
  );
}
