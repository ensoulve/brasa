"use client";
// "Ventas del día" + devoluciones (Sprint 10A). Lista paginada (turno abierto
// o "todas hoy"), detalle, y desde el detalle: devolver por línea (parcial) o
// cancelar la venta (total). Sin F-keys; teclado universal (Tab/Enter/Esc);
// touch ≥44px. El dinero lo valida el RPC registrar_devolucion() — aquí solo se
// arma el pedido (venta_linea_id + cantidad, jamás un monto) y se muestra el
// reembolso como espejo local.

import { useEffect, useMemo, useState, useTransition } from "react";
import { AlertTriangle, ArrowLeft, Ban, CreditCard, Printer, Receipt, Search, Undo2, WifiOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ErrorBanner } from "@/components/ui/error-banner";
import { EstadoVacio } from "@/components/ui/estado-vacio";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { formatPeso, parseCantidad } from "@/lib/catalogo/formato";
import { resumenTurno, type ResumenTurno } from "@/lib/turno/actions";
import {
  cancelarVenta,
  detalleVenta,
  listarVentasDeHoy,
  listarVentasDelTurno,
  registrarDevolucion,
  type LineaDetalle,
  type VentaDetalle,
  type VentaResumen,
} from "@/lib/ventas/actions";
import { imprimir } from "@/lib/impresion/imprimir";
import { construirTicket, type LineaTicket, type PagoTicket, type TicketVenta } from "@/lib/impresion/ticket";
import { ReciboTermico } from "../../cobro/_components/recibo-termico";
import type { FormaPago, Turno } from "@/lib/types";
import { desenvolver, mensajeDeError } from "@/lib/acciones/resultado";

const PAGINA = 50;

const FORMAS_LABEL: Record<FormaPago, string> = {
  efectivo: "Efectivo",
  tarjeta: "Tarjeta",
  transferencia: "Transferencia",
};

interface Props {
  turnoInicial: Turno | null;
  resumenInicial: ResumenTurno | null;
  ventasIniciales: VentaResumen[];
  negocio: string; // sesion.tenant.nombre — encabezado del ticket al reimprimir
}

function formatCantidad(n: number, vendidoPor: "unidad" | "peso"): string {
  if (vendidoPor === "peso") return `${n.toLocaleString("es-MX", { maximumFractionDigits: 3 })} kg`;
  return `${n}`;
}

function horaCorta(iso: string): string {
  return new Date(iso).toLocaleTimeString("es-MX", { hour: "2-digit", minute: "2-digit" });
}

