"use client";
// Detalle de proveedor (Sprint 9): saldo pendiente, recibir mercancía (carrito
// de líneas cantidad+costo, confirma con registrarCompra -> RPC SECURITY
// DEFINER) e historial de compras con "marcar pagada". Mismo patrón de
// carrito en memoria que /cobro (búsqueda sobre el catálogo ya cargado, sin
// red por artículo) y misma estructura de página que /clientes/[id].

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { ArrowLeft, Check, Package, Plus, Search, Truck, Undo2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ErrorBanner } from "@/components/ui/error-banner";
import { EstadoVacio } from "@/components/ui/estado-vacio";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { formatPeso, parseCantidad, parsePeso } from "@/lib/catalogo/formato";
import {
  registrarCompra,
  marcarCompraPagada,
  marcarCompraPendiente,
  type ProveedorDetalle,
} from "@/lib/proveedor/actions";
import type { Compra, Producto } from "@/lib/types";
import { desenvolver, mensajeDeError } from "@/lib/acciones/resultado";

// El historial de compras puede crecer sin techo — se renderiza en tajadas
// (mismo patrón que /catalogo: PAGINA + "Mostrar más"), no todas las filas de
// golpe. El buscador del carrito ya corta a 8 aparte.
const PAGINA = 50;

interface CarritoLinea {
  producto: Producto;
  cantidadStr: string;
  costoStr: string;
}

interface Props {
  detalleInicial: ProveedorDetalle;
  productosIniciales: Producto[];
  esDueno: boolean;
}

