"use client";
// Teclado numérico táctil (Sprint 20 · Parte A1) — usado para capturar/entrar
// el PIN local, tanto en /pin (configurarlo) como en /login (desbloquear
// offline). Botones ≥44px (AGENTS.md) y foco visible nativo (son <button>).

import { Delete } from "lucide-react";
import { cn } from "@/lib/utils";

const TECLAS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "", "0", "borrar"] as const;

interface Props {
  onDigito: (d: string) => void;
  onBorrar: () => void;
  disabled?: boolean;
}

export function NumericKeypad({ onDigito, onBorrar, disabled }: Props) {
  return (
    <div className="grid grid-cols-3 gap-2">
      {TECLAS.map((t, i) => {
        if (t === "") return <div key={i} aria-hidden="true" />;
        if (t === "borrar") {
          return (
            <button
              key={i}
              type="button"
              onClick={onBorrar}
              disabled={disabled}
              aria-label="Borrar dígito"
              className="flex h-14 items-center justify-center rounded-lg border border-border text-foreground transition-colors hover:bg-accent disabled:opacity-50"
            >
              <Delete className="size-5" />
            </button>
          );
        }
        return (
          <button
            key={i}
            type="button"
            onClick={() => onDigito(t)}
            disabled={disabled}
            className="font-heading flex h-14 items-center justify-center rounded-lg border border-border text-xl font-semibold text-foreground transition-colors hover:bg-accent disabled:opacity-50"
          >
            {t}
          </button>
        );
      })}
    </div>
  );
}

// Puntos de progreso (PIN enmascarado) — nunca muestra el dígito, solo cuántos
// se han tecleado.
export function PinDots({ valor, max = 6 }: { valor: string; max?: number }) {
  return (
    <div className="flex items-center justify-center gap-2" aria-hidden="true">
      {Array.from({ length: max }).map((_, i) => (
        <span
          key={i}
          className={cn(
            "size-3 rounded-full border border-border transition-colors",
            i < valor.length && "border-primary bg-primary",
          )}
        />
      ))}
    </div>
  );
}
