"use client";
// Cobro de mostrador (Sprint 3 · E2): el carrito vive en este componente —
// solo el cobro final toca la base (server action crearVenta -> RPC atómico).
// Escaneo = el cajero teclea/lee el código y presiona Enter (lector = teclado).
// Búsqueda por nombre/marca/código sobre el catálogo ya cargado (sin red por
// artículo, igual patrón que /catalogo) para cumplir la meta de ≤ 8 s.

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import {
  ScanLine, Search, Plus, Minus, X, Banknote, CreditCard,
  ArrowLeftRight, Check, ArrowLeft, Printer, MessageSquare,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { ErrorBanner } from "@/components/ui/error-banner";
import { Input } from "@/components/ui/input";
import { MoneyInput } from "@/components/ui/money-input";
import { cn } from "@/lib/utils";
import { esCodigoBarras } from "@/lib/barcode";
import { formatPeso, parsePeso } from "@/lib/catalogo/formato";
import { buscarPorBarcode } from "@/lib/catalogo/actions";
import { crearVenta, type LineaCarritoInput, type PagoInput } from "@/lib/cobro/actions";
import { encolarVenta, esErrorDeRed } from "@/lib/offline/cola";
import { imprimir } from "@/lib/impresion/imprimir";
import { construirTicket, type LineaTicket, type PagoTicket, type TicketVenta } from "@/lib/impresion/ticket";
import { useAgenteImpresion } from "@/lib/impresion/use-agente-impresion";
import { AgregarForm } from "../../catalogo/_components/agregar-form";
import { AgenteImpresionIndicador } from "./agente-impresion-indicador";
import { ReciboTermico } from "./recibo-termico";
import type { FormaPago, Producto } from "@/lib/types";

// Da por caída la conexión si el servidor no responde en este tiempo — cubre
// el caso "wifi conectado pero sin internet real", donde navigator.onLine
// sigue en true pero cualquier petición se queda colgada.
const TIMEOUT_RED_MS = 8_000;

function conTimeout<T>(promesa: Promise<T>, ms: number): Promise<T> {
  return Promise.race([
    promesa,
    new Promise<never>((_, reject) =>
      setTimeout(() => reject(new DOMException("Tiempo de espera agotado.", "AbortError")), ms),
    ),
  ]);
}

interface CarritoLinea {
  producto: Producto;
  cantidad: number;
  cantidadStr?: string;
}

type Step = "carrito" | "pago" | "ticket";

const FORMAS: { value: FormaPago; label: string; icon: typeof Banknote }[] = [
  { value: "efectivo", label: "Efectivo", icon: Banknote },
  { value: "tarjeta", label: "Tarjeta", icon: CreditCard },
  { value: "transferencia", label: "Transferencia", icon: ArrowLeftRight },
];

// Billetes comunes en México para el teclado rápido de "recibido".
const BILLETES = [5000, 10000, 20000, 50000]; // centavos: $50, $100, $200, $500

interface Props {
  productosIniciales: Producto[];
  negocio: string;       // sesion.tenant.nombre — header del ticket
  cajero: string | null; // sesion.nombre
}

export function CobroClient({ productosIniciales, negocio, cajero }: Props) {
  const [productos, setProductos]   = useState(productosIniciales);
  const [carrito, setCarrito]       = useState<CarritoLinea[]>([]);
  const [query, setQuery]           = useState("");
  const [buscandoCodigo, setBuscandoCodigo] = useState(false);
  const [altaBarcode, setAltaBarcode]       = useState<string | null>(null);
  const [confirmarCancelar, setConfirmarCancelar] = useState(false);

  const [step, setStep]             = useState<Step>("carrito");
  const [pagoForma, setPagoForma]   = useState<FormaPago | null>(null);
  const [recibidoStr, setRecibidoStr] = useState("");
  const [pending, startTransition]  = useTransition();
  const [error, setError]           = useState<string | null>(null);
  // El detalle de líneas para el ticket sale del propio `carrito` (no se
  // limpia hasta "Nueva venta"), así que aquí solo guardamos lo que cambia.
  // `folio` es el de crear_venta() en el camino en línea, o un folio LOCAL-
  // provisional (Sprint 4 · offline) cuando no hubo conexión — en ese caso
  // `pendienteSync` avisa al cajero que falta subirla (se reconcilia sola).
  const [ticket, setTicket] = useState<{
    folio: string;
    total: number;
    pago: PagoInput & { cambio: number | null };
    pendienteSync: boolean;
  } | null>(null);

  // Impresión (Sprint 6 · paso 1/6, ver docs/03-tecnico/Arquitectura_de_Impresion.md).
  // `ultimoTicket` sobrevive a "Nueva venta" a propósito, para poder
  // reimprimir aunque el cajero ya haya empezado la siguiente venta.
  // `reciboActual`/`solicitudImpresion` son el estado que de verdad
  // consume <ReciboTermico> + imprimir(): separarlos de `ultimoTicket`
  // deja "reimprimir el mismo ticket dos veces" disparando el efecto de
  // abajo cada vez (un contador que solo sube, no un objeto que podría
  // seguir siendo el mismo por referencia).
  const [ultimoTicket, setUltimoTicket] = useState<TicketVenta | null>(null);
  const [reciboActual, setReciboActual] = useState<TicketVenta | null>(null);
  const [solicitudImpresion, setSolicitudImpresion] = useState(0);
  const [telefono, setTelefono] = useState("");

  function enviarWhatsApp() {
    if (!ultimoTicket) return;
    const limpio = telefono.replace(/\D/g, "");
    if (limpio.length !== 10) return;
    const mensaje = formatearTicketWhatsApp(ultimoTicket);
    const url = `https://wa.me/52${limpio}?text=${encodeURIComponent(mensaje)}`;
    window.open(url, "_blank");
  }

  // Paso 4: si el agente local responde, se imprime silencioso y automático
  // al cerrar la venta; si no, sigue el botón manual de siempre (el navegador
  // no debe abrir un diálogo de impresión solo porque sí en cada venta).
  // El SETUP del agente (conectar/elegir impresora) vive en Configuración; aquí
  // solo se usa el estado de conexión para decidir auto-imprimir vs. navegador.
  const { conectado: agenteConectado, probarConexion: probarConexionAgente } = useAgenteImpresion();

  const inputRef = useRef<HTMLInputElement>(null);

  function dispararImpresion(ticketAImprimir: TicketVenta) {
    setReciboActual(ticketAImprimir);
    setSolicitudImpresion((n) => n + 1);
  }

  // Espera a que <ReciboTermico> ya haya pintado `reciboActual` antes de
  // llamar imprimir() — si se llamara en el mismo tick que setReciboActual,
  // el DOM podría no estar actualizado todavía.
  useEffect(() => {
    if (solicitudImpresion === 0) return;
    if (reciboActual) imprimir(reciboActual);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [solicitudImpresion]);

  // ---- búsqueda en memoria (catálogo ya cargado) -----------------------------
  const resultados = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    return productos
      .filter(
        (p) =>
          p.nombre.toLowerCase().includes(q) ||
          (p.marca ?? "").toLowerCase().includes(q) ||
          (p.codigo_barras ?? "").includes(q),
      )
      .slice(0, 8);
  }, [productos, query]);

  const totalCentavos = useMemo(
    () => carrito.reduce((acc, l) => acc + (l.producto.precio ?? 0) * l.cantidad, 0),
    [carrito],
  );
  const totalArticulos = useMemo(
    () => carrito.reduce((acc, l) => acc + l.cantidad, 0),
    [carrito],
  );

  // ---- carrito ----------------------------------------------------------------
  function agregarProducto(p: Producto) {
    if (p.precio == null) {
      setError(`"${p.nombre}" no tiene precio fijado — edítalo en Catálogo antes de venderlo.`);
      return;
    }
    setError(null);
    setCarrito((prev) => {
      const existe = prev.find((l) => l.producto.id === p.id);
      if (existe) {
        return prev.map((l) => {
          if (l.producto.id === p.id) {
            const num = p.vendido_por === "peso" ? l.cantidad : l.cantidad + 1;
            return { ...l, cantidad: num, cantidadStr: String(num) };
          }
          return l;
        });
      }
      return [...prev, { producto: p, cantidad: p.vendido_por === "peso" ? 0 : 1, cantidadStr: p.vendido_por === "peso" ? "" : "1" }];
    });
    setQuery("");
    inputRef.current?.focus();
  }

  function cambiarCantidad(productoId: string, delta: number) {
    setCarrito((prev) =>
      prev
        .map((l) => {
          if (l.producto.id === productoId) {
            const num = Math.max(0, l.cantidad + delta);
            return { ...l, cantidad: num, cantidadStr: String(num) };
          }
          return l;
        })
        .filter((l) => l.cantidad > 0 || l.producto.vendido_por === "peso"), // don't auto-remove peso if 0, wait for blur
    );
  }

  function fijarCantidadManual(productoId: string, str: string) {
    setCarrito((prev) =>
      prev.map((l) => {
        if (l.producto.id === productoId) {
          const num = parseFloat(str) || 0;
          return { ...l, cantidad: num, cantidadStr: str };
        }
        return l;
      })
    );
  }

  function limpiarLineaVacia() {
    setCarrito((prev) => prev.filter((l) => l.cantidad > 0));
  }

  function eliminarLinea(productoId: string) {
    setCarrito((prev) => prev.filter((l) => l.producto.id !== productoId));
  }

  function cancelarVenta() {
    if (!confirmarCancelar) {
      setConfirmarCancelar(true);
      return;
    }
    setCarrito([]);
    setConfirmarCancelar(false);
    setError(null);
    setQuery("");
    inputRef.current?.focus();
  }

  // ---- escaneo / búsqueda -------------------------------------------------------
  async function handleSubmitScan() {
    const code = query.trim();
    if (!code) return;
    setError(null);

    const exacto = productos.find((p) => p.codigo_barras === code);
    if (exacto) { agregarProducto(exacto); return; }

    const esBarcode = esCodigoBarras(code);
    if (!esBarcode && resultados.length > 0) { agregarProducto(resultados[0]); return; }

    if (esBarcode) {
      // El catálogo en memoria pudo quedar desactualizado (alta desde otro
      // dispositivo) — confirmamos contra el servidor antes de ofrecer alta.
      setBuscandoCodigo(true);
      const enServidor = await buscarPorBarcode(code, { soloActivos: true }).catch(() => null);
      setBuscandoCodigo(false);
      if (enServidor) {
        setProductos((prev) => [...prev, enServidor]);
        agregarProducto(enServidor);
        return;
      }
      setAltaBarcode(code);
      return;
    }

    setError(`No se encontró "${code}" en el catálogo.`);
  }

  function handleScanKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Enter") {
      e.preventDefault();
      handleSubmitScan();
    }
  }

  // ---- pago -------------------------------------------------------------------
  const montoRecibido = recibidoStr ? parsePeso(recibidoStr) : null;
  const cambio = montoRecibido != null ? montoRecibido - totalCentavos : null;
  const puedeConfirmar =
    pagoForma != null &&
    (pagoForma !== "efectivo" || (montoRecibido != null && montoRecibido >= totalCentavos));

  function irACobrar() {
    setError(null);
    setPagoForma(null);
    setRecibidoStr("");
    setStep("pago");
  }

  function confirmarCobro() {
    if (!pagoForma || !puedeConfirmar) return;
    setError(null);
    const forma = pagoForma; // narrowed una sola vez — las funciones anidadas de abajo lo capturan ya no-nulo

    const lineas: LineaCarritoInput[] = carrito.map((l) => ({
      producto_id: l.producto.id,
      cantidad: l.cantidad,
    }));
    const pago: PagoInput = {
      forma,
      monto: totalCentavos,
      recibido: forma === "efectivo" ? (montoRecibido ?? undefined) : undefined,
    };
    const pagoTicket = { ...pago, cambio: forma === "efectivo" ? cambio : null };

    // Detalle de líneas para el recibo impreso: sale del carrito ya cobrado
    // (no se recalcula), igual que el resto del ticket en pantalla.
    const lineasTicket: LineaTicket[] = carrito.map((l) => ({
      nombre: l.producto.nombre,
      cantidad: l.cantidad,
      precioUnitario: l.producto.precio ?? 0,
      importe: Math.round((l.producto.precio ?? 0) * l.cantidad),
      vendidoPor: l.producto.vendido_por,
    }));
    const pagosTicket: PagoTicket[] = [
      { forma, monto: totalCentavos, recibido: pago.recibido ?? null, cambio: pagoTicket.cambio },
    ];

    async function guardarLocalYMostrar() {
      const pendiente = await encolarVenta(lineas, pago);
      setTicket({ folio: pendiente.folioLocal, total: totalCentavos, pago: pagoTicket, pendienteSync: true });
      const nuevoTicket = construirTicket({
        negocio,
        folio: pendiente.folioLocal,
        fecha: pendiente.creadoEn,
        cajero,
        lineas: lineasTicket,
        // Sin folio/total confirmados por el servidor todavía (offline) —
        // subtotal y total coinciden hoy con lo que armó el carrito
        // (no hay descuentos/impuestos por separado, ver crear_venta()).
        subtotal: totalCentavos,
        total: totalCentavos,
        pagos: pagosTicket,
      });
      setUltimoTicket(nuevoTicket);
      // Solo auto-imprime si el agente ya está confirmado conectado — si no,
      // se queda con el botón manual (un window.print() no debe saltar solo).
      if (agenteConectado) dispararImpresion(nuevoTicket);
      setStep("ticket");
    }

    startTransition(async () => {
      // Sin conexión de entrada: ni intentamos el viaje al servidor.
      if (!navigator.onLine) {
        try {
          await guardarLocalYMostrar();
        } catch {
          setError("No se pudo guardar la venta localmente. Intenta de nuevo.");
        }
        return;
      }

      try {
        const venta = await conTimeout(crearVenta(lineas, pago), TIMEOUT_RED_MS);
        setTicket({ folio: venta.folio, total: venta.total, pago: pagoTicket, pendienteSync: false });
        const nuevoTicket = construirTicket({
          negocio,
          folio: venta.folio,
          fecha: venta.created_at,
          cajero,
          lineas: lineasTicket,
          // Folio/total/subtotal reales del servidor — crear_venta() los
          // recalcula desde public.producto; nunca se recalculan aquí.
          subtotal: venta.subtotal,
          total: venta.total,
          pagos: pagosTicket,
        });
        setUltimoTicket(nuevoTicket);
        if (agenteConectado) dispararImpresion(nuevoTicket);
        setStep("ticket");
      } catch (e) {
        if (esErrorDeRed(e)) {
          try {
            await guardarLocalYMostrar();
          } catch {
            setError("No se pudo guardar la venta localmente. Intenta de nuevo.");
          }
          return;
        }
        setError(e instanceof Error ? e.message : "Error al cobrar la venta.");
      }
    });
  }

  function nuevaVenta() {
    setCarrito([]);
    setTicket(null);
    setPagoForma(null);
    setRecibidoStr("");
    setTelefono("");
    setError(null);
    setConfirmarCancelar(false);
    setStep("carrito");
    inputRef.current?.focus();
  }

  return (
    <>
      <style>{`
        @media (min-width: 1024px) {
          .cobro-grid { display: grid; grid-template-columns: 1fr 22rem; align-items: start; gap: 1rem; }
        }
      `}</style>

      {/* Siempre montado (oculto en pantalla, visible solo al imprimir) —
          ver recibo-termico.tsx para el @media print que lo aísla. */}
      <ReciboTermico ticket={reciboActual} />

      <div className="cobro-grid flex flex-col gap-4">
        {/* ---- Ticket / carrito ---- */}
        <section className="flex min-h-[26rem] flex-col rounded-xl border border-border bg-card">
          <div className="flex items-center justify-between border-b border-border px-4 py-2.5">
            <span className="mono text-[11px] text-muted-foreground">Ticket</span>
            <div className="flex items-center gap-3">
              <span className="mono text-[11px] text-muted-foreground">
                {totalArticulos} artículo{totalArticulos !== 1 ? "s" : ""}
              </span>
              <AgenteImpresionIndicador
                conectado={agenteConectado}
                onProbar={() => probarConexionAgente()}
              />
            </div>
          </div>

          {step === "carrito" && (
            <div className="relative border-b border-border p-3">
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <ScanLine className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    ref={inputRef}
                    type="text"
                    inputMode="search"
                    autoFocus
                    placeholder="Escanea o busca por nombre, marca o código…"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    onKeyDown={handleScanKeyDown}
                    className="h-11 pl-9 font-mono"
                    autoComplete="off"
                  />
                </div>
                <Button
                  type="button"
                  size="icon"
                  className="size-11 shrink-0"
                  onClick={handleSubmitScan}
                  disabled={!query.trim() || buscandoCodigo}
                  aria-label="Agregar producto"
                  title="Agregar al ticket"
                >
                  <Search className="size-4" />
                </Button>
              </div>

              {buscandoCodigo && (
                <p className="mono mt-1.5 text-[11px] text-muted-foreground">Buscando…</p>
              )}

              {query.trim() && resultados.length > 0 && (
                <div className="absolute inset-x-3 top-[3.25rem] z-10 max-h-64 overflow-y-auto rounded-lg border border-border bg-popover shadow-md">
                  {resultados.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => agregarProducto(p)}
                      className="flex w-full items-center justify-between gap-3 px-3 py-2.5 text-left text-sm transition-colors hover:bg-accent"
                    >
                      <span className="flex flex-col">
                        <span className="font-medium">{p.nombre}</span>
                        <span className="mono text-[11px] text-muted-foreground">
                          {p.marca ? `${p.marca} · ` : ""}
                          {p.codigo_barras ?? "sin código"}
                        </span>
                      </span>
                      <span className="mono shrink-0 text-sm tabular-nums">
                        {p.precio != null ? formatPeso(p.precio) : "Sin precio"}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {altaBarcode && step === "carrito" && (
            <div className="p-3">
              <AgregarForm
                barcodeInicial={altaBarcode}
                onClose={() => setAltaBarcode(null)}
                onCreado={(producto) => {
                  setProductos((prev) => [...prev, producto]);
                  setAltaBarcode(null);
                  agregarProducto(producto);
                }}
              />
            </div>
          )}

          {/* Líneas del carrito */}
          {carrito.length === 0 ? (
            <div className="flex flex-1 flex-col items-center justify-center gap-3 p-8 text-center">
              <div className="flex size-12 items-center justify-center rounded-full border border-border text-muted-foreground">
                <ScanLine className="size-6" />
              </div>
              <p className="max-w-xs text-sm text-muted-foreground">
                Escanea un producto para empezar la venta.
              </p>
            </div>
          ) : (
            <ul className="flex-1 divide-y divide-border overflow-y-auto">
              {carrito.map((l) => (
                <li key={l.producto.id} className="flex items-center gap-3 px-4 py-3">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">
                      {l.producto.nombre}
                      {l.producto.vendido_por === "peso" && (
                        <span className="ml-2 mono text-[10px] text-muted-foreground uppercase">Granel</span>
                      )}
                    </p>
                    <p className="mono text-[11px] text-muted-foreground">
                      {formatPeso(l.producto.precio)} {l.producto.vendido_por === "peso" ? "x kg" : "c/u"}
                    </p>
                  </div>

                  {step === "carrito" ? (
                    <>
                      <div className="flex shrink-0 items-center gap-1">
                        {l.producto.vendido_por !== "peso" ? (
                          <>
                            <button
                              type="button"
                              onClick={() => cambiarCantidad(l.producto.id, -1)}
                              aria-label="Quitar una pieza"
                              className="flex size-11 items-center justify-center rounded-md border border-border text-muted-foreground transition-colors hover:bg-accent"
                            >
                              <Minus className="size-4" />
                            </button>
                            <span className="mono w-7 text-center text-sm tabular-nums">
                              {l.cantidad}
                            </span>
                            <button
                              type="button"
                              onClick={() => cambiarCantidad(l.producto.id, 1)}
                              aria-label="Agregar una pieza"
                              className="flex size-11 items-center justify-center rounded-md border border-border text-muted-foreground transition-colors hover:bg-accent"
                            >
                              <Plus className="size-4" />
                            </button>
                          </>
                        ) : (
                          <div className="flex items-center gap-1">
                            <Input
                              type="text"
                              inputMode="decimal"
                              value={l.cantidadStr}
                              onChange={(e) => fijarCantidadManual(l.producto.id, e.target.value)}
                              onBlur={limpiarLineaVacia}
                              className="h-11 w-20 text-center font-mono text-sm"
                              placeholder="kg"
                              autoFocus
                            />
                            <span className="mono text-xs text-muted-foreground">kg</span>
                          </div>
                        )}
                      </div>
                      <span className="mono w-20 shrink-0 text-right text-sm font-medium tabular-nums">
                        {formatPeso(Math.round(l.producto.precio! * l.cantidad))}
                      </span>
                      <button
                        type="button"
                        onClick={() => eliminarLinea(l.producto.id)}
                        aria-label={`Quitar ${l.producto.nombre} del ticket`}
                        className="flex size-11 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive"
                      >
                        <X className="size-4" />
                      </button>
                    </>
                  ) : (
                    <>
                      <span className="mono w-16 shrink-0 text-right text-sm tabular-nums text-muted-foreground">
                        {l.producto.vendido_por === "peso" ? `${l.cantidad} kg` : `× ${l.cantidad}`}
                      </span>
                      <span className="mono w-20 shrink-0 text-right text-sm font-medium tabular-nums">
                        {formatPeso(Math.round(l.producto.precio! * l.cantidad))}
                      </span>
                    </>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* ---- Panel lateral: totales / pago / ticket confirmado ---- */}
        <aside className="flex h-fit flex-col gap-4 rounded-xl border border-border bg-card p-4">
          {step === "carrito" && (
            <>
              <div className="flex items-baseline justify-between">
                <span className="mono text-[11px] text-muted-foreground">Total</span>
                <span className="font-heading text-3xl font-semibold tabular-nums">
                  {formatPeso(totalCentavos)}
                </span>
              </div>
              <p className="text-xs text-muted-foreground">IVA incluido</p>

              {error && <ErrorBanner>{error}</ErrorBanner>}

              <Button
                onClick={irACobrar}
                disabled={carrito.length === 0}
                className="h-12 w-full text-base"
              >
                Cobrar
              </Button>

              {carrito.length > 0 && (
                <button
                  type="button"
                  onClick={cancelarVenta}
                  className={cn(
                    "h-11 rounded-md border text-sm transition-colors",
                    confirmarCancelar
                      ? "border-destructive/40 bg-destructive/10 text-destructive"
                      : "border-border text-muted-foreground hover:bg-accent",
                  )}
                >
                  {confirmarCancelar ? "¿Seguro? Toca de nuevo para cancelar" : "Cancelar venta"}
                </button>
              )}

              {ultimoTicket && (
                <button
                  type="button"
                  onClick={() => dispararImpresion(ultimoTicket)}
                  className="flex h-11 items-center justify-center gap-2 rounded-md border border-border text-sm text-muted-foreground transition-colors hover:bg-accent"
                >
                  <Printer className="size-4" />
                  Reimprimir último ticket ({ultimoTicket.folio})
                </button>
              )}
            </>
          )}

          {step === "pago" && (
            <>
              <button
                type="button"
                onClick={() => setStep("carrito")}
                className="flex items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground"
              >
                <ArrowLeft className="size-4" />
                Volver al ticket
              </button>

              <div className="flex items-baseline justify-between">
                <span className="mono text-[11px] text-muted-foreground">Total a cobrar</span>
                <span className="font-heading text-3xl font-semibold tabular-nums">
                  {formatPeso(totalCentavos)}
                </span>
              </div>

              <div className="grid grid-cols-3 gap-2">
                {FORMAS.map(({ value, label, icon: Icon }) => (
                  <button
                    key={value}
                    type="button"
                    onClick={() => setPagoForma(value)}
                    className={cn(
                      "flex h-16 flex-col items-center justify-center gap-1 rounded-lg border text-xs font-medium transition-colors",
                      pagoForma === value
                        ? "border-primary bg-accent text-foreground"
                        : "border-border text-muted-foreground hover:bg-accent",
                    )}
                  >
                    <Icon className="size-5" />
                    {label}
                  </button>
                ))}
              </div>

              {pagoForma === "efectivo" && (
                <div className="flex flex-col gap-2">
                  <label htmlFor="recibido" className="text-xs text-muted-foreground">
                    Recibido
                  </label>
                  <MoneyInput
                    id="recibido"
                    value={recibidoStr}
                    onChange={setRecibidoStr}
                    onEnter={() => { if (puedeConfirmar) confirmarCobro(); }}
                  />
                  <div className="flex flex-wrap gap-1.5">
                    {BILLETES.map((b) => (
                      <button
                        key={b}
                        type="button"
                        onClick={() => setRecibidoStr((b / 100).toFixed(2))}
                        className="h-11 rounded-md border border-border px-2.5 text-xs text-muted-foreground transition-colors hover:bg-accent"
                      >
                        {formatPeso(b)}
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() => setRecibidoStr((totalCentavos / 100).toFixed(2))}
                      className="h-11 rounded-md border border-border px-2.5 text-xs text-muted-foreground transition-colors hover:bg-accent"
                    >
                      Exacto
                    </button>
                  </div>
                  <div className="flex items-baseline justify-between rounded-md bg-muted/50 px-3 py-2">
                    <span className="text-sm text-muted-foreground">Cambio</span>
                    <span
                      className={cn(
                        "font-heading text-xl font-semibold tabular-nums",
                        cambio != null && cambio < 0 && "text-destructive",
                      )}
                    >
                      {cambio != null ? formatPeso(Math.max(cambio, 0)) : "—"}
                    </span>
                  </div>
                </div>
              )}

              {error && <ErrorBanner>{error}</ErrorBanner>}

              <Button
                onClick={confirmarCobro}
                disabled={!puedeConfirmar || pending}
                className="h-12 w-full gap-2 text-base"
              >
                {pending ? "Cobrando…" : "Confirmar cobro"}
              </Button>
            </>
          )}

          {step === "ticket" && ticket && (
            <div className="flex flex-col items-center gap-3 text-center">
              <div className="flex size-12 items-center justify-center rounded-full border border-primary/30 bg-primary/10 text-primary">
                <Check className="size-6" />
              </div>

              {ticket.pendienteSync && (
                <span className="mono rounded-full border border-primary/30 bg-primary/10 px-2.5 py-1 text-[11px] text-primary">
                  Pendiente de sincronizar
                </span>
              )}

              <div>
                <p className="mono text-[11px] text-muted-foreground">Folio</p>
                <p className="font-heading text-xl font-semibold">{ticket.folio}</p>
              </div>

              <div className="flex w-full items-baseline justify-between border-t border-border pt-3">
                <span className="text-sm text-muted-foreground">Total</span>
                <span className="font-heading text-2xl font-semibold tabular-nums">
                  {formatPeso(ticket.total)}
                </span>
              </div>

              {ticket.pago.forma === "efectivo" && (
                <div className="flex w-full justify-between text-sm text-muted-foreground">
                  <span>Recibido / Cambio</span>
                  <span className="mono tabular-nums">
                    {formatPeso(ticket.pago.recibido ?? 0)} / {formatPeso(ticket.pago.cambio ?? 0)}
                  </span>
                </div>
              )}

              <p className="text-xs text-muted-foreground">
                {FORMAS.find((f) => f.value === ticket.pago.forma)?.label} · IVA incluido
              </p>

              {ultimoTicket && (
                <button
                  type="button"
                  onClick={() => dispararImpresion(ultimoTicket)}
                  className="flex h-11 w-full items-center justify-center gap-2 rounded-md border border-border text-sm transition-colors hover:bg-accent"
                >
                  <Printer className="size-4" />
                  Imprimir ticket
                </button>
              )}

              <hr className="w-full border-border my-1" />

              <div className="flex w-full flex-col gap-2">
                <label htmlFor="whatsapp-tel" className="mono text-left text-[11px] text-muted-foreground">
                  WhatsApp (Ticket Digital)
                </label>
                <div className="flex gap-2">
                  <Input
                    id="whatsapp-tel"
                    type="tel"
                    inputMode="numeric"
                    placeholder="Celular (10 dígitos)"
                    value={telefono}
                    onChange={(e) => {
                      const val = e.target.value.replace(/\D/g, "").slice(0, 10);
                      setTelefono(val);
                    }}
                    className="h-11 font-mono text-sm"
                  />
                  <Button
                    type="button"
                    onClick={enviarWhatsApp}
                    disabled={telefono.length !== 10}
                    className="h-11 gap-2 px-3 shrink-0"
                    title="Enviar por WhatsApp"
                  >
                    <MessageSquare className="size-4" />
                    Enviar
                  </Button>
                </div>
              </div>

              <Button onClick={nuevaVenta} className="h-12 w-full text-base mt-2">
                Nueva venta
              </Button>
            </div>
          )}
        </aside>
      </div>
    </>
  );
}

function formatearTicketWhatsApp(ticket: TicketVenta): string {
  const lineas = ticket.lineas.map(
    (l) => `${l.vendidoPor === "peso" ? `${l.cantidad}kg` : l.cantidad} x ${l.nombre} - ${formatPeso(l.importe)}`
  ).join("\n");

  const fechaObj = new Date(ticket.fecha);
  const fechaStr = isNaN(fechaObj.getTime())
    ? ticket.fecha
    : new Intl.DateTimeFormat("es-MX", {
        dateStyle: "short",
        timeStyle: "short",
        timeZone: "America/Mazatlan",
      }).format(fechaObj);

  return [
    `*${ticket.negocio}*`,
    "--------------------------------",
    `Folio: ${ticket.folio}`,
    `Fecha: ${fechaStr}`,
    ticket.cajero ? `Cajero: ${ticket.cajero}` : "",
    "--------------------------------",
    lineas,
    "--------------------------------",
    `*TOTAL: ${formatPeso(ticket.total)}*`,
    `Forma de pago: ${ticket.pagos.map((p) => p.forma.charAt(0).toUpperCase() + p.forma.slice(1)).join(", ")}`,
    "--------------------------------",
    "¡Gracias por su compra!"
  ].filter(Boolean).join("\n");
}
