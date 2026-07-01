"use client";
// Vista cliente del catálogo: búsqueda, tabla, edición inline de precio,
// selección múltiple para ajuste en lote y toggle activo/inactivo.
// Pantalla operativa (Sistema_de_Diseno §10): ancho casi completo, sin centrar angosto.
import { useCallback, useMemo, useState, useTransition } from "react";
import {
  Package, Plus, Search, Check, X, ChevronDown, ToggleLeft, ToggleRight,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { actualizarPrecioLote, toggleActivo, actualizarProducto } from "@/lib/catalogo/actions";
import { formatPeso, parsePeso } from "@/lib/catalogo/formato";
import { AgregarForm } from "./agregar-form";
import type { Producto } from "@/lib/types";

interface Props {
  productosIniciales: Producto[];
  esDueno: boolean;
}

const PAGINA = 50;

export function CatalogoClient({ productosIniciales, esDueno }: Props) {
  const [productos, setProductos]         = useState(productosIniciales);
  const [query, setQuery]                 = useState("");
  const [mostrarInactivos, setMostrarInactivos] = useState(false);
  const [mostrarForm, setMostrarForm]     = useState(false);
  const [seleccionados, setSeleccionados] = useState<Set<string>>(new Set());
  const [precioLoteStr, setPrecioLoteStr] = useState("");
  const [editandoId, setEditandoId]       = useState<string | null>(null);
  const [editPrecioStr, setEditPrecioStr] = useState("");
  const [pending, startTransition]        = useTransition();
  const [errorGlobal, setErrorGlobal]     = useState<string | null>(null);
  const [visibles, setVisibles]           = useState(PAGINA);

  // ---- filtro client-side (hasta ~1000 productos en el piloto) ---------------
  const filtrados = useMemo(() => {
    let lista = productos;
    if (!mostrarInactivos) lista = lista.filter((p) => p.activo);
    if (!query.trim()) return lista;
    const q = query.trim().toLowerCase();
    return lista.filter(
      (p) =>
        p.nombre.toLowerCase().includes(q) ||
        (p.marca ?? "").toLowerCase().includes(q) ||
        (p.codigo_barras ?? "").includes(q),
    );
  }, [productos, query, mostrarInactivos]);

  // Solo se renderiza esta tajada: con 200+ productos, pintar la tabla
  // completa en cada navegación (el servidor no la cachea, ver noStore() en
  // page.tsx) es el costo real — no la consulta. Reinicia al cambiar el
  // filtro para no mostrar una tabla larga "de golpe" tras una búsqueda.
  const mostrados = useMemo(() => filtrados.slice(0, visibles), [filtrados, visibles]);

  function actualizarQuery(v: string) {
    setQuery(v);
    setVisibles(PAGINA);
  }

  function actualizarMostrarInactivos(v: boolean) {
    setMostrarInactivos(v);
    setVisibles(PAGINA);
  }

  // ---- helpers de selección --------------------------------------------------
  function toggleSeleccion(id: string) {
    setSeleccionados((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  }

  function toggleTodos() {
    if (seleccionados.size === filtrados.length) {
      setSeleccionados(new Set());
    } else {
      setSeleccionados(new Set(filtrados.map((p) => p.id)));
    }
  }

  // ---- refresco local tras mutaciones ----------------------------------------
  const recargar = useCallback(() => {
    // Provoca re-render desde el servidor — la página padre tiene noStore.
    // Por ahora actualizamos el estado local directo desde las respuestas de acción.
    window.location.reload();
  }, []);

  function actualizarLocal(actualizado: Producto) {
    setProductos((prev) => prev.map((p) => (p.id === actualizado.id ? actualizado : p)));
  }

  // ---- edición inline de precio ----------------------------------------------
  function abrirEditPrecio(p: Producto) {
    setEditandoId(p.id);
    setEditPrecioStr(p.precio != null ? (p.precio / 100).toFixed(2) : "");
  }

  function cancelarEdit() {
    setEditandoId(null);
    setEditPrecioStr("");
  }

  function guardarPrecio(id: string) {
    const precio = parsePeso(editPrecioStr);
    if (precio == null) { cancelarEdit(); return; }
    setErrorGlobal(null);
    startTransition(async () => {
      try {
        const actualizado = await actualizarProducto(id, { precio });
        actualizarLocal(actualizado);
        cancelarEdit();
      } catch (e) {
        setErrorGlobal(e instanceof Error ? e.message : "Error al guardar.");
      }
    });
  }

  // ---- ajuste en lote --------------------------------------------------------
  function aplicarPrecioLote() {
    const precio = parsePeso(precioLoteStr);
    if (precio == null || seleccionados.size === 0) return;
    setErrorGlobal(null);
    startTransition(async () => {
      try {
        await actualizarPrecioLote([...seleccionados], precio);
        setProductos((prev) =>
          prev.map((p) => (seleccionados.has(p.id) ? { ...p, precio } : p)),
        );
        setSeleccionados(new Set());
        setPrecioLoteStr("");
      } catch (e) {
        setErrorGlobal(e instanceof Error ? e.message : "Error al actualizar precios.");
      }
    });
  }

  // ---- toggle activo ---------------------------------------------------------
  function handleToggleActivo(p: Producto) {
    setErrorGlobal(null);
    startTransition(async () => {
      try {
        await toggleActivo(p.id, !p.activo);
        setProductos((prev) =>
          prev.map((x) => (x.id === p.id ? { ...x, activo: !p.activo } : x)),
        );
      } catch (e) {
        setErrorGlobal(e instanceof Error ? e.message : "Error al cambiar estado.");
      }
    });
  }

  const todosMarcados = filtrados.length > 0 && seleccionados.size === filtrados.length;
  const algunoMarcado = seleccionados.size > 0;

  return (
    <>
      <style>{`
        .cat-table-wrap { overflow-x: auto; }
        .cat-th, .cat-td { white-space: nowrap; }
        .cat-col-nombre { white-space: normal; min-width: 180px; }
        @media (max-width: 639px) {
          .cat-col-marca      { display: none !important; }
          .cat-col-present    { display: none !important; }
          .cat-col-cat        { display: none !important; }
          .cat-col-codigo     { display: none !important; }
        }
      `}</style>

      {/* Formulario de alta */}
      {mostrarForm && (
        <div className="mb-4">
          <AgregarForm
            onClose={() => setMostrarForm(false)}
            onCreado={() => recargar()}
          />
        </div>
      )}

      {/* Barra de herramientas */}
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <div className="relative flex-1" style={{ minWidth: "200px" }}>
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            type="search"
            placeholder="Buscar por nombre, marca o código…"
            value={query}
            onChange={(e) => actualizarQuery(e.target.value)}
            className="h-11 pl-9"
          />
        </div>

        {esDueno && (
          <label className="flex h-11 cursor-pointer items-center gap-2 rounded-md border border-border px-3 text-sm select-none">
            <input
              type="checkbox"
              checked={mostrarInactivos}
              onChange={(e) => actualizarMostrarInactivos(e.target.checked)}
              className="size-4 accent-primary"
            />
            Mostrar inactivos
          </label>
        )}

        {!mostrarForm && (
          <Button
            onClick={() => setMostrarForm(true)}
            className="h-11 gap-2"
          >
            <Plus className="size-4" />
            Agregar producto
          </Button>
        )}
      </div>

      {/* Barra de acciones en lote */}
      {algunoMarcado && esDueno && (
        <div className="mb-3 flex flex-wrap items-center gap-3 rounded-lg border border-border bg-accent/50 px-4 py-2.5">
          <span className="mono text-[11px] text-muted-foreground">
            {seleccionados.size} seleccionado{seleccionados.size !== 1 ? "s" : ""}
          </span>
          <div className="flex items-center gap-2">
            <div className="relative">
              <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground text-sm">$</span>
              <Input
                type="text"
                inputMode="decimal"
                placeholder="Nuevo precio"
                value={precioLoteStr}
                onChange={(e) => setPrecioLoteStr(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && aplicarPrecioLote()}
                className="h-9 w-36 pl-7 font-mono text-sm"
              />
            </div>
            <Button
              size="sm"
              onClick={aplicarPrecioLote}
              disabled={pending || !precioLoteStr}
              className="h-9"
            >
              Aplicar precio
            </Button>
          </div>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => setSeleccionados(new Set())}
            className="h-9 gap-1.5 text-muted-foreground"
          >
            <X className="size-3.5" />
            Deseleccionar
          </Button>
        </div>
      )}

      {errorGlobal && (
        <div role="alert" className="mb-3 rounded-md border border-destructive/30 bg-destructive/5 px-4 py-2 text-sm text-destructive">
          {errorGlobal}
        </div>
      )}

      {/* Tabla */}
      <div className="cat-table-wrap rounded-xl border border-border bg-card">
        {filtrados.length === 0 ? (
          <div className="flex flex-col items-center gap-3 py-16 text-center">
            <div className="flex size-12 items-center justify-center rounded-full border border-border text-muted-foreground">
              <Package className="size-6" />
            </div>
            <p className="text-sm text-muted-foreground">
              {query ? "Sin resultados para esa búsqueda." : "El catálogo está vacío."}
            </p>
            {!mostrarForm && (
              <Button variant="outline" onClick={() => setMostrarForm(true)} className="h-10 gap-2">
                <Plus className="size-4" />
                Agregar primer producto
              </Button>
            )}
          </div>
        ) : (
          <table className="w-full text-sm" style={{ borderCollapse: "collapse" }}>
            <thead>
              <tr className="border-b border-border">
                {esDueno && (
                  <th className="cat-th w-10 px-3 py-2.5">
                    <input
                      type="checkbox"
                      checked={todosMarcados}
                      onChange={toggleTodos}
                      className="size-4 accent-primary"
                      aria-label="Seleccionar todos"
                    />
                  </th>
                )}
                <th className="cat-th cat-col-codigo px-3 py-2.5 text-left font-medium text-muted-foreground">
                  Código
                </th>
                <th className="cat-th cat-col-nombre px-3 py-2.5 text-left font-medium text-muted-foreground">
                  Nombre
                </th>
                <th className="cat-th cat-col-marca px-3 py-2.5 text-left font-medium text-muted-foreground">
                  Marca
                </th>
                <th className="cat-th cat-col-present px-3 py-2.5 text-left font-medium text-muted-foreground">
                  Presentación
                </th>
                <th className="cat-th cat-col-cat px-3 py-2.5 text-left font-medium text-muted-foreground">
                  Categoría
                </th>
                <th className="cat-th px-3 py-2.5 text-right font-medium text-muted-foreground">
                  Precio
                </th>
                {esDueno && (
                  <th className="cat-th w-24 px-3 py-2.5 text-center font-medium text-muted-foreground">
                    Estado
                  </th>
                )}
              </tr>
            </thead>
            <tbody>
              {mostrados.map((p, i) => {
                const editando = editandoId === p.id;
                return (
                  <tr
                    key={p.id}
                    className={[
                      "border-b border-border last:border-0",
                      !p.activo ? "opacity-50" : "",
                      seleccionados.has(p.id) ? "bg-accent/40" : i % 2 === 1 ? "bg-muted/30" : "",
                    ].join(" ")}
                  >
                    {esDueno && (
                      <td className="cat-td px-3 py-2.5">
                        <input
                          type="checkbox"
                          checked={seleccionados.has(p.id)}
                          onChange={() => toggleSeleccion(p.id)}
                          className="size-4 accent-primary"
                          aria-label={`Seleccionar ${p.nombre}`}
                        />
                      </td>
                    )}
                    {/* Código */}
                    <td className="cat-td cat-col-codigo px-3 py-2.5">
                      <span className="mono text-[11px] text-muted-foreground">
                        {p.codigo_barras ?? "—"}
                      </span>
                    </td>
                    {/* Nombre */}
                    <td className="cat-td cat-col-nombre px-3 py-2.5 font-medium">
                      {p.nombre}
                    </td>
                    {/* Marca */}
                    <td className="cat-td cat-col-marca px-3 py-2.5 text-muted-foreground">
                      {p.marca ?? "—"}
                    </td>
                    {/* Presentación */}
                    <td className="cat-td cat-col-present px-3 py-2.5 text-muted-foreground">
                      {p.presentacion ?? "—"}
                    </td>
                    {/* Categoría */}
                    <td className="cat-td cat-col-cat px-3 py-2.5">
                      <span className="mono rounded border border-border px-1.5 py-0.5 text-[10px] text-muted-foreground">
                        {p.categoria ?? "abarrote"}
                      </span>
                    </td>
                    {/* Precio — editable inline */}
                    <td className="cat-td px-3 py-2 text-right">
                      {editando ? (
                        <div className="flex items-center justify-end gap-1">
                          <div className="relative">
                            <span className="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 text-muted-foreground text-xs">$</span>
                            <Input
                              type="text"
                              inputMode="decimal"
                              value={editPrecioStr}
                              onChange={(e) => setEditPrecioStr(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === "Enter") guardarPrecio(p.id);
                                if (e.key === "Escape") cancelarEdit();
                              }}
                              className="h-8 w-24 pl-5 text-right font-mono text-xs"
                              autoFocus
                            />
                          </div>
                          <button
                            onClick={() => guardarPrecio(p.id)}
                            disabled={pending}
                            aria-label="Confirmar precio"
                            className="flex size-8 items-center justify-center rounded-md border border-border text-primary hover:bg-accent"
                          >
                            <Check className="size-3.5" />
                          </button>
                          <button
                            onClick={cancelarEdit}
                            aria-label="Cancelar edición"
                            className="flex size-8 items-center justify-center rounded-md border border-border text-muted-foreground hover:bg-accent"
                          >
                            <X className="size-3.5" />
                          </button>
                        </div>
                      ) : (
                        <button
                          onClick={() => abrirEditPrecio(p)}
                          title="Clic para editar el precio"
                          className="mono rounded px-2 py-1 text-sm font-medium tabular-nums transition-colors hover:bg-accent"
                        >
                          {p.precio != null ? formatPeso(p.precio) : (
                            <span className="text-muted-foreground">Sin precio</span>
                          )}
                        </button>
                      )}
                    </td>
                    {/* Toggle activo (solo dueño) */}
                    {esDueno && (
                      <td className="cat-td px-3 py-2.5 text-center">
                        <button
                          onClick={() => handleToggleActivo(p)}
                          disabled={pending}
                          aria-label={p.activo ? "Desactivar producto" : "Activar producto"}
                          title={p.activo ? "Marcar como inactivo" : "Reactivar"}
                          className="inline-flex items-center justify-center rounded-md p-1.5 transition-colors hover:bg-accent"
                        >
                          {p.activo ? (
                            <ToggleRight className="size-5 text-primary" />
                          ) : (
                            <ToggleLeft className="size-5 text-muted-foreground" />
                          )}
                        </button>
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      {/* Mostrar más */}
      {filtrados.length > mostrados.length && (
        <div className="mt-3 flex justify-center">
          <Button
            variant="outline"
            onClick={() => setVisibles((v) => v + PAGINA)}
            className="h-10"
          >
            Mostrar más ({filtrados.length - mostrados.length} restantes)
          </Button>
        </div>
      )}

      {/* Conteo */}
      <div className="mt-2 text-right">
        <span className="mono text-[11px] text-muted-foreground">
          {mostrados.length === filtrados.length
            ? `${filtrados.length} producto${filtrados.length !== 1 ? "s" : ""}`
            : `${mostrados.length} de ${filtrados.length} productos`}
          {query ? ` — resultado${filtrados.length !== 1 ? "s" : ""} para "${query}"` : ""}
        </span>
      </div>
    </>
  );
}
