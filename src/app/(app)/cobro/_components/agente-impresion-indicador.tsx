"use client";
// Indicador de estado del agente de impresión (pastilla en el header de /cobro).
// Verde "Impresora lista" (agente conectado, imprime silencioso) o gris
// "Sin impresora directa" (imprime por el navegador)
// (fallback). El SETUP (conectar/emparejar/elegir impresora) ya NO se hace aquí:
// vive en Configuración → Impresora (un clic). Esta pastilla solo informa y deja
// re-comprobar la conexión. Ver docs/03-tecnico/Arquitectura_de_Impresion.md §5.

import { useState } from "react";
import { Printer, X, RotateCw, TriangleAlert } from "lucide-react";
import { cn } from "@/lib/utils";

interface Props {
  conectado: boolean | null;
  /** Agente conectado pero más viejo que el camino tonto (v>=2) — Sprint 11A. */
  necesitaActualizar?: boolean;
  onProbar: () => void;
}

export function AgenteImpresionIndicador({ conectado, necesitaActualizar = false, onProbar }: Props) {
  const [abierto, setAbierto] = useState(false);

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setAbierto((v) => !v)}
        className={cn(
          "etiqueta flex h-11 items-center gap-1.5 whitespace-nowrap rounded-md border px-3 text-xs transition-colors",
          necesitaActualizar
            ? "border-warning/40 bg-warning/5 text-warning"
            : conectado === true
              ? "border-success/40 bg-success/5 text-success"
              : "border-border text-muted-foreground hover:bg-accent",
        )}
        title="Estado de impresión"
      >
        {necesitaActualizar ? <TriangleAlert className="size-3.5" /> : <Printer className="size-3.5" />}
        {necesitaActualizar
          ? "Actualiza el agente"
          : conectado === true
            ? "Impresora lista"
            : conectado === false
              ? "Sin impresora directa"
              : "Comprobando…"}
      </button>

      {abierto && (
        <div className="absolute right-0 top-full z-20 mt-2 w-72 rounded-lg border border-border bg-popover p-3 shadow-md">
          <div className="mb-2 flex items-center justify-between">
            <span className="etiqueta text-xs text-muted-foreground">Agente de impresión</span>
            <button
              type="button"
              onClick={() => setAbierto(false)}
              aria-label="Cerrar"
              className="flex size-11 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent"
            >
              <X className="size-3.5" />
            </button>
          </div>

          <p
            className={cn(
              "etiqueta mb-2 text-xs",
              necesitaActualizar
                ? "text-warning"
                : conectado === true
                  ? "text-success"
                  : "text-muted-foreground",
            )}
          >
            {necesitaActualizar
              ? "Conectado, pero es una versión vieja — imprime igual. Se actualizará solo; si tarda, reinstálalo desde Configuración."
              : conectado === true
                ? "Conectado — imprime silencioso (con corte y cajón)."
                : conectado === false
                  ? "Sin agente — imprime por el navegador."
                  : "Comprobando…"}
          </p>

          <p className="mb-2 text-xs text-muted-foreground">
            Para conectar o cambiar la impresora, ve a{" "}
            <span className="text-foreground">Configuración → Impresora</span>.
          </p>

          <button
            type="button"
            onClick={onProbar}
            className="flex h-11 w-full items-center justify-center gap-1.5 rounded-md border border-border text-xs text-muted-foreground transition-colors hover:bg-accent"
          >
            <RotateCw className="size-3.5" />
            Probar de nuevo
          </button>
        </div>
      )}
    </div>
  );
}
