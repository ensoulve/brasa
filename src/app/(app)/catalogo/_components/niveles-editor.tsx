"use client";
// Editor de niveles de precio de un producto (Sprint 9A · umbral en 9B). Se abre
// como panel expandible bajo la fila del producto en /catalogo. Cada nivel es
// { nombre, precio, cantidad_minima } — la cantidad-umbral (9B) dispara el nivel
// solo cuando la cantidad la alcanza; vacía = "solo manual".
//
// El precio "normal" NO se edita aquí (vive en producto.precio, con su propia
// edición inline en la tabla): esto administra SOLO los niveles adicionales
// (medio mayoreo, mayoreo…). Dos guardas de UX no bloqueantes: avisa si un nivel
// cuesta MÁS que el normal, y si dos niveles comparten la misma cantidad mínima
// (en automático solo uno aplicaría).

import { useMemo, useState, useTransition } from "react";
import { Check, X, Pencil, Trash2, Plus, TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { crearNivel, actualizarNivel, eliminarNivel } from "@/lib/catalogo/actions";
import { formatPeso, parsePeso, parseCantidad } from "@/lib/catalogo/formato";
import type { PrecioNivel, Producto } from "@/lib/types";
import { desenvolver, mensajeDeError } from "@/lib/acciones/resultado";

interface Props {
  producto: Producto;
  onCambio: (niveles: PrecioNivel[]) => void; // reemplaza producto.niveles en el padre
  onCerrar: () => void;
}

export function NivelesEditor({ producto, onCambio, onCerrar }: Props) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  // Unidad del umbral: piezas o kg, según cómo se venda el producto. La cantidad
  // mínima se compara con la cantidad del carrito, que está en esas mismas
  // unidades (piezas o kg) — ver el helper resolverNivelId.
  const unidad = producto.vendido_por === "peso" ? "kg" : "pz";

  // Alta de nivel nuevo.
  const [nuevoNombre, setNuevoNombre] = useState("");
  const [nuevoPrecioStr, setNuevoPrecioStr] = useState("");
  const [nuevoCantMinStr, setNuevoCantMinStr] = useState("");

  // Edición inline de un nivel existente.
  const [editId, setEditId] = useState<string | null>(null);
  const [editNombre, setEditNombre] = useState("");
  const [editPrecioStr, setEditPrecioStr] = useState("");
  const [editCantMinStr, setEditCantMinStr] = useState("");

  const normal = producto.precio; // precio "normal" (centavos) o null si no fijado

  // Umbrales (cantidad_minima) que aparecen en más de un nivel: en modo auto solo
  // uno de ellos se aplicaría, así que se avisa al dueño (no bloquea).
  const umbralesDuplicados = useMemo(() => {
    const cuenta = new Map<number, number>();
    for (const n of producto.niveles) {
      if (n.cantidad_minima != null) cuenta.set(n.cantidad_minima, (cuenta.get(n.cantidad_minima) ?? 0) + 1);
    }
    return new Set([...cuenta.entries()].filter(([, c]) => c > 1).map(([u]) => u));
  }, [producto.niveles]);

  function abrirEdicion(n: PrecioNivel) {
    setEditId(n.id);
    setEditNombre(n.nombre);
    setEditPrecioStr((n.precio / 100).toFixed(2));
    setEditCantMinStr(n.cantidad_minima != null ? String(n.cantidad_minima) : "");
    setError(null);
  }

  function cancelarEdicion() {
    setEditId(null);
    setEditNombre("");
    setEditPrecioStr("");
    setEditCantMinStr("");
  }

  // Valida nombre + precio (centavos > 0) + cantidad mínima (vacía = null, o un
  // número > 0). Devuelve null y fija el error si algo no cuadra — el candado
  // real está en la action y en el CHECK de la base; esto es solo para avisar
  // sin ida y vuelta.
  function validar(
    nombre: string,
    precioStr: string,
    cantMinStr: string,
  ): { nombre: string; precio: number; cantidad_minima: number | null } | null {
    const nombreLimpio = nombre.trim();
    if (!nombreLimpio) { setError("El nivel necesita un nombre."); return null; }
    const precio = parsePeso(precioStr);
    if (precio == null || precio <= 0) { setError("Escribe un precio mayor a $0."); return null; }
    let cantidad_minima: number | null = null;
    const cantMinLimpio = cantMinStr.trim();
    if (cantMinLimpio) {
      const n = parseCantidad(cantMinLimpio); // número > 0, o null
      if (n == null) {
        setError(`La cantidad mínima debe ser un número mayor a 0 (en ${unidad}), o dejarse vacía.`);
        return null;
      }
      cantidad_minima = n;
    }
    return { nombre: nombreLimpio, precio, cantidad_minima };
  }

  function guardarNuevo() {
    const datos = validar(nuevoNombre, nuevoPrecioStr, nuevoCantMinStr);
    if (!datos) return;
    setError(null);
    startTransition(async () => {
      try {
        const niveles = desenvolver(await crearNivel(producto.id, datos));
        onCambio(niveles);
        setNuevoNombre("");
        setNuevoPrecioStr("");
        setNuevoCantMinStr("");
      } catch (e) {
        setError(mensajeDeError(e, "Error al agregar el nivel."));
      }
    });
  }

  function guardarEdicion(nivelId: string) {
    const datos = validar(editNombre, editPrecioStr, editCantMinStr);
    if (!datos) return;
    setError(null);
    startTransition(async () => {
      try {
        const niveles = desenvolver(await actualizarNivel(nivelId, producto.id, datos));
        onCambio(niveles);
        cancelarEdicion();
      } catch (e) {
        setError(mensajeDeError(e, "Error al guardar el nivel."));
      }
    });
  }

  function borrar(nivelId: string) {
    setError(null);
    startTransition(async () => {
      try {
        const niveles = desenvolver(await eliminarNivel(nivelId, producto.id));
        onCambio(niveles);
      } catch (e) {
        setError(mensajeDeError(e, "Error al quitar el nivel."));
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
            const dup = n.cantidad_minima != null && umbralesDuplicados.has(n.cantidad_minima);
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
                      <Input
                        type="text"
                        inputMode="decimal"
                        value={editCantMinStr}
                        onChange={(e) => setEditCantMinStr(e.target.value)}
                        onKeyDown={(e) => e.key === "Enter" && guardarEdicion(n.id)}
                        placeholder="—"
                        aria-label={`Cantidad mínima (${unidad})`}
                        title={`Desde cuántas ${unidad === "kg" ? "kg" : "piezas"} aplica solo (vacío = solo manual)`}
                        className="h-11 w-16 pr-7 text-right font-mono text-sm"
                      />
                      <span className="mono pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-[11px] text-muted-foreground">{unidad}</span>
                    </div>
                    <div className="relative">
                      <span className="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">$</span>
                      <Input
                        type="text"
                        inputMode="decimal"
                        value={editPrecioStr}
                        onChange={(e) => setEditPrecioStr(e.target.value)}
                        onKeyDown={(e) => e.key === "Enter" && guardarEdicion(n.id)}
                        placeholder="0.00"
                        aria-label="Precio del nivel"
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
                    {n.cantidad_minima != null && (
                      <span
                        className={cn("mono text-[11px] tabular-nums", dup ? "text-warning" : "text-muted-foreground")}
                        title={
                          dup
                            ? "Otro nivel usa la misma cantidad mínima; en automático solo uno aplicará."
                            : `Se aplica solo desde ${n.cantidad_minima} ${unidad}`
                        }
                      >
                        {dup && <TriangleAlert className="mr-1 inline size-3 align-[-2px]" aria-label="Cantidad mínima repetida" />}
                        ≥ {n.cantidad_minima} {unidad}
                      </span>
                    )}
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
                      className="flex size-11 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-destructive/3 hover:text-destructive"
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
          <label className="text-xs text-muted-foreground">Desde ({unidad})</label>
          <div className="relative">
            <Input
              type="text"
              inputMode="decimal"
              value={nuevoCantMinStr}
              onChange={(e) => setNuevoCantMinStr(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && guardarNuevo()}
              placeholder="—"
              title={`Cantidad desde la que baja solo (vacío = solo manual con el botón por renglón)`}
              className="h-11 w-20 pr-7 text-right font-mono text-sm"
            />
            <span className="mono pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-[11px] text-muted-foreground">{unidad}</span>
          </div>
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
          className="clay-cta h-11 gap-1.5"
        >
          <Plus className="size-4" />
          Agregar
        </Button>
      </div>

      {/* Nota de ayuda para el umbral */}
      <p className="text-[11px] text-muted-foreground">
        “Desde” es opcional: si lo pones, el precio baja solo al llegar a esa cantidad. Si lo dejas vacío, el nivel solo se usa a mano con el botón de nivel en el cobro.
      </p>

      {error && (
        <p role="alert" className="text-xs text-destructive">{error}</p>
      )}
    </div>
  );
}
