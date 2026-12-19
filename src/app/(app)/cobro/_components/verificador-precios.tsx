"use client";
// Modal "Consultar precio" (Sprint 14, Parte B) — paridad con el
// "Verificador de precios" de Eleventa: consulta el precio de un producto
// SIN agregarlo a la venta. 100% lectura — busca sobre el mismo catálogo ya
// cargado en la pantalla (el mismo array que usa el buscador principal, sin
// pedirlo de nuevo al servidor), muestra el precio de mayoreo si el producto
// tiene niveles (Sprint 9A), y de ahí puede agregarse a la venta (mismo
// camino que buscar+Enter) o cerrarse sin tocar nada.
//
// Buscador con CampoBusqueda (contenteditable) — mismo componente que ya
// resolvió el problema de gestores de contraseñas en /cobro, no un <input>
// nativo nuevo. Modal real (backdrop + foco atrapado), mismo patrón que
// DialogoAparcar/ProductoLibre.

import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatPeso } from "@/lib/catalogo/formato";
import { cn } from "@/lib/utils";
import { CampoBusqueda, type CampoBusquedaHandle } from "./campo-busqueda";
import type { Producto } from "@/lib/types";

interface Props {
  abierto: boolean;
  productos: Producto[];
  onCerrar: () => void;
  onAgregar: (producto: Producto) => void;
}

const SELECTOR_FOCUSABLES =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
const MAX_RESULTADOS = 8;

