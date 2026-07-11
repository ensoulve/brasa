"use client";
// Editor de niveles de precio de un producto (Sprint 9A). Se abre como panel
// expandible bajo la fila del producto en /catalogo. Cada nivel es solo
// { nombre, precio } en 9A — la cantidad-umbral (auto por cantidad) llega en 9B.
//
// El precio "normal" NO se edita aquí (vive en producto.precio, con su propia
// edición inline en la tabla): esto administra SOLO los niveles adicionales
// (medio mayoreo, mayoreo…). Guarda de UX no bloqueante: avisa si un nivel
// cuesta MÁS que el normal (permitido, pero casi siempre es un error de dedo).

import { useState, useTransition } from "react";
import { Check, X, Pencil, Trash2, Plus, TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { crearNivel, actualizarNivel, eliminarNivel } from "@/lib/catalogo/actions";
import { formatPeso, parsePeso } from "@/lib/catalogo/formato";
import type { PrecioNivel, Producto } from "@/lib/types";

interface Props {
  producto: Producto;
  onCambio: (niveles: PrecioNivel[]) => void; // reemplaza producto.niveles en el padre
  onCerrar: () => void;
}

export function NivelesEditor({ producto, onCambio, onCerrar }: Props) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  // Alta de nivel nuevo.
  const [nuevoNombre, setNuevoNombre] = useState("");
  const [nuevoPrecioStr, setNuevoPrecioStr] = useState("");

  // Edición inline de un nivel existente.
  const [editId, setEditId] = useState<string | null>(null);
  const [editNombre, setEditNombre] = useState("");
  const [editPrecioStr, setEditPrecioStr] = useState("");

  const normal = producto.precio; // precio "normal" (centavos) o null si no fijado

  function abrirEdicion(n: PrecioNivel) {
    setEditId(n.id);
    setEditNombre(n.nombre);
    setEditPrecioStr((n.precio / 100).toFixed(2));
    setError(null);
  }

  function cancelarEdicion() {
    setEditId(null);
    setEditNombre("");
    setEditPrecioStr("");
  }

  // Valida nombre + precio (centavos > 0). Devuelve null y fija el error si algo
  // no cuadra — el candado real está en la action y en el CHECK de la base;
  // esto es solo para avisar sin ida y vuelta.
  function validar(nombre: string, precioStr: string): { nombre: string; precio: number } | null {
    const nombreLimpio = nombre.trim();
    if (!nombreLimpio) { setError("El nivel necesita un nombre."); return null; }
    const precio = parsePeso(precioStr);
    if (precio == null || precio <= 0) { setError("Escribe un precio mayor a $0."); return null; }
    return { nombre: nombreLimpio, precio };
  }

  function guardarNuevo() {
    const datos = validar(nuevoNombre, nuevoPrecioStr);
    if (!datos) return;
    setError(null);
    startTransition(async () => {
      try {
        const niveles = await crearNivel(producto.id, datos);
        onCambio(niveles);
        setNuevoNombre("");
        setNuevoPrecioStr("");
      } catch (e) {
        setError(e instanceof Error ? e.message : "Error al agregar el nivel.");
      }
    });
  }

  function guardarEdicion(nivelId: string) {
    const datos = validar(editNombre, editPrecioStr);
    if (!datos) return;
    setError(null);
    startTransition(async () => {
      try {
        const niveles = await actualizarNivel(nivelId, producto.id, datos);
        onCambio(niveles);
        cancelarEdicion();
      } catch (e) {
        setError(e instanceof Error ? e.message : "Error al guardar el nivel.");
      }
    });
  }

  function borrar(nivelId: string) {
    setError(null);
    startTransition(async () => {
      try {
        const niveles = await eliminarNivel(nivelId, producto.id);
        onCambio(niveles);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Error al quitar el nivel.");
      }
    });
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLDivElement>) {
    if (e.key === "Escape") {
      e.preventDefault();
      // Si estoy editando un nivel, Esc cancela solo esa edición; si no, cierra.
      if (editId) cancelarEdicion();
      else onCerrar();
    }
  }

  // Aviso suave: el precio (centavos) del nivel supera al normal.
  function masCaroQueNormal(precioCentavos: number): boolean {
    return normal != null && precioCentavos > normal;
  }

  return (
    <div
      role="dialog"
      aria-label={`Niveles de precio de ${producto.nombre}`}
      onKeyDown={handleKeyDown}
      className="flex flex-col gap-3"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
          <span className="text-sm font-medium">Niveles de precio</span>
          <span className="mono text-[11px] text-muted-foreground">
            Normal {formatPeso(normal)}{producto.vendido_por === "peso" ? " / kg" : ""}
          </span>
        </div>
        <button
          type="button"
          onClick={onCerrar}
          aria-label="Cerrar niveles de precio"
          className="flex size-11 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent"
        >
          <X className="size-3.5" />
        </button>
      </div>

      {/* Lista de niveles existentes */}
      {producto.niveles.length === 0 ? (
        <p className="text-xs text-muted-foreground">
          Sin niveles adicionales. Agrega uno (ej. “Mayoreo”) para vender más barato al por mayor.
        </p>
      ) : (
        <ul className="flex flex-col gap-1.5">
          {producto.niveles.map((n) => {
            const editando = editId === n.id;
            const caro = masCaroQueNormal(n.precio);
            return (
              <li
                key={n.id}
                className="flex flex-wrap items-center gap-2 rounded-md border border-border bg-background px-2.5 py-2"
              >
                {editando ? (
                  <>
                    <Input
                      type="text"
                      value={editNombre}
                      onChange={(e) => setEditNombre(e.target.value)}
                      onKeyDown={(e) => e.key === "Enter" && guardarEdicion(n.id)}
                      placeholder="Nombre del nivel"
                      className="h-11 min-w-0 flex-1 text-sm"
                      autoFocus
                    />
                    <div className="relative">
                      <span className="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">$</span>
                      <Input
                        type="text"
                        inputMode="decimal"
                        value={editPrecioStr}
                        onChange={(e) => setEditPrecioStr(e.target.value)}
                        onKeyDown={(e) => e.key === "Enter" && guardarEdicion(n.id)}
                        placeholder="0.00"
                        className="h-11 w-24 pl-5 text-right font-mono text-sm"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => guardarEdicion(n.id)}
                      disabled={pending}
                      aria-label="Guardar nivel"
                      className="flex size-11 items-center justify-center rounded-md border border-border text-primary hover:bg-accent"
                    >
                      <Check className="size-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={cancelarEdicion}
                      aria-label="Cancelar edición"
                      className="flex size-11 items-center justify-center rounded-md border border-border text-muted-foreground hover:bg-accent"
                    >
                      <X className="size-3.5" />
                    </button>
                  </>
                ) : (
                  <>
                    <span className="min-w-0 flex-1 truncate text-sm">{n.nombre}</span>
                    {caro && (
                      <span
                        className="flex items-center gap-1 text-warning"
                        title="Este nivel cuesta más que el precio normal."
                      >
                        <TriangleAlert className="size-3.5" aria-label="Cuesta más que el normal" />
                      </span>
                    )}
                    <span className={cn("mono text-sm tabular-nums", caro && "text-warning")}>
                      {formatPeso(n.precio)}
                    </span>
                    <button
                      type="button"
                      onClick={() => abrirEdicion(n)}
                      aria-label={`Editar nivel ${n.nombre}`}
                      className="flex size-11 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent"
                    >
                      <Pencil className="size-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => borrar(n.id)}
                      disabled={pending}
                      aria-label={`Quitar nivel ${n.nombre}`}
                      className="flex size-11 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive"
                    >
                      <Trash2 className="size-3.5" />
                    </button>
                  </>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {/* Alta de nivel nuevo */}
      <div className="flex flex-wrap items-end gap-2 border-t border-border pt-3">
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <label className="text-xs text-muted-foreground">Nombre</label>
          <Input
            type="text"
            value={nuevoNombre}
            onChange={(e) => setNuevoNombre(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && guardarNuevo()}
            placeholder="Ej. Mayoreo"
            className="h-11 text-sm"
            autoFocus
          />
        </div>
        <div className="flex flex-col gap-1">
          <label className="text-xs text-muted-foreground">
            Precio{producto.vendido_por === "peso" ? " / kg" : ""}
          </label>
          <div className="relative">
            <span className="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">$</span>
            <Input
              type="text"
              inputMode="decimal"
              value={nuevoPrecioStr}
              onChange={(e) => setNuevoPrecioStr(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && guardarNuevo()}
              placeholder="0.00"
              className="h-11 w-28 pl-5 text-right font-mono text-sm"
            />
          </div>
        </div>
        <Button
          type="button"
          onClick={guardarNuevo}
          disabled={pending || !nuevoNombre.trim() || !nuevoPrecioStr.trim()}
          className="h-11 gap-1.5"
        >
          <Plus className="size-4" />
          Agregar
        </Button>
      </div>

      {error && (
        <p role="alert" className="text-xs text-destructive">{error}</p>
      )}
    </div>
  );
}
