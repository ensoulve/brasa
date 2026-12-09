"use client";
// Diálogo de nombre opcional al aparcar un ticket (Sprint 12). El nombre es
// puramente cosmético para la lista de "Tickets en espera" — vacío (Enter
// sin teclear nada) deja el ticket sin nombre y se muestra como "Ticket N".
// Modal real (backdrop + foco atrapado, mismo patrón que AyudaAtajos):
// mientras está abierto, el listener global de cobro-client.tsx le cede el
// teclado (flag `dialogoNombreAbierto`).

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

interface Props {
  abierto: boolean;
  onCancelar: () => void;
  onConfirmar: (nombre: string | undefined) => void;
}

const SELECTOR_FOCUSABLES =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export function DialogoAparcar({ abierto, onCancelar, onConfirmar }: Props) {
  const [nombre, setNombre] = useState("");
  const panelRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const disparadorRef = useRef<HTMLElement | null>(null);

  // Cada apertura empieza con el campo vacío. Se ajusta durante el render
  // (patrón de React para "reiniciar estado cuando cambia una prop"), no en el
  // efecto: un setState síncrono dentro del efecto pinta dos veces.
  const [abiertoPrevio, setAbiertoPrevio] = useState(abierto);
  if (abierto !== abiertoPrevio) {
    setAbiertoPrevio(abierto);
    if (abierto) setNombre("");
  }

  useEffect(() => {
    if (!abierto) return;
    disparadorRef.current = document.activeElement as HTMLElement | null;
    inputRef.current?.focus();
    return () => {
      disparadorRef.current?.focus?.();
    };
  }, [abierto]);

  if (!abierto) return null;

  function confirmar() {
    onConfirmar(nombre.trim() || undefined);
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLDivElement>) {
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      onCancelar();
      return;
    }
    if (e.key === "Enter") {
      e.preventDefault();
      e.stopPropagation();
      confirmar();
      return;
    }
    if (e.key !== "Tab") return;
    const nodos = panelRef.current?.querySelectorAll<HTMLElement>(SELECTOR_FOCUSABLES);
    if (!nodos || nodos.length === 0) return;
    const primero = nodos[0];
    const ultimo = nodos[nodos.length - 1];
    if (e.shiftKey && document.activeElement === primero) {
      e.preventDefault();
      ultimo.focus();
    } else if (!e.shiftKey && document.activeElement === ultimo) {
      e.preventDefault();
      primero.focus();
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      onClick={(e) => { if (e.target === e.currentTarget) onCancelar(); }}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label="Aparcar ticket"
        onKeyDown={handleKeyDown}
        className="flex w-full max-w-sm flex-col gap-4 rounded-xl border border-border bg-card p-5 shadow-lg"
      >
        <h2 className="font-heading text-base font-semibold">Aparcar ticket</h2>

        <div className="flex flex-col gap-1.5">
          <label htmlFor="nombre-aparcar" className="text-xs text-muted-foreground">
            Nombre del cliente (opcional)
          </label>
          <Input
            id="nombre-aparcar"
            ref={inputRef}
            type="text"
            value={nombre}
            onChange={(e) => setNombre(e.target.value)}
            placeholder='Sin nombre → "Ticket N"'
            className="h-11"
            autoComplete="off"
          />
        </div>

        <div className="flex gap-2">
          <button
            type="button"
            onClick={onCancelar}
            className="flex h-11 flex-1 items-center justify-center rounded-md border border-border text-sm text-muted-foreground transition-colors hover:bg-accent"
          >
            Cancelar
          </button>
          <Button type="button" onClick={confirmar} className="clay-cta h-11 flex-1">
            Aparcar
          </Button>
        </div>
      </div>
    </div>
  );
}
