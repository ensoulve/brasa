"use client";
// Indicador de estado del agente de impresión (pastilla en el header de /cobro).
// Verde "Agente conectado" (imprime silencioso) o gris "Impresión por navegador"
// (fallback). El SETUP (conectar/emparejar/elegir impresora) ya NO se hace aquí:
// vive en Configuración → Impresora (un clic). Esta pastilla solo informa y deja
// re-comprobar la conexión. Ver docs/03-tecnico/Arquitectura_de_Impresion.md §5.

import { useState } from "react";
import { Printer, X, RotateCw } from "lucide-react";
import { cn } from "@/lib/utils";

interface Props {
  conectado: boolean | null;
  onProbar: () => void;
}

export function AgenteImpresionIndicador({ conectado, onProbar }: Props) {
  const [abierto, setAbierto] = useState(false);

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setAbierto((v) => !v)}
        className={cn(
          "mono flex h-11 items-center gap-1.5 rounded-full border px-3 text-[11px] transition-colors",
          conectado === true
            ? "border-success/40 bg-success/10 text-success"
            : "border-border text-muted-foreground hover:bg-accent",
        )}
        title="Estado de impresión"
      >
        <Printer className="size-3.5" />
        {conectado === true
          ? "Agente conectado"
          : conectado === false
            ? "Impresión por navegador"
            : "Comprobando…"}
      </button>

      {abierto && (
        <div className="absolute right-0 top-full z-20 mt-2 w-72 rounded-lg border border-border bg-popover p-3 shadow-md">
          <div className="mb-2 flex items-center justify-between">
            <span className="mono text-[11px] text-muted-foreground">Agente de impresión</span>
            <button
              type="button"
              onClick={() => setAbierto(false)}
              aria-label="Cerrar"
              className="flex size-8 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent"
            >
              <X className="size-3.5" />
            </button>
          </div>

          <p
            className={cn(
              "mono mb-2 text-[11px]",
              conectado === true
                ? "text-success"
                : conectado === false
                  ? "text-muted-foreground"
                  : "text-muted-foreground",
            )}
          >
            {conectado === true
              ? "Conectado — imprime silencioso (con corte y cajón)."
              : conectado === false
                ? "Sin agente — imprime por el navegador."
                : "Comprobando…"}
          </p>

          <p className="mb-2 text-[11px] text-muted-foreground">
            Para conectar o cambiar la impresora, ve a{" "}
            <span className="text-foreground">Configuración → Impresora</span>.
          </p>

          <button
            type="button"
            onClick={onProbar}
            className="flex h-9 w-full items-center justify-center gap-1.5 rounded-md border border-border text-xs text-muted-foreground transition-colors hover:bg-accent"
          >
            <RotateCw className="size-3.5" />
            Probar de nuevo
          </button>
        </div>
      )}
    </div>
  );
}
