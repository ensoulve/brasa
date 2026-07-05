"use client";
// Indicador + ajustes mínimos del agente de impresión local (Sprint 6 ·
// impresión, paso 4). Pastilla chica: verde "Agente conectado" (imprime
// silencioso) o gris "Impresión por navegador" (cae al fallback de hoy).
// Clic abre un panel mínimo para capturar puerto/token por dispositivo
// (localStorage) + "Probar conexión" — la UI completa de setup (autodetección,
// instalador) es un paso posterior, ver Arquitectura_de_Impresion.md §5.

import { useState } from "react";
import { Printer, X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import type { ConfigAgenteLocal } from "@/lib/impresion/agente-config";

interface Props {
  conectado: boolean | null;
  config: ConfigAgenteLocal;
  onGuardar: (config: ConfigAgenteLocal) => void;
  onProbar: () => void;
}

export function AgenteImpresionIndicador({ conectado, config, onGuardar, onProbar }: Props) {
  const [abierto, setAbierto] = useState(false);
  const [puertoStr, setPuertoStr] = useState(String(config.puerto));
  const [token, setToken] = useState(config.token);

  function abrir() {
    // Recarga los campos con la config vigente cada vez que se abre — si se
    // guardó desde otra pestaña, no queda mostrando datos viejos.
    setPuertoStr(String(config.puerto));
    setToken(config.token);
    setAbierto(true);
  }

  function guardar() {
    const puerto = Number(puertoStr);
    if (!Number.isInteger(puerto) || puerto <= 0) return;
    onGuardar({ puerto, token });
  }

  return (
    <div className="relative">
      <button
        type="button"
        onClick={abierto ? () => setAbierto(false) : abrir}
        className={cn(
          "mono flex h-11 items-center gap-1.5 rounded-full border px-3 text-[11px] transition-colors",
          conectado === true
            ? "border-success/40 bg-success/10 text-success"
            : "border-border text-muted-foreground hover:bg-accent",
        )}
        title="Ajustes de impresión"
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
              aria-label="Cerrar ajustes de impresión"
              className="flex size-8 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent"
            >
              <X className="size-3.5" />
            </button>
          </div>

          <div className="flex flex-col gap-2">
            <label className="flex flex-col gap-1 text-xs text-muted-foreground">
              Puerto
              <Input
                value={puertoStr}
                onChange={(e) => setPuertoStr(e.target.value)}
                inputMode="numeric"
                placeholder="9430"
                className="h-11 font-mono text-sm"
              />
            </label>
            <label className="flex flex-col gap-1 text-xs text-muted-foreground">
              Token
              <Input
                value={token}
                onChange={(e) => setToken(e.target.value)}
                type="password"
                autoComplete="off"
                className="h-11 font-mono text-sm"
              />
            </label>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={guardar}
                className="h-11 flex-1 rounded-md bg-primary text-xs font-medium text-primary-foreground transition-colors hover:bg-primary/90"
              >
                Guardar
              </button>
              <button
                type="button"
                onClick={onProbar}
                className="h-11 flex-1 rounded-md border border-border text-xs text-muted-foreground transition-colors hover:bg-accent"
              >
                Probar conexión
              </button>
            </div>

            <p
              className={cn(
                "mono text-[11px]",
                conectado === true
                  ? "text-success"
                  : conectado === false
                    ? "text-destructive"
                    : "text-muted-foreground",
              )}
            >
              {conectado === true
                ? "Conectado — imprime silencioso"
                : conectado === false
                  ? "Sin conexión — imprime por el navegador"
                  : "Comprobando…"}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
