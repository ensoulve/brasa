"use client";
// Dar de baja / reactivar a un empleado (auditoría 9-dic-2026, M3) — solo
// dueño-admin (ya lo exige la página). Dar de baja pide confirmación: el
// empleado pierde el acceso en su siguiente acción, aunque tenga la sesión
// abierta en el mostrador.

import { useState, useTransition } from "react";
import { cambiarActivoUsuario } from "@/lib/auth/equipo-actions";
import { desenvolver, mensajeDeError } from "@/lib/acciones/resultado";

interface Props {
  usuarioId: string;
  nombre: string;
  activo: boolean;
}

export function BajaUsuarioBoton({ usuarioId, nombre, activo }: Props) {
  const [pending, startTransition] = useTransition();
  const [confirmando, setConfirmando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function cambiar(nuevo: boolean) {
    setError(null);
    startTransition(async () => {
      try {
        desenvolver(await cambiarActivoUsuario(usuarioId, nuevo));
        setConfirmando(false);
      } catch (e) {
        setError(mensajeDeError(e, "No se pudo guardar el cambio."));
      }
    });
  }

  const boton =
    "h-11 rounded-md border border-border px-2.5 text-xs transition-colors hover:bg-accent disabled:opacity-50";

  return (
    <span className="flex flex-wrap items-center justify-end gap-1.5">
      {!activo ? (
        <button type="button" onClick={() => cambiar(true)} disabled={pending} className={boton}>
          {pending ? "Reactivando…" : "Reactivar"}
        </button>
      ) : confirmando ? (
        <>
          <span className="text-xs text-muted-foreground">¿Dar de baja a {nombre}?</span>
          <button
            type="button"
            onClick={() => cambiar(false)}
            disabled={pending}
            className={`${boton} border-destructive text-destructive`}
          >
            {pending ? "Dando de baja…" : "Sí, dar de baja"}
          </button>
          <button
            type="button"
            onClick={() => setConfirmando(false)}
            disabled={pending}
            className={`${boton} text-muted-foreground`}
          >
            Cancelar
          </button>
        </>
      ) : (
        <button
          type="button"
          onClick={() => setConfirmando(true)}
          className={`${boton} text-muted-foreground`}
        >
          Dar de baja
        </button>
      )}
      {error && <span className="text-xs text-destructive">{error}</span>}
    </span>
  );
}