export function ProveedorDetalleClient({ detalleInicial, productosIniciales, esDueno }: Props) {
  const { proveedor } = detalleInicial;
  const [compras, setCompras] = useState<Compra[]>(detalleInicial.compras);
  const [saldo, setSaldo]     = useState(detalleInicial.saldo);
  const [visibles, setVisibles] = useState(PAGINA);

  const [productos] = useState(productosIniciales);
  const [carrito, setCarrito] = useState<CarritoLinea[]>([]);
  const [query, setQuery]     = useState("");
  // Dropdown de sugerencias por teclado (mismo patrón que /cobro): índice
  // resaltado + Esc lo cierra sin borrar lo tecleado (se reabre solo al
  // seguir escribiendo, ver el onChange del buscador).
  const [resaltado, setResaltado] = useState(0);
  const [sugerenciasCerradas, setSugerenciasCerradas] = useState(false);

  // Idempotencia acuñada UNA vez por intento de recepción (no por llamada al
  // servidor): un commit + caída de red se reintenta con la MISMA clave, así
  // registrar_compra() regresa la compra ya creada sin duplicarla. Se renueva
  // solo tras un éxito (la siguiente compra es un intento distinto).
  const [idempotencia, setIdempotencia] = useState(() => crypto.randomUUID());

  const [pending, startTransition]   = useTransition();
  const [procesandoId, setProcesandoId] = useState<string | null>(null);
  const [error, setError]           = useState<string | null>(null);
  const [ok, setOk]                 = useState(false);

  const comprasMostradas = useMemo(() => compras.slice(0, visibles), [compras, visibles]);

  const resultados = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    return productos
      .filter(
        (p) =>
          !carrito.some((l) => l.producto.id === p.id) &&
          (p.nombre.toLowerCase().includes(q) ||
            (p.marca ?? "").toLowerCase().includes(q) ||
            (p.codigo_barras ?? "").includes(q)),
      )
      .slice(0, 8);
  }, [productos, query, carrito]);

  const dropdownVisible = resultados.length > 0 && !sugerenciasCerradas;

  function agregarProducto(p: Producto) {
    setCarrito((prev) => [
      ...prev,
      { producto: p, cantidadStr: "1", costoStr: p.costo != null ? (p.costo / 100).toFixed(2) : "" },
    ]);
    setQuery("");
  }

  // ↑/↓ mueven el resaltado, Enter agrega el resaltado, Esc cierra sin
  // borrar lo tecleado — mismo mecanismo que el dropdown de /cobro.
  function handleBuscarKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (!dropdownVisible) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setResaltado((i) => (i + 1) % resultados.length);
      return;
    }
    if (e.key === "ArrowUp") {
      e.preventDefault();
      setResaltado((i) => (i - 1 + resultados.length) % resultados.length);
      return;
    }
    if (e.key === "Enter") {
      e.preventDefault();
      agregarProducto(resultados[Math.min(resaltado, resultados.length - 1)]);
      return;
    }
    if (e.key === "Escape") {
      e.preventDefault();
      setSugerenciasCerradas(true);
    }
  }

  function actualizarLinea(productoId: string, patch: Partial<Pick<CarritoLinea, "cantidadStr" | "costoStr">>) {
    setCarrito((prev) => prev.map((l) => (l.producto.id === productoId ? { ...l, ...patch } : l)));
  }

  function quitarLinea(productoId: string) {
    setCarrito((prev) => prev.filter((l) => l.producto.id !== productoId));
  }

  // Total de vista previa — el servidor (registrar_compra) recalcula todo, no
  // se confía en este número para nada más que mostrarlo mientras se arma.
  const totalPreview = useMemo(
    () =>
      carrito.reduce((acc, l) => {
        const cant = parseCantidad(l.cantidadStr) ?? 0;
        const costo = l.costoStr.trim() ? parsePeso(l.costoStr) ?? 0 : 0;
        return acc + Math.round(cant * costo);
      }, 0),
    [carrito],
  );

  function confirmar() {
    setError(null);
    if (carrito.length === 0) return;

    const lineas: { productoId: string; cantidad: number; costo: number }[] = [];
    for (const l of carrito) {
      const cantidad = parseCantidad(l.cantidadStr);
      if (cantidad == null) {
        setError(`Cantidad inválida para "${l.producto.nombre}".`);
        return;
      }
      const costo = l.costoStr.trim() ? parsePeso(l.costoStr) : null;
      if (costo == null || costo <= 0) {
        setError(`Escribe un costo válido para "${l.producto.nombre}".`);
        return;
      }
      lineas.push({ productoId: l.producto.id, cantidad, costo });
    }

    startTransition(async () => {
      try {
        const compra = desenvolver(await registrarCompra(proveedor.id, lineas, { idempotencia }));
        setCompras((prev) => [compra, ...prev]);
        setSaldo((prev) => prev + compra.total);
        setCarrito([]);
        setResaltado(0);
        setSugerenciasCerradas(false);
        // Éxito: la próxima recepción es un intento nuevo -> clave nueva. Si
        // hubo error, NO se renueva, para que el reintento reuse la misma.
        setIdempotencia(crypto.randomUUID());
        setOk(true);
        setTimeout(() => setOk(false), 2500);
      } catch (e) {
        setError(mensajeDeError(e, "Error al registrar la compra."));
      }
    });
  }

  // Marcar pagada / revertir a pendiente — solo dueño-admin (la Server Action
  // y la RPC lo exigen; aquí además ocultamos los botones para el cajero).
  function pagar(compraId: string) {
    setError(null);
    setProcesandoId(compraId);
    startTransition(async () => {
      try {
        const actualizada = desenvolver(await marcarCompraPagada(compraId, proveedor.id));
        setCompras((prev) => prev.map((c) => (c.id === compraId ? actualizada : c)));
        setSaldo((prev) => prev - actualizada.total);
      } catch (e) {
        setError(mensajeDeError(e, "Error al marcar la compra como pagada."));
      } finally {
        setProcesandoId(null);
      }
    });
  }

  function revertir(compraId: string) {
    setError(null);
    setProcesandoId(compraId);
    startTransition(async () => {
      try {
        const actualizada = desenvolver(await marcarCompraPendiente(compraId, proveedor.id));
        setCompras((prev) => prev.map((c) => (c.id === compraId ? actualizada : c)));
        setSaldo((prev) => prev + actualizada.total);
      } catch (e) {
        setError(mensajeDeError(e, "Error al revertir la compra a pendiente."));
      } finally {
        setProcesandoId(null);
      }
    });
  }

  return (
    <div className="flex w-full max-w-2xl flex-col gap-4">
      <style>{`
        .prov-linea { display: flex; flex-direction: column; gap: 0.5rem; }
        @media (min-width: 640px) {
          .prov-linea { flex-direction: row; align-items: center; }
        }
      `}</style>

      <Link
        href="/proveedores"
        className="flex items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground"
      >
        <ArrowLeft className="size-4" />
        Volver a proveedores
      </Link>

      {/* Encabezado: proveedor + saldo */}
      <section className="clay-panel rounded-xl bg-card p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="font-heading text-base font-semibold">{proveedor.nombre}</h2>
            <p className="mono text-[11px] text-muted-foreground">
              {proveedor.contacto ? `${proveedor.contacto} · ` : ""}
              {proveedor.telefono ?? "Sin teléfono"}
            </p>
          </div>
          <div className="text-right">
            <p className="mono text-[11px] text-muted-foreground">Debemos</p>
            <p className={cn("font-heading text-3xl font-semibold tabular-nums", saldo > 0 && "text-amber-text")}>
              {formatPeso(saldo)}
            </p>
          </div>
        </div>
      </section>

      {/* Recibir mercancía */}
      <section className="clay-panel rounded-xl bg-card p-5">
        <h3 className="mb-3 flex items-center gap-2 font-heading text-base font-semibold">
          <Package className="size-4 text-muted-foreground" />
          Recibir mercancía
        </h3>

        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            type="search"
            placeholder="Buscar producto por nombre, marca o código…"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setResaltado(0);
              setSugerenciasCerradas(false);
            }}
            onKeyDown={handleBuscarKeyDown}
            autoFocus
            className="h-11 pl-9"
          />
          {dropdownVisible && (
            <div
              role="listbox"
              aria-label="Sugerencias de producto"
              className="absolute z-10 mt-1 w-full overflow-hidden rounded-md border border-border bg-card shadow-sm"
            >
              {resultados.map((p, i) => (
                <button
                  key={p.id}
                  type="button"
                  role="option"
                  aria-selected={i === resaltado}
                  onMouseEnter={() => setResaltado(i)}
                  onClick={() => agregarProducto(p)}
                  className={cn(
                    "flex w-full items-center justify-between gap-2 px-3 py-2.5 text-left text-sm transition-colors focus-visible:ring-3 focus-visible:ring-ring/50",
                    i === resaltado ? "bg-accent" : "hover:bg-accent",
                  )}
                >
                  <span className="min-w-0 truncate">{p.nombre}</span>
                  <span className="mono shrink-0 text-xs text-muted-foreground">
                    {p.costo != null ? `costo actual ${formatPeso(p.costo)}` : "sin costo previo"}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>

        {carrito.length === 0 ? (
          <p className="mt-4 py-6 text-center text-sm text-muted-foreground">
            Busca un producto para agregarlo a la compra.
          </p>
        ) : (
          <div className="mt-4 flex flex-col gap-3">
            {carrito.map((l) => (
              <div key={l.producto.id} className="clay-renglon prov-linea rounded-lg bg-card p-3">
                <span className="min-w-0 flex-1 truncate text-sm font-medium">{l.producto.nombre}</span>
                <div className="flex items-center gap-2">
                  <div className="flex flex-col gap-1">
                    <label className="mono text-[11px] text-muted-foreground">
                      Cantidad{l.producto.vendido_por === "peso" ? " (kg)" : ""}
                    </label>
                    <Input
                      type="text"
                      inputMode="decimal"
                      value={l.cantidadStr}
                      onChange={(e) => actualizarLinea(l.producto.id, { cantidadStr: e.target.value })}
                      className="h-11 w-24 font-mono text-sm"
                    />
                  </div>
                  <div className="flex flex-col gap-1">
                    <label className="mono text-[11px] text-muted-foreground">Costo unitario</label>
                    <div className="relative">
                      <span className="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">$</span>
                      <Input
                        type="text"
                        inputMode="decimal"
                        placeholder="0.00"
                        value={l.costoStr}
                        onChange={(e) => actualizarLinea(l.producto.id, { costoStr: e.target.value })}
                        className="h-11 w-24 pl-5 font-mono text-sm"
                      />
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => quitarLinea(l.producto.id)}
                    aria-label={`Quitar ${l.producto.nombre}`}
                    className="flex size-11 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-destructive"
                  >
                    <X className="size-4" />
                  </button>
                </div>
              </div>
            ))}

            <div className="flex items-center justify-between border-t border-border pt-3">
              <span className="text-sm text-muted-foreground">Total de la compra</span>
              <span className="font-heading text-xl font-semibold tabular-nums">{formatPeso(totalPreview)}</span>
            </div>

            {error && <ErrorBanner>{error}</ErrorBanner>}
            {ok && (
              <p className="flex items-center gap-1.5 text-sm text-primary">
                <Check className="size-4" /> Mercancía recibida.
              </p>
            )}

            <Button onClick={confirmar} disabled={pending} className="clay-cta h-11 w-fit gap-2">
              <Plus className="size-4" />
              {pending ? "Registrando…" : "Confirmar recepción"}
            </Button>
          </div>
        )}
      </section>

      {/* Historial de compras */}
      <section className="clay-panel rounded-xl bg-card">
        <div className="border-b border-border px-5 py-3">
          <h3 className="font-heading text-base font-semibold">Historial de compras</h3>
        </div>
        {compras.length === 0 ? (
          <div className="py-12">
            <EstadoVacio icono={Truck} mensaje="Sin compras registradas todavía." />
          </div>
        ) : (
          <>
            {/* Lista larga (Spec §4): renglón discreto, solo sombra externa —
                el panel ya lleva el relieve completo. */}
            <ul className="flex flex-col gap-2 p-3">
              {comprasMostradas.map((c) => (
                <li key={c.id} className="clay-renglon-discreto flex items-center justify-between gap-3 rounded-lg bg-card px-4 py-3">
                  <div className="min-w-0">
                    <p className="text-sm font-medium">
                      {new Date(c.created_at).toLocaleString("es-MX", {
                        day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit",
                      })}
                    </p>
                    <span
                      className={cn(
                        "mono inline-flex w-fit items-center rounded-full px-2 py-0.5 text-[11px]",
                        c.estado === "pendiente"
                          ? "border border-warning/40 bg-warning/5 text-warning"
                          : "text-muted-foreground",
                      )}
                    >
                      {c.estado === "pendiente" ? "Pendiente" : "Pagada"}
                    </span>
                  </div>
                  <div className="flex shrink-0 items-center gap-3">
                    <span className="mono text-sm font-medium tabular-nums">{formatPeso(c.total)}</span>
                    {/* Estado de pago = decisión del dueño (aserción financiera): el
                        cajero ve el historial pero no las acciones de pago. */}
                    {esDueno && c.estado === "pendiente" && (
                      <Button
                        variant="outline"
                        className="h-11"
                        disabled={pending && procesandoId === c.id}
                        onClick={() => pagar(c.id)}
                      >
                        {pending && procesandoId === c.id ? "Marcando…" : "Marcar pagada"}
                      </Button>
                    )}
                    {esDueno && c.estado === "pagada" && (
                      <Button
                        variant="ghost"
                        className="h-11 gap-1.5 text-muted-foreground"
                        disabled={pending && procesandoId === c.id}
                        onClick={() => revertir(c.id)}
                        title="Deshacer: volver a pendiente"
                      >
                        <Undo2 className="size-4" />
                        {pending && procesandoId === c.id ? "Revirtiendo…" : "Revertir"}
                      </Button>
                    )}
                  </div>
                </li>
              ))}
            </ul>

            {compras.length > comprasMostradas.length && (
              <div className="flex justify-center border-t border-border p-3">
                <Button
                  variant="outline"
                  onClick={() => setVisibles((v) => v + PAGINA)}
                  className="h-11"
                >
                  Mostrar más ({compras.length - comprasMostradas.length} restantes)
                </Button>
              </div>
            )}
          </>
        )}
      </section>
    </div>
  );
}
