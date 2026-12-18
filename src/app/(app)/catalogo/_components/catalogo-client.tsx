"use client";
// Vista cliente del catálogo: búsqueda, tabla, edición inline de precio,
// selección múltiple para ajuste en lote y toggle activo/inactivo.
// Pantalla operativa (Sistema_de_Diseno §10): ancho casi completo, sin centrar angosto.
import { Fragment, useMemo, useRef, useState, useTransition } from "react";
import {
  Package, Plus, Search, Check, X, ToggleLeft, ToggleRight, TriangleAlert, Boxes, Tags,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { EstadoVacio } from "@/components/ui/estado-vacio";
import { Input } from "@/components/ui/input";
import { KeyHint } from "@/components/ui/key-hint";
import { cn } from "@/lib/utils";
import { actualizarPrecioLote, toggleActivo, cambiarActivoLote, actualizarProducto } from "@/lib/catalogo/actions";
import { ajustarInventario, type TipoAjusteInventario } from "@/lib/inventario/actions";
import { formatPeso, parseCantidad, parsePeso, parseUmbral } from "@/lib/catalogo/formato";
import { AgregarForm } from "./agregar-form";
import { NivelesEditor } from "./niveles-editor";
import type { PrecioNivel, Producto } from "@/lib/types";
import { desenvolver, mensajeDeError } from "@/lib/acciones/resultado";

const TIPOS_AJUSTE: { value: TipoAjusteInventario; label: string }[] = [
  { value: "entrada", label: "Entrada" },
  { value: "merma",   label: "Merma" },
  { value: "ajuste",  label: "Ajuste" },
];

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

  // ---- ajuste de inventario (Sprint 5, solo dueño-admin) ----------------------
  const [editandoInvId, setEditandoInvId]         = useState<string | null>(null);
  const [stockMinimoStr, setStockMinimoStr]       = useState("");
  const [ajusteTipo, setAjusteTipo]               = useState<TipoAjusteInventario>("entrada");
  const [ajusteCantidadStr, setAjusteCantidadStr] = useState("");
  const [ajusteMotivo, setAjusteMotivo]           = useState("");

  // ---- niveles de precio (Sprint 9A) — editable solo por el dueño (como el
  // precio); qué fila tiene el panel de niveles abierto. Foco vuelve al botón
  // "Niveles" de esa fila al cerrar (mismo criterio de teclado que inventario).
  const [editandoNivelesId, setEditandoNivelesId] = useState<string | null>(null);
  const nivelesTriggerRefs = useRef<Map<string, HTMLButtonElement>>(new Map());

  // Accesibilidad de teclado (auditoría 8-jul): "disparador" al que regresa
  // el foco cuando se cierra un panel (formulario de alta o ajuste de
  // inventario) — el que de verdad se haya clicado, sea el botón de la
  // barra de herramientas o el del estado vacío. El de inventario es por
  // producto (Map, no un solo ref) porque cada fila tiene su propio botón.
  const triggerAgregarRef = useRef<HTMLButtonElement | null>(null);
  const invTriggerRefs = useRef<Map<string, HTMLButtonElement>>(new Map());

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
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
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

  // Preserva los niveles del producto en el estado local: ni actualizarProducto
  // (precio/stock mínimo) ni ajustarInventario (RPC, que ni siquiera los trae)
  // tocan los niveles, así que la copia del cliente es la buena. Los niveles se
  // actualizan solo por actualizarNivelesLocal (tras el editor de niveles).
  function actualizarLocal(actualizado: Producto) {
    setProductos((prev) =>
      prev.map((p) => (p.id === actualizado.id ? { ...actualizado, niveles: p.niveles } : p)),
    );
  }

  function actualizarNivelesLocal(productoId: string, niveles: PrecioNivel[]) {
    setProductos((prev) => prev.map((p) => (p.id === productoId ? { ...p, niveles } : p)));
  }

  function cerrarNiveles() {
    const idAbierto = editandoNivelesId;
    setEditandoNivelesId(null);
    if (idAbierto) nivelesTriggerRefs.current.get(idAbierto)?.focus();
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
        const actualizado = desenvolver(await actualizarProducto(id, { precio }));
        actualizarLocal(actualizado);
        cancelarEdit();
      } catch (e) {
        setErrorGlobal(mensajeDeError(e, "Error al guardar."));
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
        desenvolver(await actualizarPrecioLote([...seleccionados], precio));
        setProductos((prev) =>
          prev.map((p) => (seleccionados.has(p.id) ? { ...p, precio } : p)),
        );
        setSeleccionados(new Set());
        setPrecioLoteStr("");
      } catch (e) {
        setErrorGlobal(mensajeDeError(e, "Error al actualizar precios."));
      }
    });
  }

  // ---- toggle activo ---------------------------------------------------------
  function handleToggleActivo(p: Producto) {
    setErrorGlobal(null);
    startTransition(async () => {
      try {
        desenvolver(await toggleActivo(p.id, !p.activo));
        setProductos((prev) =>
          prev.map((x) => (x.id === p.id ? { ...x, activo: !p.activo } : x)),
        );
      } catch (e) {
        setErrorGlobal(mensajeDeError(e, "Error al cambiar estado."));
      }
    });
  }

  // ---- activar / desactivar en lote (Sprint 21 · D) -------------------------
  // Un clic, sin confirmación: igual que el interruptor de cada renglón (se
  // deshace con "Reactivar" mostrando los inactivos). Solo el dueño: la
  // acción y la base lo exigen también.
  function handleActivoLote(activo: boolean) {
    const ids = productos
      .filter((p) => seleccionados.has(p.id) && p.activo !== activo)
      .map((p) => p.id);
    if (ids.length === 0) return;
    setErrorGlobal(null);
    startTransition(async () => {
      try {
        desenvolver(await cambiarActivoLote(ids, activo));
        const cambiados = new Set(ids);
        setProductos((prev) => prev.map((p) => (cambiados.has(p.id) ? { ...p, activo } : p)));
        setSeleccionados(new Set());
      } catch (e) {
        setErrorGlobal(mensajeDeError(e, activo ? "Error al reactivar productos." : "Error al desactivar productos."));
      }
    });
  }

  // ---- ajuste de inventario ---------------------------------------------------
  function abrirEditInventario(p: Producto) {
    setEditandoInvId(p.id);
    setStockMinimoStr(p.stock_minimo != null ? String(p.stock_minimo) : "");
    setAjusteTipo("entrada");
    setAjusteCantidadStr("");
    setAjusteMotivo("");
  }

  function cancelarEditInventario() {
    const idAbierto = editandoInvId;
    setEditandoInvId(null);
    setStockMinimoStr("");
    setAjusteCantidadStr("");
    setAjusteMotivo("");
    // Foco regresa al botón "Ajustar" de ESA fila (no a la última que haya
    // abierto abrirEditInventario, por si cambia sin pasar por aquí).
    if (idAbierto) invTriggerRefs.current.get(idAbierto)?.focus();
  }

  // Enter aplica / guarda, Esc cierra el panel — desde cualquier campo (el
  // evento burbujea hasta el <div role="dialog"> que envuelve el panel).
  function handleAjusteInvKeyDown(e: React.KeyboardEvent<HTMLDivElement>) {
    if (e.key === "Escape") {
      e.preventDefault();
      cancelarEditInventario();
    }
  }

  function guardarStockMinimo(id: string) {
    // Vacío = quitar el umbral (null). Con texto: parseUmbral acepta 0 (umbral
    // válido: "avisa solo al quedar en 0"); si no parsea, avisamos en vez de
    // tragarnos la entrada en silencio.
    const tieneTexto = stockMinimoStr.trim().length > 0;
    const valor = tieneTexto ? parseUmbral(stockMinimoStr) : null;
    if (tieneTexto && valor == null) {
      setErrorGlobal("Escribe un stock mínimo válido (0 o más), o déjalo vacío para quitarlo.");
      return;
    }
    setErrorGlobal(null);
    startTransition(async () => {
      try {
        const actualizado = desenvolver(await actualizarProducto(id, { stock_minimo: valor }));
        actualizarLocal(actualizado);
      } catch (e) {
        setErrorGlobal(mensajeDeError(e, "Error al guardar el stock mínimo."));
      }
    });
  }

  function aplicarAjuste(p: Producto) {
    const cantidad = parseCantidad(ajusteCantidadStr);
    if (cantidad == null) { setErrorGlobal("Escribe una cantidad válida."); return; }
    setErrorGlobal(null);
    startTransition(async () => {
      try {
        const actualizado = desenvolver(await ajustarInventario(p.id, ajusteTipo, cantidad, ajusteMotivo.trim() || undefined));
        actualizarLocal(actualizado);
        setAjusteCantidadStr("");
        setAjusteMotivo("");
      } catch (e) {
        setErrorGlobal(mensajeDeError(e, "Error al ajustar el inventario."));
      }
    });
  }

  const todosMarcados = filtrados.length > 0 && seleccionados.size === filtrados.length;
  const algunoMarcado = seleccionados.size > 0;
  const marcadosActivos = productos.filter((p) => seleccionados.has(p.id) && p.activo).length;
  const marcadosInactivos = productos.filter((p) => seleccionados.has(p.id) && !p.activo).length;

  return (
    <>
      <style>{`
        .cat-table-wrap { overflow-x: auto; container-type: inline-size; }
        /* Por el ancho de la TABLA, no de la ventana: desde el menú lateral
           (18-dic-2026) el contenido mide la ventana menos el menú, así que
           un media query ya no dice cuánto cabe. */
        @container (max-width: 1100px) {
          .cat-col-present { display: none !important; }
        }
        @container (max-width: 900px) {
          .cat-col-marca { display: none !important; }
        }
        @container (max-width: 760px) {
          .cat-col-cat { display: none !important; }
          .cat-col-nombre-texto { max-width: 200px; }
        }
        .cat-th, .cat-td { white-space: nowrap; }
        /* Antes envolvía a 2-3 líneas (white-space: normal) y en renglones
           angostos se encimaba con el precio/existencia de al lado — nombre
           largo trunca en una línea, igual que clientes/proveedores. */
        .cat-col-nombre { min-width: 180px; }
        .cat-col-nombre-texto { display: block; max-width: 260px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
        /* Fila de ajuste de inventario: apilada en móvil, en hilera desde 640px.
           Va por media query nominada porque Tailwind v4 no genera prefixes
           responsivos (sm:/md:/lg:) en este proyecto — ver AGENTS.md. */
        .cat-ajuste-row { display: flex; flex-direction: column; gap: 0.75rem; }
        @media (min-width: 640px) {
          .cat-ajuste-row { flex-direction: row; align-items: flex-end; gap: 1rem; }
        }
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
            onClose={() => {
              setMostrarForm(false);
              // El botón "Agregar producto" reaparece en este mismo render
              // (mostrarForm ya es false) pero el nodo del DOM todavía no
              // existe cuando corre este callback — requestAnimationFrame
              // difiere el foco al siguiente frame, ya con el botón montado.
              requestAnimationFrame(() => triggerAgregarRef.current?.focus());
            }}
            onCreado={(producto) => {
              setProductos((prev) => [...prev, producto]);
              setMostrarForm(false);
            }}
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
            autoFocus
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
            onClick={(e) => { triggerAgregarRef.current = e.currentTarget; setMostrarForm(true); }}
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
          <span className="etiqueta text-xs text-muted-foreground">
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
                className="h-11 w-36 pl-7 font-mono text-sm"
              />
            </div>
            <Button
              onClick={aplicarPrecioLote}
              disabled={pending || !precioLoteStr}
              className="h-11"
            >
              Aplicar precio
            </Button>
          </div>
          {marcadosActivos > 0 && (
            <Button
              variant="outline"
              onClick={() => handleActivoLote(false)}
              disabled={pending}
              className="h-11 gap-1.5"
            >
              <ToggleLeft className="size-4" />
              Desactivar seleccionados ({marcadosActivos})
            </Button>
          )}
          {marcadosInactivos > 0 && (
            <Button
              variant="outline"
              onClick={() => handleActivoLote(true)}
              disabled={pending}
              className="h-11 gap-1.5"
            >
              <ToggleRight className="size-4" />
              Reactivar seleccionados ({marcadosInactivos})
            </Button>
          )}
          <Button
            variant="ghost"
            onClick={() => setSeleccionados(new Set())}
            className="h-11 gap-1.5 text-muted-foreground"
          >
            <X className="size-3.5" />
            Deseleccionar
          </Button>
        </div>
      )}

      {errorGlobal && (
        <div role="alert" className="mb-3 rounded-md border border-destructive/30 bg-destructive/3 px-4 py-2 text-sm text-destructive">
          {errorGlobal}
        </div>
      )}

      {/* Tabla */}
      <div className="cat-table-wrap superficie rounded-xl bg-card" tabIndex={0} role="region" aria-label="Tabla de productos">
        {filtrados.length === 0 ? (
          <div className="py-16">
            <EstadoVacio
              icono={Package}
              mensaje={query ? "Sin resultados para esa búsqueda." : "El catálogo está vacío."}
              accion={
                !mostrarForm && (
                  <Button
                    variant="outline"
                    onClick={(e) => { triggerAgregarRef.current = e.currentTarget; setMostrarForm(true); }}
                    className="h-11 gap-2"
                  >
                    <Plus className="size-4" />
                    Agregar primer producto
                  </Button>
                )
              }
            />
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
                <th className="cat-th px-3 py-2.5 text-right font-medium text-muted-foreground">
                  Existencia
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
                const editandoInv = editandoInvId === p.id;
                const editandoNiveles = editandoNivelesId === p.id;
                const stockBajo = p.stock_minimo != null && p.existencia <= p.stock_minimo;
                const colSpanTotal = esDueno ? 9 : 7; // columnas totales según rol
                return (
                  <Fragment key={p.id}>
                  <tr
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
                      <span className="etiqueta text-xs text-muted-foreground">
                        {p.codigo_barras ?? "—"}
                      </span>
                    </td>
                    {/* Nombre */}
                    <td className="cat-td cat-col-nombre px-3 py-2.5 font-medium">
                      <div className="flex items-center gap-2">
                        <span className="cat-col-nombre-texto">{p.nombre}</span>
                        {p.vendido_por === "peso" && (
                          <span className="etiqueta shrink-0 rounded-sm border border-border bg-accent/30 px-1.5 py-0.5 text-xs font-medium text-muted-foreground">
                            Granel
                          </span>
                        )}
                      </div>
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
                      <span className="etiqueta rounded-sm border border-border px-1.5 py-0.5 text-xs text-muted-foreground">
                        {p.categoria ?? "abarrote"}
                      </span>
                    </td>
                    {/* Precio — editable inline + acceso a niveles de mayoreo */}
                    <td className="cat-td px-3 py-2 text-right">
                      <div className="flex flex-col items-end gap-0.5">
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
                                className="h-11 w-24 pl-5 text-right font-mono text-xs"
                                autoFocus
                              />
                            </div>
                            <button
                              onClick={() => guardarPrecio(p.id)}
                              disabled={pending}
                              aria-label="Confirmar precio"
                              className="flex size-11 items-center justify-center rounded-md border border-border text-primary hover:bg-accent"
                            >
                              <Check className="size-3.5" />
                            </button>
                            <button
                              onClick={cancelarEdit}
                              aria-label="Cancelar edición"
                              className="flex size-11 items-center justify-center rounded-md border border-border text-muted-foreground hover:bg-accent"
                            >
                              <X className="size-3.5" />
                            </button>
                          </div>
                        ) : esDueno ? (
                          <button
                            onClick={() => abrirEditPrecio(p)}
                            title="Clic para editar el precio"
                            className="etiqueta rounded-sm px-2 py-1 text-sm font-medium tabular-nums transition-colors hover:bg-accent"
                          >
                            {p.precio != null ? formatPeso(p.precio) : (
                              <span className="text-muted-foreground">Sin precio</span>
                            )}
                          </button>
                        ) : (
                          // Precios: solo el dueño los cambia (auditoría
                          // 9-dic-2026, A6); la cajera solo los ve.
                          <span className="etiqueta px-2 py-1 text-sm font-medium tabular-nums">
                            {p.precio != null ? formatPeso(p.precio) : (
                              <span className="text-muted-foreground">Sin precio</span>
                            )}
                          </span>
                        )}
                        {/* Indicador + acceso al editor de niveles (Sprint 9A) —
                            compacto por fila, el detalle se edita al abrirlo.
                            Solo el dueño los edita (A6); la cajera ve cuántos hay. */}
                        {!esDueno ? (
                          p.niveles.length > 0 && (
                            <span className="etiqueta flex items-center gap-1 px-1.5 py-1 text-xs text-muted-foreground">
                              <Tags className="size-3" />
                              {`${p.niveles.length} nivel${p.niveles.length !== 1 ? "es" : ""}`}
                            </span>
                          )
                        ) : (
                        <button
                          type="button"
                          ref={(el) => {
                            if (el) nivelesTriggerRefs.current.set(p.id, el);
                            else nivelesTriggerRefs.current.delete(p.id);
                          }}
                          onClick={() => setEditandoNivelesId(editandoNiveles ? null : p.id)}
                          aria-expanded={editandoNiveles}
                          aria-label={`Niveles de precio de ${p.nombre}`}
                          title="Niveles de precio (mayoreo)"
                          className={cn(
                            "etiqueta flex items-center gap-1 rounded-sm px-1.5 py-1 text-xs transition-colors hover:bg-accent hover:text-foreground",
                            p.niveles.length > 0 ? "text-foreground" : "text-muted-foreground",
                          )}
                        >
                          <Tags className="size-3" />
                          {p.niveles.length > 0
                            ? `${p.niveles.length} nivel${p.niveles.length !== 1 ? "es" : ""}`
                            : "Niveles"}
                        </button>
                        )}
                      </div>
                    </td>
                    {/* Existencia — el número solo lo mueven crear_venta()/ajustar_inventario().
                        Negativa = error operativo real (se vendió lo que no había, o falta
                        capturar una compra): destructive + semibold + ícono, prioridad sobre
                        el aviso de stock bajo (Sprint 17 · C3). */}
                    <td className="cat-td px-3 py-2.5 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        {p.existencia < 0 ? (
                          <TriangleAlert className="size-3.5 shrink-0 text-destructive" aria-label="Existencia negativa" />
                        ) : (
                          stockBajo && <TriangleAlert className="size-3.5 shrink-0 text-warning" aria-label="Stock bajo" />
                        )}
                        <span
                          className={cn(
                            "etiqueta text-sm tabular-nums",
                            p.existencia < 0 ? "font-semibold text-destructive" : stockBajo && "text-warning",
                          )}
                        >
                          {p.existencia}
                        </span>
                        {esDueno && (
                          <button
                            ref={(el) => {
                              if (el) invTriggerRefs.current.set(p.id, el);
                              else invTriggerRefs.current.delete(p.id);
                            }}
                            onClick={() => (editandoInv ? cancelarEditInventario() : abrirEditInventario(p))}
                            aria-label={`Ajustar inventario de ${p.nombre}`}
                            title="Ajustar inventario"
                            className="flex size-11 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent"
                          >
                            <Boxes className="size-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                    {/* Toggle activo (solo dueño) */}
                    {esDueno && (
                      <td className="cat-td px-3 py-2.5 text-center">
                        <button
                          onClick={() => handleToggleActivo(p)}
                          disabled={pending}
                          aria-label={p.activo ? "Desactivar producto" : "Activar producto"}
                          title={p.activo ? "Marcar como inactivo" : "Reactivar"}
                          className="flex size-11 items-center justify-center rounded-md transition-colors hover:bg-accent"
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
                  {esDueno && editandoInv && (
                    <tr className="border-b border-border bg-accent/20">
                      {/* colSpan=9: esta fila solo se renderiza en vista dueño
                          (8 columnas base + Estado), donde todas están. */}
                      <td colSpan={9} className="px-3 py-3">
                        <div
                          role="dialog"
                          aria-label={`Ajustar inventario de ${p.nombre}`}
                          onKeyDown={handleAjusteInvKeyDown}
                          className="cat-ajuste-row"
                        >
                          <div className="flex flex-col gap-1">
                            <label className="text-xs text-muted-foreground">Stock mínimo</label>
                            <div className="flex items-center gap-1.5">
                              <Input
                                type="text"
                                inputMode="decimal"
                                placeholder="Sin definir"
                                value={stockMinimoStr}
                                onChange={(e) => setStockMinimoStr(e.target.value)}
                                onKeyDown={(e) => e.key === "Enter" && guardarStockMinimo(p.id)}
                                className="h-11 w-28 font-mono text-sm"
                              />
                              <button
                                onClick={() => guardarStockMinimo(p.id)}
                                disabled={pending}
                                aria-label="Guardar stock mínimo"
                                className="flex size-11 items-center justify-center rounded-md border border-border text-primary hover:bg-accent"
                              >
                                <Check className="size-3.5" />
                              </button>
                            </div>
                          </div>

                          <div className="flex flex-1 flex-wrap items-end gap-2">
                            <div className="flex flex-col gap-1">
                              <label className="text-xs text-muted-foreground">Tipo</label>
                              <select
                                value={ajusteTipo}
                                onChange={(e) => setAjusteTipo(e.target.value as TipoAjusteInventario)}
                                className="h-11 rounded-md border border-input bg-background px-2 text-sm text-foreground"
                              >
                                {TIPOS_AJUSTE.map((t) => (
                                  <option key={t.value} value={t.value}>{t.label}</option>
                                ))}
                              </select>
                            </div>
                            <div className="flex flex-col gap-1">
                              <label className="text-xs text-muted-foreground">Cantidad</label>
                              <Input
                                type="text"
                                inputMode="decimal"
                                placeholder="0"
                                value={ajusteCantidadStr}
                                onChange={(e) => setAjusteCantidadStr(e.target.value)}
                                onKeyDown={(e) => e.key === "Enter" && aplicarAjuste(p)}
                                className="h-11 w-24 font-mono text-sm"
                                autoFocus
                              />
                            </div>
                            <div className="flex min-w-0 flex-1 flex-col gap-1">
                              <label className="text-xs text-muted-foreground">Motivo (opcional)</label>
                              <Input
                                type="text"
                                placeholder="Ej. conteo físico, mercancía dañada…"
                                value={ajusteMotivo}
                                onChange={(e) => setAjusteMotivo(e.target.value)}
                                onKeyDown={(e) => e.key === "Enter" && aplicarAjuste(p)}
                                className="h-11 text-sm"
                              />
                            </div>
                            <Button
                              onClick={() => aplicarAjuste(p)}
                              disabled={pending || !ajusteCantidadStr}
                              className="h-11"
                            >
                              Aplicar <KeyHint>Enter</KeyHint>
                            </Button>
                          </div>

                          <div className="flex shrink-0 items-center gap-2">
                            <span className="etiqueta flex items-center gap-1 text-xs text-muted-foreground">
                              <KeyHint>Esc</KeyHint>cerrar
                            </span>
                            <button
                              onClick={cancelarEditInventario}
                              aria-label="Cerrar ajuste de inventario"
                              className="flex size-11 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-accent"
                            >
                              <X className="size-3.5" />
                            </button>
                          </div>
                        </div>
                      </td>
                    </tr>
                  )}
                  {/* Editor de niveles de precio (Sprint 9A) — solo dueño (A6). */}
                  {esDueno && editandoNiveles && (
                    <tr className="border-b border-border bg-accent/20">
                      <td colSpan={colSpanTotal} className="px-3 py-3">
                        <NivelesEditor
                          producto={p}
                          onCambio={(niveles) => actualizarNivelesLocal(p.id, niveles)}
                          onCerrar={cerrarNiveles}
                        />
                      </td>
                    </tr>
                  )}
                  </Fragment>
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
            className="h-11"
          >
            Mostrar más ({filtrados.length - mostrados.length} restantes)
          </Button>
        </div>
      )}
    </>
  );
}
