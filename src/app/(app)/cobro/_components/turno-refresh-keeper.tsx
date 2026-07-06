"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { turnoAbierto } from "@/lib/turno/actions";

interface Props {
  tieneTurnoInicial: boolean;
}

export function TurnoRefreshKeeper({ tieneTurnoInicial }: Props) {
  const router = useRouter();

  useEffect(() => {
    async function verificar() {
      try {
        const actual = await turnoAbierto();
        const tieneTurnoActual = actual != null;
        if (tieneTurnoActual !== tieneTurnoInicial) {
          router.refresh();
        }
      } catch (e) {
        console.error("Error al verificar el turno en focus:", e);
      }
    }

    // Escuchar el evento de enfocar la pestaña
    window.addEventListener("focus", verificar);
    
    return () => {
      window.removeEventListener("focus", verificar);
    };
  }, [tieneTurnoInicial, router]);

  return null;
}
