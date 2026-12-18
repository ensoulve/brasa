"use client";
// Modal de "Tickets en espera" (Sprint 12: ventas en espera / varios tickets).
// Mismo patrón de foco atrapado que AyudaAtajos (backdrop + aria-modal,
// Tab/Shift+Tab ciclan solo aquí dentro, Esc cierra) — mientras está abierto,
// el listener global de cobro-client.tsx le cede el teclado por completo
// (flag `modalEsperaAbierto` ahí).
//
// Navegación con foco NATIVO real (mismo patrón roving-tabindex que las
// sugerencias de producto/cliente): ↑/↓ mueven el foco entre renglones,
// Enter activa el <button> enfocado (comportamiento nativo, no hace falta
// interceptarlo aparte).

import { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { KeyHint } from "@/components/ui/key-hint";
import { cn } from "@/lib/utils";
import { ATAJOS_COBRO } from "@/lib/cobro/atajos";
import { formatPeso } from "@/lib/catalogo/formato";
import type { TicketEnEspera } from "@/lib/offline/en-espera";
import { precioUnitAplicado } from "./cobro-client";

interface Props {
  abierto: boolean;
  tickets: TicketEnEspera[];
  onClose: () => void;
  onElegir: (t: TicketEnEspera) => void;
}

const SELECTOR_FOCUSABLES =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

function totalDeTicket(t: TicketEnEspera): number {
  return t.carrito.reduce((acc, l) => acc + precioUnitAplicado(l) * l.cantidad, 0);
}

function piezasDeTicket(t: TicketEnEspera): number {
  return t.carrito.reduce((acc, l) => acc + l.cantidad, 0);
}

export function TicketsEnEspera({ abierto, tickets, onClose, onElegir }: Props) {
  const panelRef = useRef<HTMLDivElement>(null);
  const cerrarBtnRef = useRef<HTMLButtonElement>(null);
  const filaRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const disparadorRef = useRef<HTMLElement | null>(null);
  const [resaltado, setResaltado] = useState(0);

  // Cada apertura resalta el primer ticket. Se ajusta durante el render
  // (patrón de React para "reiniciar estado cuando cambia una prop"), no en el
  // efecto: un setState síncrono dentro del efecto pinta dos veces.
  const [abiertoPrevio, setAbiertoPrevio] = useState(abierto);
  if (abierto !== abiertoPrevio) {
    setAbiertoPrevio(abierto);
    if (abierto) setResaltado(0);
  }

  useEffect(() => {
    if (!abierto) return;
    disparadorRef.current = document.activeElement as HTMLElement | null;
    (filaRefs.current[0] ?? cerrarBtnRef.current)?.focus();
    return () => {
      disparadorRef.current?.focus?.();
    };
  }, [abierto]);

  if (!abierto) return null;

  function handleKeyDown(e: React.KeyboardEvent<HTMLDivElement>) {
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      onClose();
      return;
    }
    if (e.key === "ArrowDown" && tickets.length > 0) {
      e.preventDefault();
      const next = (resaltado + 1) % tickets.length;
      setResaltado(next);
      filaRefs.current[next]?.focus();
      return;
    }
    if (e.key === "ArrowUp" && tickets.length > 0) {
      e.preventDefault();
      const next = (resaltado - 1 + tickets.length) % tickets.length;
      setResaltado(next);
      filaRefs.current[next]?.focus();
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
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label="Tickets en espera"
        onKeyDown={handleKeyDown}
        className="flex max-h-[85vh] w-full max-w-md flex-col rounded-xl border border-border bg-card shadow-lg"
      >
        <div className="flex items-center justify-between border-b border-border px-5 py-3.5">
          <h2 className="font-heading text-base font-semibold">Tickets en espera</h2>
          <button
            ref={cerrarBtnRef}
            type="button"
            onClick={onClose}
            aria-label="Cerrar tickets en espera"
            className="flex size-11 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
          >
            <X className="size-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-2">
          {tickets.length === 0 ? (
            <p className="px-3 py-6 text-center text-sm text-muted-foreground">
              No hay tickets en espera.
            </p>
          ) : (
            <ul className="flex flex-col gap-1" role="listbox" aria-label="Tickets en espera">
              {tickets.map((t, i) => {
                const piezas = piezasDeTicket(t);
                return (
                  <li key={t.id}>
                    <button
                      ref={(el) => { filaRefs.current[i] = el; }}
                      type="button"
                      role="option"
                      aria-selected={i === resaltado}
                      onMouseEnter={() => setResaltado(i)}
                      onFocus={() => setResaltado(i)}
                      onClick={() => onElegir(t)}
                      className={cn(
                        "flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2.5 text-left text-sm transition-colors focus-visible:ring-3 focus-visible:ring-ring/50",
                        i === resaltado ? "bg-accent" : "hover:bg-accent",
                      )}
                    >
                      <span className="flex min-w-0 flex-col">
                        <span className="truncate font-medium">{t.nombre ?? `Ticket ${t.numero}`}</span>
                        <span className="etiqueta text-xs text-muted-foreground">
                          {piezas} pieza{piezas !== 1 ? "s" : ""}
                        </span>
                      </span>
                      <span className="etiqueta shrink-0 text-sm tabular-nums">{formatPeso(totalDeTicket(t))}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <div className="flex items-center gap-3 border-t border-border px-5 py-3 etiqueta text-xs text-muted-foreground">
          <span className="flex items-center gap-1"><KeyHint>{ATAJOS_COBRO.sugerenciaMover.label}</KeyHint>mover</span>
          <span className="flex items-center gap-1"><KeyHint>{ATAJOS_COBRO.sugerenciaElegir.label}</KeyHint>recuperar</span>
          <span className="flex items-center gap-1"><KeyHint>{ATAJOS_COBRO.sugerenciaCerrar.label}</KeyHint>cerrar</span>
        </div>
      </div>
    </div>
  );
}