export function VentasClient({ turnoInicial, resumenInicial, ventasIniciales, negocio }: Props) {
  const [turno] = useState(turnoInicial);
  const [resumen, setResumen] = useState(resumenInicial);
  const [modo, setModo] = useState<"turno" | "hoy">(turnoInicial ? "turno" : "hoy");
  const [ventas, setVentas] = useState<VentaResumen[]>(ventasIniciales);
  const [query, setQuery] = useState("");
  const [visibles, setVisibles] = useState(PAGINA);
  const [errorLista, setErrorLista] = useState<string | null>(null);

  // Detalle seleccionado + estado de las acciones de devolución.
  const [detalle, setDetalle] = useState<VentaDetalle | null>(null);
  const [cargandoDetalle, setCargandoDetalle] = useState(false);
  const [cantidades, setCantidades] = useState<Record<string, string>>({});
  const [motivo, setMotivo] = useState("");
  const [confirmando, setConfirmando] = useState<"devolver" | "cancelar" | null>(null);
  const [errorDetalle, setErrorDetalle] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  // Reimprimir ticket (Sprint 10C): reconstruye el TicketVenta guardado y lo
  // manda por el MISMO camino de impresión que el cobro (agente Go en papel /
  // window.print() por navegador, ver imprimir.ts). No toca dinero ni inventario.
  // El contador fuerza el disparo aunque se reimprima el mismo ticket dos veces.
  const [reciboReimpresion, setReciboReimpresion] = useState<TicketVenta | null>(null);
  const [solicitudImpresion, setSolicitudImpresion] = useState(0);
  useEffect(() => {
    if (solicitudImpresion === 0) return;
    if (reciboReimpresion) void imprimir(reciboReimpresion);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [solicitudImpresion]);

  // Online/offline: una devolución mueve inventario y efectivo con validación
  // de servidor — exige conexión (a diferencia de la venta, no se encola).
  const [online, setOnline] = useState(true);
  useEffect(() => {
    const set = () => setOnline(navigator.onLine);
    set();
    window.addEventListener("online", set);
    window.addEventListener("offline", set);
    return () => {
      window.removeEventListener("online", set);
      window.removeEventListener("offline", set);
    };
  }, []);

  const filtradas = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return ventas;
    return ventas.filter((v) => v.folio.toLowerCase().includes(q));
  }, [ventas, query]);
  const mostradas = useMemo(() => filtradas.slice(0, visibles), [filtradas, visibles]);

  async function cambiarModo(nuevo: "turno" | "hoy") {
    if (nuevo === modo) return;
    setModo(nuevo);
    setVisibles(PAGINA);
    setErrorLista(null);
    try {
      const lista =
        nuevo === "turno" && turno ? await listarVentasDelTurno(turno.id) : await listarVentasDeHoy();
      setVentas(lista);
    } catch (e) {
      setErrorLista(mensajeDeError(e, "No se pudo cargar la lista."));
    }
  }

  async function abrirDetalle(id: string) {
    setCargandoDetalle(true);
    setErrorDetalle(null);
    setConfirmando(null);
    setCantidades({});
    setMotivo("");
    try {
      const d = await detalleVenta(id);
      setDetalle(d);
    } catch (e) {
      setErrorDetalle(mensajeDeError(e, "No se pudo cargar la venta."));
    } finally {
      setCargandoDetalle(false);
    }
  }

  function volverALista() {
    setDetalle(null);
    setConfirmando(null);
    setErrorDetalle(null);
  }

  // Reconstruye el ticket de ESTA venta desde lo ya cargado (venta + líneas +
  // pagos) y lo reimprime marcado "REIMPRESIÓN". El precio/nivel salen congelados
  // de venta_linea (igual que el original). Una venta a crédito conserva su marca
  // "A CRÉDITO" + cliente; el saldo se omite (no se guardó el de aquel momento).
  function reimprimir() {
    if (!detalle) return;
    const v = detalle.venta;
    const lineas: LineaTicket[] = detalle.lineas.map((l) => ({
      nombre: l.nombre,
      cantidad: l.cantidad,
      precioUnitario: l.precio_unitario,
      importe: l.importe,
      vendidoPor: l.vendido_por,
      ...(l.nivel_precio && l.nivel_precio !== "normal" ? { nivel: l.nivel_precio } : {}),
    }));
    const pagos: PagoTicket[] = detalle.pagos.map((p) => ({
      forma: p.forma,
      monto: p.monto,
      recibido: p.recibido,
      cambio: p.cambio,
    }));
    const ticket = construirTicket({
      negocio,
      folio: v.folio,
      fecha: v.created_at,
      cajero: detalle.cajero,
      lineas,
      subtotal: v.subtotal,
      total: v.total,
      pagos,
      reimpresion: true,
      aCredito: detalle.esCredito,
      clienteNombre: detalle.cliente?.nombre ?? null,
    });
    setReciboReimpresion(ticket);
    setSolicitudImpresion((n) => n + 1);
  }

  // Refresca lo que la acción tocó: detalle (pendientes), la fila en la lista
  // (estado/etiqueta) y el resumen del turno (el efectivo esperado baja).
  async function refrescar(ventaId: string) {
    const [d, res] = await Promise.all([
      detalleVenta(ventaId),
      turno ? resumenTurno(turno) : Promise.resolve(null),
    ]);
    setDetalle(d);
    setResumen(res);
    setCantidades({});
    setConfirmando(null);
    // Actualiza la fila en la lista sin recargar todo.
    const lista =
      modo === "turno" && turno ? await listarVentasDelTurno(turno.id) : await listarVentasDeHoy();
    setVentas(lista);
  }

  // Líneas con una cantidad válida capturada (> 0, ≤ pendiente, entera si es por
  // unidad). El reembolso es espejo local; el servidor recalcula del precio congelado.
  const seleccion = useMemo(() => {
    if (!detalle) return { lineas: [] as { venta_linea_id: string; cantidad: number }[], reembolso: 0, hayInvalida: false };
    let reembolso = 0;
    let hayInvalida = false;
    const lineas: { venta_linea_id: string; cantidad: number }[] = [];
    for (const l of detalle.lineas) {
      const raw = cantidades[l.id];
      if (!raw || raw.trim() === "") continue;
      const n = parseCantidad(raw);
      const invalida =
        n == null || n > l.pendiente || (l.vendido_por === "unidad" && n !== Math.trunc(n));
      if (invalida) {
        hayInvalida = true;
        continue;
      }
      lineas.push({ venta_linea_id: l.id, cantidad: n });
      reembolso += Math.round(l.precio_unitario * n);
    }
    return { lineas, reembolso, hayInvalida };
  }, [detalle, cantidades]);

  const puedeOperar = Boolean(turno) && online;
  const totalPendiente = detalle ? detalle.lineas.reduce((s, l) => s + l.pendiente, 0) : 0;
  // Venta a crédito (Sprint 10B): la devolución NO da efectivo — genera una nota
  // de crédito que baja el saldo del cliente. Ya NO bloquea (era el diferido de 10A).
  const esCredito = detalle?.esCredito ?? false;
  const bloqueada = detalle
    ? detalle.venta.estado === "cancelada" || totalPendiente <= 0
    : true;
  // Aviso "reembolso en efectivo" SOLO para ventas pagadas (no crédito) con
  // tarjeta/transferencia — en crédito no sale efectivo.
  const pagoNoEfectivo = detalle
    ? !esCredito && detalle.pagos.some((p) => p.forma === "tarjeta" || p.forma === "transferencia")
    : false;

  function armar(accion: "devolver" | "cancelar") {
    setErrorDetalle(null);
    setConfirmando(accion);
  }

  function ejecutar(accion: "devolver" | "cancelar") {
    if (!detalle) return;
    const ventaId = detalle.venta.id;
    // Clave de idempotencia por intento: un doble toque / reintento con la misma
    // clave regresa la devolución ya creada, no una nueva.
    const idempotencia = crypto.randomUUID();
    startTransition(async () => {
      try {
        if (accion === "devolver") {
          if (seleccion.lineas.length === 0) {
            setErrorDetalle("Captura cuántas unidades devolver.");
            return;
          }
          desenvolver(await registrarDevolucion(ventaId, seleccion.lineas, {
            motivo: motivo.trim() || undefined,
            idempotencia,
          }));
        } else {
          desenvolver(await cancelarVenta(ventaId, { motivo: motivo.trim() || undefined, idempotencia }));
        }
        await refrescar(ventaId);
        setMotivo("");
      } catch (e) {
        setConfirmando(null);
        setErrorDetalle(mensajeDeError(e, "No se pudo completar la devolución."));
      }
    });
  }

  // ---- Vista DETALLE --------------------------------------------------------
  if (detalle) {
    const v = detalle.venta;
    return (
      <div className="flex w-full max-w-2xl flex-col gap-4">
        <button
          type="button"
          onClick={volverALista}
          className="flex items-center gap-1.5 self-start text-sm text-muted-foreground transition-colors hover:text-foreground"
        >
          <ArrowLeft className="size-4" />
          Volver a la lista
        </button>

        <section className="superficie flex flex-col gap-4 rounded-xl bg-card p-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="font-heading text-base font-semibold tabular-nums">{v.folio}</div>
              <div className="etiqueta text-xs text-muted-foreground">{horaCorta(v.created_at)}</div>
            </div>
            <div className="text-right">
              <EstadoBadge estado={v.estado} tieneDevoluciones={detalle.totalDevuelto > 0} />
              <div className="mt-1 font-heading text-xl font-semibold tabular-nums">{formatPeso(v.total)}</div>
            </div>
          </div>

          {/* Avisos operativos */}
          {!online && (
            <p className="flex items-center gap-2 rounded-md border border-warning/40 bg-warning/5 px-3 py-2 text-xs text-warning">
              <WifiOff className="size-4 shrink-0" />
              Sin conexión. Las devoluciones exigen internet (mueven inventario y efectivo).
            </p>
          )}
          {online && !turno && (
            <p className="flex items-center gap-2 rounded-md border border-warning/40 bg-warning/5 px-3 py-2 text-xs text-warning">
              <AlertTriangle className="size-4 shrink-0" />
              Abre un turno para poder registrar la devolución.
            </p>
          )}
          {esCredito && !bloqueada && (
            <div className="rounded-md border border-primary/30 bg-primary/5 px-3 py-2 text-xs text-muted-foreground">
              <p className="flex items-center gap-2 text-foreground">
                <CreditCard className="size-4 shrink-0 text-primary" />
                Venta a crédito: la devolución <strong>se abona a la cuenta del cliente</strong> (baja
                su saldo), no sale efectivo de la caja.
              </p>
              {detalle.cliente && (
                <p className="mt-1 pl-6">
                  Cuenta de <strong className="text-foreground">{detalle.cliente.nombre}</strong> · saldo
                  actual{" "}
                  <span className="etiqueta tabular-nums text-foreground">{formatPeso(detalle.cliente.saldo)}</span>
                  {detalle.cliente.saldo < 0 && " (a favor)"}
                </p>
              )}
            </div>
          )}
          {puedeOperar && !bloqueada && pagoNoEfectivo && (
            <p className="rounded-md border border-border bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
              Se pagó con tarjeta o transferencia: <strong className="text-foreground">el reembolso
              sale en efectivo de la caja.</strong>
            </p>
          )}

          {/* Líneas — Spec §4: renglón discreto (una venta puede tener varias
              líneas, mismo criterio que el ticket de cobro). */}
          <div className="flex flex-col gap-2">
            {detalle.lineas.map((l) => (
              <LineaFila
                key={l.id}
                linea={l}
                valor={cantidades[l.id] ?? ""}
                editable={puedeOperar && !bloqueada}
                onChange={(val) => setCantidades((c) => ({ ...c, [l.id]: val }))}
                onTodo={() =>
                  setCantidades((c) => ({
                    ...c,
                    [l.id]: l.vendido_por === "peso" ? String(l.pendiente) : String(Math.trunc(l.pendiente)),
                  }))
                }
              />
            ))}
          </div>

          {/* Pagos */}
          <div className="flex flex-col gap-1 rounded-lg border border-border bg-muted/20 px-3 py-2">
            <span className="text-xs font-semibold text-muted-foreground">Pagos</span>
            {detalle.pagos.map((p) => (
              <div key={p.id} className="flex items-center justify-between text-xs text-muted-foreground">
                <span>{FORMAS_LABEL[p.forma]}</span>
                <span className="etiqueta tabular-nums">{formatPeso(p.monto)}</span>
              </div>
            ))}
            {detalle.totalDevuelto > 0 && (
              <div className="mt-1 flex items-center justify-between border-t border-border pt-1 text-xs">
                <span className="text-muted-foreground">
                  Ya devuelto ({detalle.numDevoluciones})
                </span>
                <span className="etiqueta tabular-nums text-destructive">−{formatPeso(detalle.totalDevuelto)}</span>
              </div>
            )}
          </div>

          {/* Motivo + acciones */}
          {puedeOperar && !bloqueada && (
            <>
              <div className="flex flex-col gap-1.5">
                <label htmlFor="motivo" className="text-xs text-muted-foreground">
                  Motivo (opcional)
                </label>
                <Input
                  id="motivo"
                  value={motivo}
                  onChange={(e) => setMotivo(e.target.value)}
                  placeholder="Producto dañado, cliente cambió de opinión…"
                  className="h-11"
                  maxLength={200}
                />
              </div>

              {seleccion.reembolso > 0 && (
                <div className="flex items-baseline justify-between rounded-lg border border-primary/30 bg-primary/5 px-3 py-2">
                  <span className="text-sm text-muted-foreground">
                    {esCredito ? "Se abona a la cuenta" : "Reembolso a devolver"}
                  </span>
                  <span className="font-heading text-xl font-semibold tabular-nums text-primary">
                    {formatPeso(seleccion.reembolso)}
                  </span>
                </div>
              )}

              {errorDetalle && <ErrorBanner>{errorDetalle}</ErrorBanner>}

              <div className="flex flex-col gap-2">
                {/* Devolver seleccionadas (parcial) — confirmación de dos toques */}
                {confirmando === "devolver" ? (
                  <div className="flex gap-2">
                    <Button
                      onClick={() => ejecutar("devolver")}
                      disabled={pending || seleccion.lineas.length === 0}
                      className="h-11 flex-1 text-base"
                    >
                      {pending
                        ? esCredito ? "Abonando…" : "Devolviendo…"
                        : esCredito
                          ? `Confirmar · se abona ${formatPeso(seleccion.reembolso)} a la cuenta`
                          : `Confirmar devolución · ${formatPeso(seleccion.reembolso)}`}
                    </Button>
                    <Button
                      variant="outline"
                      onClick={() => setConfirmando(null)}
                      disabled={pending}
                      className="h-11"
                    >
                      No
                    </Button>
                  </div>
                ) : (
                  <Button
                    variant="outline"
                    onClick={() => armar("devolver")}
                    disabled={seleccion.lineas.length === 0 || pending}
                    className="h-11 gap-2 text-base"
                  >
                    <Undo2 className="size-4" />
                    {esCredito ? "Devolver a la cuenta" : "Devolver seleccionadas"}
                  </Button>
                )}

                {/* Cancelar venta (total) — confirmación de dos toques */}
                {confirmando === "cancelar" ? (
                  <div className="flex gap-2">
                    <Button
                      variant="destructive"
                      onClick={() => ejecutar("cancelar")}
                      disabled={pending}
                      className="h-11 flex-1 text-base"
                    >
                      {pending ? "Cancelando…" : "Confirmar cancelación de la venta"}
                    </Button>
                    <Button
                      variant="outline"
                      onClick={() => setConfirmando(null)}
                      disabled={pending}
                      className="h-11"
                    >
                      No
                    </Button>
                  </div>
                ) : (
                  <Button
                    variant="ghost"
                    onClick={() => armar("cancelar")}
                    disabled={pending}
                    className="h-11 gap-2 text-destructive hover:bg-destructive/3 hover:text-destructive"
                  >
                    <Ban className="size-4" />
                    Cancelar venta completa
                  </Button>
                )}
              </div>
            </>
          )}

          {bloqueada && (
            <div className="rounded-md border border-border bg-muted/30 px-3 py-2 text-xs text-muted-foreground">
              <p>
                {detalle.venta.estado === "cancelada"
                  ? "Esta venta ya está cancelada."
                  : "Esta venta ya no tiene nada por devolver."}
              </p>
              {esCredito && detalle.cliente && (
                <p className="mt-1">
                  Cuenta de <strong className="text-foreground">{detalle.cliente.nombre}</strong> · saldo{" "}
                  <span className="etiqueta tabular-nums text-foreground">{formatPeso(detalle.cliente.saldo)}</span>
                  {detalle.cliente.saldo < 0 && " (a favor)"}
                </p>
              )}
            </div>
          )}

          {/* Reimprimir (Sprint 10C): disponible siempre (aun cancelada/offline);
              reenvía una copia por el camino de impresión existente. */}
          <div className="border-t border-border pt-3">
            <Button
              type="button"
              variant="outline"
              onClick={reimprimir}
              className="h-11 w-full gap-2 text-base"
            >
              <Printer className="size-4" />
              Reimprimir ticket
            </Button>
          </div>
        </section>

        {/* Recibo oculto: window.print() (fallback del navegador) imprime solo
            este nodo. Si el agente Go está conectado, imprimir() usa el agente y
            este nodo no se usa. */}
        <ReciboTermico ticket={reciboReimpresion} />
      </div>
    );
  }

  // ---- Vista LISTA ----------------------------------------------------------
  return (
    <div className="flex flex-col gap-4">
      {/* Resumen del turno: efectivo esperado en vivo (baja con cada devolución) */}
      {turno && resumen && (
        <div className="superficie flex flex-wrap items-center justify-between gap-3 rounded-xl bg-card px-4 py-3">
          <div>
            <h2 className="text-sm font-semibold">Turno abierto</h2>
            <div className="text-sm text-muted-foreground">
              {resumen.numVentas} venta{resumen.numVentas !== 1 ? "s" : ""} cobrada
              {resumen.numVentas !== 1 ? "s" : ""}
              {resumen.totalDevoluciones > 0 && (
                <span className="text-destructive"> · −{formatPeso(resumen.totalDevoluciones)} en devoluciones</span>
              )}
            </div>
          </div>
          <div className="text-right">
            <span className="etiqueta text-xs text-muted-foreground">Efectivo esperado</span>
            <div className="font-heading text-xl font-semibold tabular-nums">
              {formatPeso(resumen.efectivoEsperado)}
            </div>
          </div>
        </div>
      )}

      {/* Controles: toggle turno/hoy + buscador por folio */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex overflow-hidden rounded-lg border border-border">
          <button
            type="button"
            onClick={() => cambiarModo("turno")}
            disabled={!turno}
            aria-pressed={modo === "turno"}
            className={cn(
              "h-11 px-4 text-sm transition-colors disabled:opacity-40",
              modo === "turno" ? "bg-accent font-medium text-foreground" : "text-muted-foreground hover:bg-muted",
            )}
          >
            Turno abierto
          </button>
          <button
            type="button"
            onClick={() => cambiarModo("hoy")}
            aria-pressed={modo === "hoy"}
            className={cn(
              "h-11 border-l border-border px-4 text-sm transition-colors",
              modo === "hoy" ? "bg-accent font-medium text-foreground" : "text-muted-foreground hover:bg-muted",
            )}
          >
            Todas hoy
          </button>
        </div>

        <div className="relative min-w-[12rem] flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setVisibles(PAGINA);
            }}
            placeholder="Buscar por folio…"
            className="h-11 pl-9"
            aria-label="Buscar por folio"
          />
        </div>
      </div>

      {errorLista && <ErrorBanner>{errorLista}</ErrorBanner>}

      {mostradas.length === 0 ? (
        <div className="py-10">
          <EstadoVacio
            icono={Receipt}
            mensaje={query.trim() ? "Ninguna venta con ese folio." : "Aún no hay ventas en este periodo."}
          />
        </div>
      ) : (
        <div className="superficie flex flex-col overflow-hidden rounded-xl bg-card">
          {mostradas.map((v) => (
            <button
              key={v.id}
              type="button"
              onClick={() => abrirDetalle(v.id)}
              disabled={cargandoDetalle}
              className="renglon-lista flex items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-muted/50 disabled:opacity-60"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="font-heading text-sm font-semibold tabular-nums">{v.folio}</span>
                  <EstadoBadge estado={v.estado} tieneDevoluciones={v.tieneDevoluciones} />
                </div>
                <div className="etiqueta mt-0.5 text-xs text-muted-foreground">
                  {horaCorta(v.created_at)}
                  {v.formas.length > 0 && ` · ${v.formas.map((f) => FORMAS_LABEL[f]).join(", ")}`}
                </div>
              </div>
              <span className="font-heading text-base font-semibold tabular-nums">{formatPeso(v.total)}</span>
            </button>
          ))}
        </div>
      )}

      {filtradas.length > mostradas.length && (
        <Button variant="outline" onClick={() => setVisibles((n) => n + PAGINA)} className="h-11 self-center">
          Mostrar más ({filtradas.length - mostradas.length} restantes)
        </Button>
      )}
    </div>
  );
}

