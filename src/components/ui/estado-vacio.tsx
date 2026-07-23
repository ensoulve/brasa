import type { ComponentType } from "react";

import { cn } from "@/lib/utils";

// Insignia circular con acento clay (Sprint 15 · Parte B) — la ÚNICA superficie
// de "deleite" que existe hoy en el producto (ver docs/06-entrega/
// Sprint_15_Rediseno_Claymorphism.md §0.2 y §Parte B). Receta exacta de
// docs/02-producto/Rediseno_Claymorphism_Spec.md §2, portada 1:1 desde
// Rediseno_Claymorphism_Referencia.html ("Estado vacío… Después"): 1 sombra
// externa + 2 insets (luz arriba-izquierda, sombra abajo-derecha), sobre
// bg-primary/text-primary-foreground para que resuelva sola en los dos temas.
const SOMBRA_CLAY_INSIGNIA = cn(
  "shadow-[5px_6px_14px_rgba(120,80,20,0.4),inset_-3px_-3px_7px_rgba(0,0,0,0.18),inset_3px_3px_7px_rgba(255,255,255,0.35)]",
  "dark:shadow-[5px_6px_14px_rgba(0,0,0,0.5),inset_-3px_-3px_7px_rgba(0,0,0,0.35),inset_3px_3px_7px_rgba(255,255,255,0.14)]",
);

// Refinamiento del CTA (Spec §2.1, no negociable): un botón de acción dentro
// de una superficie de deleite conserva SOLO una sombra externa suave — nunca
// los insets de plastilina completa (eso queda reservado a la insignia). Se
// exporta para que el único call-site con CTA ámbar real (cobro/page.tsx,
// "Abrir turno") la aplique sin reinventar los valores.
export const SOMBRA_CLAY_BOTON = cn(
  "shadow-[3px_4px_10px_rgba(120,80,20,0.35)]",
  "dark:shadow-[3px_4px_10px_rgba(0,0,0,0.4)]",
);

interface EstadoVacioProps {
  /** Ícono Lucide (línea, monocromático — toma currentColor vía text-primary-foreground). */
  icono: ComponentType<{ className?: string }>;
  /** Encabezado corto opcional (ej. "Abrir turno"). La mayoría de los estados vacíos no lo necesita. */
  titulo?: string;
  mensaje: string;
  /** Botón/enlace ya armado por el caller (variante y color los decide la pantalla — ver
   *  "un solo acento por pantalla": si la pantalla ya tiene un CTA ámbar en su barra de
   *  herramientas, esta acción debe ir en variant="outline", no ámbar duplicado). */
  accion?: React.ReactNode;
  className?: string;
}

export function EstadoVacio({ icono: Icono, titulo, mensaje, accion, className }: EstadoVacioProps) {
  return (
    <div className={cn("flex flex-col items-center gap-3 text-center", className)}>
      <div
        className={cn(
          "flex size-12 items-center justify-center rounded-full bg-primary text-primary-foreground",
          SOMBRA_CLAY_INSIGNIA,
        )}
      >
        <Icono className="size-6" />
      </div>
      {titulo && <h2 className="font-heading text-lg font-semibold">{titulo}</h2>}
      <p className="max-w-xs text-sm text-muted-foreground">{mensaje}</p>
      {accion}
    </div>
  );
}
