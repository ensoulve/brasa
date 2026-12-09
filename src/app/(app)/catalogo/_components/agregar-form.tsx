"use client";
// Formulario de alta de producto con autocompletar desde Open Food Facts.
// Se muestra en la página de catálogo cuando el usuario pulsa "Agregar producto".
// Si el código de barras ya existe → avisa sin duplicar.
// Si OFF no está disponible (offline) → entrada manual sin interrumpir el flujo.

import { useEffect, useRef, useState, useTransition } from "react";
import { Search, X, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ErrorBanner } from "@/components/ui/error-banner";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { KeyHint } from "@/components/ui/key-hint";
import { esCodigoBarras } from "@/lib/barcode";
import { crearProducto } from "@/lib/catalogo/actions";
import { parsePeso, parseUmbral } from "@/lib/catalogo/formato";
import type { Producto } from "@/lib/types";
import { desenvolver, mensajeDeError } from "@/lib/acciones/resultado";

type OFFResult = { found: boolean; nombre?: string; marca?: string; presentacion?: string };

const CATEGORIAS = [
  { value: "bebidas",          label: "Bebidas" },
  { value: "botanas",          label: "Botanas" },
  { value: "dulces",           label: "Dulces y golosinas" },
  { value: "abarrote",         label: "Abarrote" },
  { value: "lacteos",          label: "Lácteos" },
  { value: "limpieza_higiene", label: "Limpieza e higiene" },
];

const UNIDADES = ["pieza", "kg", "gramo", "metro", "caja", "saco", "bulto"];

interface Props {
  onClose: () => void;
  onCreado: (producto: Producto) => void;
  barcodeInicial?: string;
}