// ---- Subcomponentes ---------------------------------------------------------

function EstadoBadge({ estado, tieneDevoluciones }: { estado: "cobrada" | "cancelada"; tieneDevoluciones: boolean }) {
  if (estado === "cancelada") {
    return (
      <span className="rounded-full border border-destructive/30 bg-destructive/3 px-2 py-0.5 text-xs font-medium text-destructive">
        Cancelada
      </span>
    );
  }
  if (tieneDevoluciones) {
    return (
      <span className="rounded-full border border-warning/30 bg-warning/5 px-2 py-0.5 text-xs font-medium text-warning">
        Devuelta parcial
      </span>
    );
  }
  return (
    <span className="rounded-full border border-border bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground">
      Cobrada
    </span>
  );
}

function LineaFila({
  linea,
  valor,
  editable,
  onChange,
  onTodo,
}: {
  linea: LineaDetalle;
  valor: string;
  editable: boolean;
  onChange: (v: string) => void;
  onTodo: () => void;
}) {
  const n = valor.trim() === "" ? null : parseCantidad(valor);
  const invalida =
    n != null && (n > linea.pendiente || (linea.vendido_por === "unidad" && n !== Math.trunc(n)));

  return (
    <div className="renglon-lista flex flex-col gap-2 rounded-lg bg-card px-3 py-3">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="truncate text-sm font-medium">{linea.nombre}</div>
          <div className="etiqueta text-xs text-muted-foreground">
            {formatCantidad(linea.cantidad, linea.vendido_por)} × {formatPeso(linea.precio_unitario)}
            {linea.nivel_precio !== "normal" && ` · ${linea.nivel_precio}`}
          </div>
        </div>
        <span className="etiqueta shrink-0 text-sm tabular-nums">{formatPeso(linea.importe)}</span>
      </div>

      <div className="flex items-center justify-between gap-2">
        <span className="text-xs text-muted-foreground">
          {linea.devuelta > 0 && (
            <>Devuelto {formatCantidad(linea.devuelta, linea.vendido_por)} · </>
          )}
          Quedan <strong className="text-foreground">{formatCantidad(linea.pendiente, linea.vendido_por)}</strong>
        </span>

        {editable && linea.pendiente > 0 && (
          <div className="flex items-center gap-1.5">
            <Input
              value={valor}
              onChange={(e) => onChange(e.target.value)}
              inputMode="decimal"
              placeholder="0"
              aria-label={`Cantidad a devolver de ${linea.nombre}`}
              aria-invalid={invalida || undefined}
              className="h-11 w-20 text-center"
            />
            <Button type="button" variant="ghost" onClick={onTodo} className="h-11 px-3 text-xs">
              Todo
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
