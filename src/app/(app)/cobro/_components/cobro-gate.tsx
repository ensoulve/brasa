"use client";
// Decide "¿hay turno abierto?" para /cobro (Sprint 20 · Parte A3). cobro/
// page.tsx sigue siendo un Server Component que trae `turnoInicial` — pero
// offline esa pantalla puede ser una foto congelada de ANTES de que
// turno-client.tsx abriera/cerrara un turno (ver el hueco #3 de A.0: sin
// esto, la tienda quedaba sin poder vender el día siguiente aunque el turno
// "ya estuviera abierto" según /turno). Este componente arranca con lo que
// trajo el servidor y se corrige con el estado LOCAL en cuanto está
// disponible — la única fuente que puede saber algo más reciente que ese
// render.
//
// Si este dispositivo NUNCA guardó un estado de turno local (nunca visitó
// /turno), no hay nada que corregir: se confía tal cual en la foto del
// servidor.

import Link from "next/link";
import { Clock } from "lucide-react";
import { useEffect, useState } from "react";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { EstadoVacio } from "@/components/ui/estado-vacio";
import { leerEstadoTurnoLocalCrudo } from "@/lib/offline/turno-local";
import { CobroClient } from "./cobro-client";
import type { Producto, SaldoCliente } from "@/lib/types";

interface Props {
  hayTurnoInicial: boolean;
  productosIniciales: Producto[];
  clientesIniciales: SaldoCliente[];
  negocio: string;
  cajero: string | null;
  usuarioId: string;
  esDueno: boolean;
}

export function CobroGate({ hayTurnoInicial, productosIniciales, clientesIniciales, negocio, cajero, usuarioId, esDueno }: Props) {
  const [hayTurno, setHayTurno] = useState(hayTurnoInicial);

  useEffect(() => {
    let vivo = true;
    leerEstadoTurnoLocalCrudo().then((local) => {
      if (vivo && local !== undefined) setHayTurno(local.turno != null);
    });
    return () => {
      vivo = false;
    };
  }, []);

  if (!hayTurno) {
    return (
      <div className="clay-panel flex min-h-[26rem] flex-col items-center justify-center rounded-xl bg-card p-8">
        <EstadoVacio
          icono={Clock}
          mensaje="No tienes un turno abierto. Ábrelo para empezar a cobrar."
          accion={
            <Link href="/turno" className={cn(buttonVariants({ className: "h-11" }), "clay-cta")}>
              Abrir turno
            </Link>
          }
        />
      </div>
    );
  }

  return (
    <CobroClient
      productosIniciales={productosIniciales}
      clientesIniciales={clientesIniciales}
      negocio={negocio}
      cajero={cajero}
      usuarioId={usuarioId}
      esDueno={esDueno}
    />
  );
}