export function AgregarForm({ onClose, onCreado, barcodeInicial }: Props) {
  const [barcode, setBarcode]         = useState(barcodeInicial ?? "");
  const [nombre, setNombre]           = useState("");
  const [marca, setMarca]             = useState("");
  const [presentacion, setPresentacion] = useState("");
  const [categoria, setCategoria]     = useState("abarrote");
  const [unidad, setUnidad]           = useState("pieza");
  const [vendidoPor, setVendidoPor]   = useState<"unidad" | "peso">("unidad");
  const [precioStr, setPrecioStr]     = useState("");
  const [stockMinimoStr, setStockMinimoStr] = useState("");
  const [cargandoOFF, setCargandoOFF] = useState(false);
  const [offMensaje, setOffMensaje]   = useState<string | null>(null);
  const [error, setError]             = useState<string | null>(null);
  const [pending, startTransition]    = useTransition();
  const nombreRef = useRef<HTMLInputElement>(null);

  async function buscarEnOFF(code: string) {
    if (!esCodigoBarras(code)) return;
    setCargandoOFF(true);
    setOffMensaje(null);
    try {
      const res = await fetch(`/api/off?barcode=${encodeURIComponent(code)}`);
      const data: OFFResult = await res.json();
      if (data.found) {
        if (data.nombre && !nombre) setNombre(data.nombre);
        if (data.marca)        setMarca(data.marca);
        if (data.presentacion) setPresentacion(data.presentacion);
        setOffMensaje("Datos autocompletados desde Open Food Facts.");
      } else {
        setOffMensaje("Producto no encontrado en OFF — completa el nombre manualmente.");
      }
    } catch {
      setOffMensaje("Sin conexión — ingresa el nombre manualmente.");
    } finally {
      setCargandoOFF(false);
      nombreRef.current?.focus();
    }
  }

  // Si llega un código ya escaneado (alta rápida desde el cobro), lo busca solo.
  useEffect(() => {
    if (barcodeInicial && esCodigoBarras(barcodeInicial)) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      buscarEnOFF(barcodeInicial);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function handleBarcodeBlur() {
    buscarEnOFF(barcode.trim());
  }

  function handleBarcodeKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Enter") {
      e.preventDefault();
      buscarEnOFF(barcode.trim());
    }
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!nombre.trim()) { setError("El nombre es obligatorio."); return; }

    const precio = precioStr ? parsePeso(precioStr) : null;
    // parseUmbral acepta 0 ("avisa solo al quedar en 0"); si hay texto y no
    // parsea, avisamos en vez de guardar null en silencio.
    const stockMinimo = stockMinimoStr.trim() ? parseUmbral(stockMinimoStr) : null;
    if (stockMinimoStr.trim() && stockMinimo == null) {
      setError("Escribe un stock mínimo válido (0 o más), o déjalo vacío.");
      return;
    }

    startTransition(async () => {
      try {
        const creado: Producto = desenvolver(await crearProducto({
          codigo_barras: barcode.trim() || undefined,
          nombre:        nombre.trim(),
          marca:         marca.trim() || undefined,
          presentacion:  presentacion.trim() || undefined,
          categoria,
          unidad_venta:  unidad,
          vendido_por:   vendidoPor,
          precio,
          stock_minimo:  stockMinimo,
        }));
        onCreado(creado);
        onClose();
      } catch (err) {
        setError(mensajeDeError(err, "Error al guardar el producto."));
      }
    });
  }

  // Modal accesible (auditoría 8-jul, huecos de teclado): role="dialog" sin
  // aria-modal porque esto NO es un overlay flotante — se inserta inline en
  // el flujo del documento (mismo estilo anti-look-IA de todo el proyecto,
  // sin backdrop/glassmorphism) y el resto de la pantalla sigue interactivo
  // detrás; es el patrón "non-modal dialog" de las WAI-ARIA Authoring
  // Practices, no un focus-trap completo. Esc cierra desde cualquier campo
  // (burbujea hasta aquí); quién recibe el foco al cerrar lo decide el
  // llamador (onClose), que conoce el botón disparador real.
  function handleDialogKeyDown(e: React.KeyboardEvent<HTMLDivElement>) {
    if (e.key === "Escape") {
      e.preventDefault();
      onClose();
    }
  }

  return (
    <div
      role="dialog"
      aria-label="Agregar producto"
      onKeyDown={handleDialogKeyDown}
      className="clay-panel rounded-xl bg-card p-5"
    >
      <style>{`
        @media (min-width: 640px) {
          .agregar-grid { grid-template-columns: 1fr 1fr; }
          .agregar-grid-3 { grid-template-columns: 1fr 1fr 1fr; }
        }
      `}</style>

      <div className="mb-4 flex items-center justify-between">
        <h2 className="font-heading text-base font-semibold">Agregar producto</h2>
        <div className="flex items-center gap-2">
          <span className="mono flex items-center gap-1 text-[11px] text-muted-foreground">
            <KeyHint>Esc</KeyHint>cerrar
          </span>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar formulario"
            className="flex size-11 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
          >
            <X className="size-4" />
          </button>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        {/* Código de barras + lookup OFF */}
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="barcode">Código de barras (EAN)</Label>
          <div className="flex gap-2">
            <Input
              id="barcode"
              type="text"
              inputMode="numeric"
              placeholder="Escanea o escribe el código"
              value={barcode}
              onChange={(e) => setBarcode(e.target.value)}
              onBlur={handleBarcodeBlur}
              onKeyDown={handleBarcodeKeyDown}
              className="h-11 font-mono"
              autoComplete="off"
              autoFocus
            />
            <Button
              type="button"
              variant="outline"
              size="icon"
              className="size-11 shrink-0"
              onClick={() => buscarEnOFF(barcode.trim())}
              disabled={cargandoOFF || !esCodigoBarras(barcode)}
              aria-label="Buscar en Open Food Facts"
              title="Buscar en Open Food Facts"
            >
              <Search className="size-4" />
            </Button>
          </div>
          {cargandoOFF && (
            <p className="mono text-[11px] text-muted-foreground">Buscando en Open Food Facts…</p>
          )}
          {offMensaje && !cargandoOFF && (
            <p className="mono text-[11px] text-muted-foreground">{offMensaje}</p>
          )}
        </div>

        {/* Nombre + Marca */}
        <div className="grid gap-4 agregar-grid">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="nombre">
              Nombre <span aria-hidden="true" className="text-destructive">*</span>
            </Label>
            <Input
              ref={nombreRef}
              id="nombre"
              required
              placeholder="Nombre del producto"
              value={nombre}
              onChange={(e) => setNombre(e.target.value)}
              className="h-11"
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="marca">Marca</Label>
            <Input
              id="marca"
              placeholder="Ej. Bimbo, Coca-Cola"
              value={marca}
              onChange={(e) => setMarca(e.target.value)}
              className="h-11"
            />
          </div>
        </div>

        {/* Presentación + Categoría + Unidad */}
        <div className="grid gap-4 agregar-grid-3">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="presentacion">Presentación</Label>
            <Input
              id="presentacion"
              placeholder="Ej. 600 ml, 45 g"
              value={presentacion}
              onChange={(e) => setPresentacion(e.target.value)}
              className="h-11"
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="categoria">Categoría</Label>
            <select
              id="categoria"
              value={categoria}
              onChange={(e) => setCategoria(e.target.value)}
              className="h-11 w-full rounded-md border border-input bg-background px-3 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
            >
              {CATEGORIAS.map((c) => (
                <option key={c.value} value={c.value}>{c.label}</option>
              ))}
            </select>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="unidad">Unidad de venta</Label>
            <select
              id="unidad"
              value={unidad}
              onChange={(e) => setUnidad(e.target.value)}
              className="h-11 w-full rounded-md border border-input bg-background px-3 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
            >
              {UNIDADES.map((u) => <option key={u} value={u}>{u}</option>)}
            </select>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="vendido-por">Vendido por</Label>
            <select
              id="vendido-por"
              value={vendidoPor}
              onChange={(e) => setVendidoPor(e.target.value as "unidad" | "peso")}
              className="h-11 w-full rounded-md border border-input bg-background px-3 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
            >
              <option value="unidad">Unidad (ej. piezas)</option>
              <option value="peso">Peso (a granel)</option>
            </select>
          </div>
        </div>

        {/* Precio + Stock mínimo */}
        <div className="grid gap-4 agregar-grid">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="precio">Precio de venta (MXN)</Label>
            <div className="relative">
              <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground">$</span>
              <Input
                id="precio"
                type="text"
                inputMode="decimal"
                placeholder="0.00"
                value={precioStr}
                onChange={(e) => setPrecioStr(e.target.value)}
                className="h-11 pl-7 font-mono"
              />
            </div>
            <p className="mono text-[11px] text-muted-foreground">
              {vendidoPor === "peso" ? "Precio por kilogramo." : "Puedes dejarlo vacío y fijarlo después."}
            </p>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="stock-minimo">Stock mínimo (opcional)</Label>
            <Input
              id="stock-minimo"
              type="text"
              inputMode="decimal"
              placeholder={`Ej. 10 ${unidad}`}
              value={stockMinimoStr}
              onChange={(e) => setStockMinimoStr(e.target.value)}
              className="h-11 font-mono"
            />
            <p className="mono text-[11px] text-muted-foreground">
              Avisa cuando la existencia baje de este número.
            </p>
          </div>
        </div>

        {error && <ErrorBanner>{error}</ErrorBanner>}

        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onClose} className="h-11">
            Cancelar
          </Button>
          <Button type="submit" disabled={pending} className="clay-cta h-11 gap-2">
            <Plus className="size-4" />
            {pending ? "Guardando…" : "Guardar producto"}
          </Button>
        </div>
      </form>
    </div>
  );
}
