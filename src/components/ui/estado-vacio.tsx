import type { ComponentType } from "react";

import { cn } from "@/lib/utils";

// Insignia del estado vacío: cuadro plano con el ícono en ámbar (rediseño
// 18-dic-2026; antes era un círculo ámbar con relieve clay). El ámbar
// relleno se queda para el botón principal de la pantalla, que es el único
// acento (Anti_Look_IA.md).

interface EstadoVacioProps {
  /** Ícono Lucide (línea, monocromático — toma currentColor). */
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
        className="insignia flex size-12 items-center justify-center rounded-lg bg-accent text-amber-text"
      >
        <Icono className="size-6" />
      </div>
      {titulo && <h2 className="font-heading text-base font-semibold">{titulo}</h2>}
      <p className="max-w-xs text-sm text-muted-foreground">{mensaje}</p>
      {accion}
    </div>
  );
}
