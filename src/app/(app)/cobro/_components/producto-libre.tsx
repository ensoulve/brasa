"use client";
// Modal "Producto libre" (Sprint 14, Parte A) — paridad con el "Art. común"
// de Eleventa: un artículo de bajo valor/rotación (chicles, dulces) que no
// vale la pena registrar en catálogo. Descripción + cantidad + precio los
// captura el cajero aquí; crear_venta() los acepta como excepción explícita
// y acotada al candado del dinero ("generico": true — ver src/lib/cobro/actions.ts
// y la migración 20260727000001_producto_comun.sql). Sin inventario: no se
// da de alta ni se surte, como Eleventa.
//
// Modal real (backdrop + foco atrapado), mismo patrón que DialogoAparcar/
// AyudaAtajos. La descripción usa CampoBusqueda (contenteditable), no
// <input>, por la misma razón que el buscador principal: cualquier campo de
// texto de identidad puede disparar el popover de gestores de contraseñas
// (fix 18-jul, generalizado a toda la pantalla). Cantidad/precio se quedan
// como <input> normal, igual que MoneyInput — el heurístico de Apple apunta
// a campos de identidad/contacto, no a números.

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { MoneyInput } from "@/components/ui/money-input";
import { ErrorBanner } from "@/components/ui/error-banner";
import { parsePeso } from "@/lib/catalogo/formato";
import { CampoBusqueda, type CampoBusquedaHandle } from "./campo-busqueda";

const DESCRIPCION_MAX = 60;

interface Props {
  abierto: boolean;
  onCancelar: () => void;
  onConfirmar: (descripcion: string, precioUnitario: number, cantidad: number) => void;
}

const SELECTOR_FOCUSABLES =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export function ProductoLibre({ abierto, onCancelar, onConfirmar }: Props) {
  const [descripcion, setDescripcion] = useState("");
  const [cantidadStr, setCantidadStr] = useState("1");
  const [precioStr, setPrecioStr] = useState("");
  const [error, setError] = useState<string | null>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const descripcionRef = useRef<CampoBusquedaHandle>(null);
  const disparadorRef = useRef<HTMLElement | null>(null);

  // Cada apertura empieza con el formulario limpio. Se ajusta durante el
  // render (patrón de React para "reiniciar estado cuando cambia una prop"),
  // no en el efecto: un setState síncrono dentro del efecto pinta dos veces.
  const [abiertoPrevio, setAbiertoPrevio] = useState(abierto);
  if (abierto !== abiertoPrevio) {
    setAbiertoPrevio(abierto);
    if (abierto) {
      setDescripcion("");
      setCantidadStr("1");
      setPrecioStr("");
      setError(null);
    }
  }

  useEffect(() => {
    if (!abierto) return;
    disparadorRef.current = document.activeElement as HTMLElement | null;
    descripcionRef.current?.focus();
    return () => {
      disparadorRef.current?.focus?.();
    };
  }, [abierto]);

  if (!abierto) return null;

  function confirmar() {
    const desc = descripcion.trim();
    if (!desc) {
      setError("Falta la descripción del producto.");
      return;
    }
    if (desc.length > DESCRIPCION_MAX) {
      setError(`La descripción no puede pasar de ${DESCRIPCION_MAX} caracteres.`);
      return;
    }
    const precio = precioStr ? parsePeso(precioStr) : null;
    if (precio == null || precio <= 0) {
      setError("Falta un precio válido.");
      return;
    }
    if (precio > 99_999_900) {
      setError("El precio no puede pasar de $999,999.00.");
      return;
    }
    const cantidad = parseInt(cantidadStr, 10);
    if (!Number.isFinite(cantidad) || cantidad <= 0) {
      setError("La cantidad debe ser mayor a cero.");
      return;
    }
    onConfirmar(desc, precio, cantidad);
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLDivElement>) {
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      onCancelar();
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
        aria-label="Producto libre"
        onKeyDown={handleKeyDown}
        className="flex w-full max-w-sm flex-col gap-4 rounded-xl border border-border bg-card p-5 shadow-lg"
      >
        <h2 className="font-heading text-base font-semibold">Producto libre</h2>
        <p className="text-xs text-muted-foreground">
          Para artículos que no están en el catálogo (chicles, dulces…). No se descuenta existencia.
        </p>

        <div className="flex flex-col gap-1.5">
          <label htmlFor="pl-descripcion" className="text-xs text-muted-foreground">
            Descripción
          </label>
          <CampoBusqueda
            ref={descripcionRef}
            id="pl-descripcion"
            role="textbox"
            value={descripcion}
            onValueChange={setDescripcion}
            onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); confirmar(); } }}
            placeholder="Ej. Chicle suelto"
            className="h-11"
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="pl-cantidad" className="text-xs text-muted-foreground">
              Cantidad
            </label>
            <Input
              id="pl-cantidad"
              type="text"
              inputMode="numeric"
              value={cantidadStr}
              onChange={(e) => setCantidadStr(e.target.value.replace(/[^\d]/g, ""))}
              onKeyDown={(e) => { if (e.key === "Enter") confirmar(); }}
              className="h-11 font-mono"
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="pl-precio" className="text-xs text-muted-foreground">
              Precio unitario
            </label>
            <MoneyInput id="pl-precio" value={precioStr} onChange={setPrecioStr} onEnter={confirmar} />
          </div>
        </div>

        {error && <ErrorBanner>{error}</ErrorBanner>}

        <div className="flex gap-2">
          <button
            type="button"
            onClick={onCancelar}
            className="flex h-11 flex-1 items-center justify-center rounded-md border border-border text-sm text-muted-foreground transition-colors hover:bg-accent"
          >
            Cancelar
          </button>
          <Button type="button" onClick={confirmar} className="clay-cta h-11 flex-1">
            Agregar
          </Button>
        </div>
      </div>
    </div>
  );
}
