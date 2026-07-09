"use client";
// Overlay de ayuda de atajos (auditoría 8-jul): "?" muestra la chuleta
// completa de teclas activas en /cobro, agrupada por contexto. Único modal
// de verdad de la app — con backdrop y foco atrapado (a diferencia de los
// paneles inline tipo AgregarForm/Ajustar inventario, que son "non-modal
// dialog" porque no bloquean el resto de la pantalla, ver su comentario).
// Este SÍ la bloquea (backdrop + aria-modal), así que necesita el trap real.
//
// Contenido leído de GRUPOS_AYUDA (src/lib/cobro/atajos.ts) — fuente única:
// agregar/editar un atajo ahí lo refleja aquí solo, sin tocar este archivo.

import { useEffect, useRef } from "react";
import { X } from "lucide-react";
import { KeyHint } from "@/components/ui/key-hint";
import { GRUPOS_AYUDA } from "@/lib/cobro/atajos";

interface Props {
  abierto: boolean;
  onClose: () => void;
}

const SELECTOR_FOCUSABLES =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export function AyudaAtajos({ abierto, onClose }: Props) {
  const panelRef = useRef<HTMLDivElement>(null);
  const cerrarBtnRef = useRef<HTMLButtonElement>(null);
  // A quién regresarle el foco al cerrar: lo que tuviera el foco justo antes
  // de abrir (no siempre el mismo elemento — "?" es global, se puede abrir
  // desde el buscador, un renglón del carrito, un botón de forma de pago…).
  const disparadorRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!abierto) return;
    disparadorRef.current = document.activeElement as HTMLElement | null;
    cerrarBtnRef.current?.focus();
    return () => {
      disparadorRef.current?.focus?.();
    };
  }, [abierto]);

  if (!abierto) return null;

  // Foco atrapado: Tab/Shift+Tab ciclan solo entre los elementos enfocables
  // DENTRO del panel — el resto de la app queda fuera del alcance del
  // teclado mientras esto está abierto (aria-modal="true" + backdrop).
  function handleKeyDown(e: React.KeyboardEvent<HTMLDivElement>) {
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      onClose();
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
        aria-label="Atajos de teclado"
        onKeyDown={handleKeyDown}
        className="flex max-h-[85vh] w-full max-w-md flex-col rounded-xl border border-border bg-card shadow-lg"
      >
        <div className="flex items-center justify-between border-b border-border px-5 py-3.5">
          <h2 className="font-heading text-base font-semibold">Atajos de teclado</h2>
          <button
            ref={cerrarBtnRef}
            type="button"
            onClick={onClose}
            aria-label="Cerrar ayuda"
            className="flex size-11 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
          >
            <X className="size-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4">
          <div className="flex flex-col gap-5">
            {GRUPOS_AYUDA.map((grupo) => (
              <div key={grupo.titulo} className="flex flex-col gap-2">
                <h3 className="mono text-[11px] font-medium tracking-wider text-muted-foreground uppercase">
                  {grupo.titulo}
                </h3>
                <ul className="flex flex-col gap-1.5">
                  {grupo.atajos.map((a) => (
                    <li key={a.descripcion} className="flex items-center justify-between gap-3 text-sm">
                      <span className="text-foreground">{a.descripcion}</span>
                      <KeyHint>{a.label}</KeyHint>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-1.5 border-t border-border px-5 py-3 mono text-[11px] text-muted-foreground">
          <KeyHint>Esc</KeyHint>cierra esta ayuda
        </div>
      </div>
    </div>
  );
}