export function VerificadorPrecios({ abierto, productos, onCerrar, onAgregar }: Props) {
  const [query, setQuery] = useState("");
  const [resaltado, setResaltado] = useState(0);
  const [seleccionado, setSeleccionado] = useState<Producto | null>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const buscadorRef = useRef<CampoBusquedaHandle>(null);
  const volverBtnRef = useRef<HTMLButtonElement>(null);
  const disparadorRef = useRef<HTMLElement | null>(null);

  // Cada apertura empieza con la búsqueda vacía. Se ajusta durante el render
  // (patrón de React para "reiniciar estado cuando cambia una prop"), no en el
  // efecto: un setState síncrono dentro del efecto pinta dos veces.
  const [abiertoPrevio, setAbiertoPrevio] = useState(abierto);
  if (abierto !== abiertoPrevio) {
    setAbiertoPrevio(abierto);
    if (abierto) {
      setQuery("");
      setResaltado(0);
      setSeleccionado(null);
    }
  }

  useEffect(() => {
    if (!abierto) return;
    disparadorRef.current = document.activeElement as HTMLElement | null;
    buscadorRef.current?.focus();
    return () => {
      disparadorRef.current?.focus?.();
    };
  }, [abierto]);

  // Al elegir un resultado (clic o Enter) la vista cambia a "detalle" dentro
  // del mismo modal — sin esto, ningún elemento queda enfocado ahí (el botón
  // de la lista que se clicó/tecleó desaparece del DOM) y el foco cae al
  // <body>: Tab/Esc dejarían de pasar por el trap de este modal, porque
  // handleKeyDown está en el panel, no en document. Se enfoca "Buscar otro"
  // (siempre habilitado, a diferencia de "Agregar a la venta" cuando el
  // producto no tiene precio) — es además el primer control de la vista.
  useEffect(() => {
    if (seleccionado) volverBtnRef.current?.focus();
  }, [seleccionado]);

  const resultados = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    return productos
      .filter((p) => p.activo && (
        p.nombre.toLowerCase().includes(q) ||
        (p.marca ?? "").toLowerCase().includes(q) ||
        (p.codigo_barras ?? "").includes(q)
      ))
      .slice(0, MAX_RESULTADOS);
  }, [productos, query]);

  if (!abierto) return null;

  function handleKeyDown(e: React.KeyboardEvent<HTMLDivElement>) {
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      if (seleccionado) {
        setSeleccionado(null);
        buscadorRef.current?.focus();
      } else {
        onCerrar();
      }
      return;
    }
    if (e.key === "Tab") {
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
  }

  function handleBuscadorKeyDown(e: React.KeyboardEvent<HTMLDivElement>) {
    if (seleccionado || resultados.length === 0) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setResaltado((r) => Math.min(r + 1, resultados.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setResaltado((r) => Math.max(r - 1, 0));
    } else if (e.key === "Enter") {
      e.preventDefault();
      setSeleccionado(resultados[resaltado] ?? null);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      onClick={(e) => { if (e.target === e.currentTarget) onCerrar(); }}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label="Consultar precio"
        onKeyDown={handleKeyDown}
        className="flex w-full max-w-sm flex-col gap-4 rounded-xl border border-border bg-card p-5 shadow-lg"
      >
        <h2 className="font-heading text-base font-semibold">Consultar precio</h2>

        {!seleccionado && (
          <>
            <CampoBusqueda
              ref={buscadorRef}
              value={query}
              onValueChange={(v) => { setQuery(v); setResaltado(0); }}
              onKeyDown={handleBuscadorKeyDown}
              placeholder="Busca por nombre, marca o código…"
              className="h-11"
            />

            {query.trim() && resultados.length === 0 && (
              <p className="text-xs text-muted-foreground">Sin resultados.</p>
            )}

            {resultados.length > 0 && (
              <div role="listbox" aria-label="Resultados" className="flex flex-col gap-1">
                {resultados.map((p, i) => (
                  <button
                    key={p.id}
                    type="button"
                    role="option"
                    aria-selected={i === resaltado}
                    onMouseEnter={() => setResaltado(i)}
                    onClick={() => setSeleccionado(p)}
                    className={cn(
                      "flex h-11 w-full items-center justify-between gap-3 rounded-md px-3 text-left text-sm transition-colors",
                      i === resaltado ? "bg-accent" : "hover:bg-accent",
                    )}
                  >
                    <span className="truncate">{p.nombre}</span>
                    <span className="etiqueta shrink-0 text-xs tabular-nums text-muted-foreground">
                      {p.precio != null ? formatPeso(p.precio) : "Sin precio"}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </>
        )}

        {seleccionado && (
          <div className="flex flex-col gap-3">
            <button
              ref={volverBtnRef}
              type="button"
              onClick={() => { setSeleccionado(null); buscadorRef.current?.focus(); }}
              className="flex items-center gap-1.5 self-start text-xs text-muted-foreground transition-colors hover:text-foreground"
            >
              <ArrowLeft className="size-3.5" /> Buscar otro
            </button>

            <div className="superficie-bloque rounded-lg bg-accent px-4 py-3">
              <p className="font-medium">{seleccionado.nombre}</p>
              <p className="etiqueta mt-1 text-2xl font-semibold tabular-nums">
                {seleccionado.precio != null ? formatPeso(seleccionado.precio) : "Sin precio"}
              </p>
            </div>

            {seleccionado.niveles.length > 0 && (
              <div className="flex flex-col gap-1 rounded-lg border border-border px-3 py-2">
                {seleccionado.niveles.map((n) => (
                  <div key={n.id} className="flex items-center justify-between text-sm">
                    <span className="text-muted-foreground">{n.nombre}</span>
                    <span className="etiqueta tabular-nums">{formatPeso(n.precio)}</span>
                  </div>
                ))}
              </div>
            )}

            <div className="flex gap-2">
              <button
                type="button"
                onClick={onCerrar}
                className="flex h-11 flex-1 items-center justify-center rounded-md border border-border text-sm text-muted-foreground transition-colors hover:bg-accent"
              >
                Cerrar
              </button>
              <Button
                type="button"
                onClick={() => { onAgregar(seleccionado); onCerrar(); }}
                disabled={seleccionado.precio == null}
                className="h-11 flex-1"
              >
                Agregar a la venta
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
