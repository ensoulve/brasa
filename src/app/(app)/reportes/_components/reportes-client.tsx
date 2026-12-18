"use client";
// Reportes del negocio (Sprint 8): selector de periodo + resumen. Todo el
// cálculo (incluida la zona horaria de la tienda) vive en el servidor
// (reportePeriodo); este componente solo pide y pinta.

import { useState, useTransition } from "react";
import Link from "next/link";
import { ArrowRight, Package, TrendingUp, TriangleAlert, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ErrorBanner } from "@/components/ui/error-banner";
import { cn } from "@/lib/utils";
import { formatPeso } from "@/lib/catalogo/formato";
import { reportePeriodo, type PeriodoSeleccion, type ReporteVentas } from "@/lib/reportes/actions";
import type { FormaPago } from "@/lib/types";
import { mensajeDeError } from "@/lib/acciones/resultado";

const FORMAS_LABEL: Record<FormaPago, string> = {
  efectivo: "Efectivo",
  tarjeta: "Tarjeta",
  transferencia: "Transferencia",
};

const PERIODOS: { value: Exclude<PeriodoSeleccion["tipo"], "personalizado">; label: string }[] = [
  { value: "hoy", label: "Hoy" },
  { value: "ayer", label: "Ayer" },
  { value: "semana", label: "Esta semana" },
  { value: "mes", label: "Este mes" },
];

// YYYY-MM-DD de hoy en la zona de la tienda, para acotar el <input type="date">
// y para prellenar el rango personalizado con algo razonable (últimos 7 días).
function hoyISO(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Mazatlan" }).format(new Date());
}
function hace(dias: number): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() - dias);
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Mazatlan" }).format(d);
}

interface Props {
  reporteInicial: ReporteVentas;
}

export function ReportesClient({ reporteInicial }: Props) {
  const [reporte, setReporte] = useState(reporteInicial);
  const [tipoActivo, setTipoActivo] = useState<PeriodoSeleccion["tipo"]>("hoy");
  const [desdeStr, setDesdeStr] = useState(hace(7));
  const [hastaStr, setHastaStr] = useState(hoyISO());
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function cargar(seleccion: PeriodoSeleccion) {
    setError(null);
    startTransition(async () => {
      try {
        const nuevo = await reportePeriodo(seleccion);
        setReporte(nuevo);
      } catch (e) {
        setError(mensajeDeError(e, "Error al cargar el reporte."));
      }
    });
  }

  function elegirPeriodo(tipo: Exclude<PeriodoSeleccion["tipo"], "personalizado">) {
    setTipoActivo(tipo);
    cargar({ tipo });
  }

  function aplicarPersonalizado() {
    if (!desdeStr || !hastaStr || desdeStr > hastaStr) {
      setError("Elige un rango de fechas válido (desde ≤ hasta).");
      return;
    }
    setTipoActivo("personalizado");
    cargar({ tipo: "personalizado", desde: desdeStr, hasta: hastaStr });
  }

  const { periodo, ganancia, inventario } = reporte;
  const formas = Object.entries(reporte.desglosePagos) as [FormaPago, number][];
  const abonos = Object.entries(reporte.desgloseAbonos) as [FormaPago, number][];

  // Ganancia: distinguir "no se pudo calcular nada" (sin costo en NINGUNA
  // línea) de "se calculó, pero con salvedades" (aproximada y/o parcial) — un
  // simple "$0.00" ahí se leería como ganancia cero real, no como falta de datos.
  const sinDatosTotal = ganancia.totalLineas > 0 && ganancia.lineasSinCosto === ganancia.totalLineas;
  const mensajesGanancia: string[] = [];
  if (ganancia.lineasAproximadas > 0) {
    mensajesGanancia.push(
      `${ganancia.lineasAproximadas} línea${ganancia.lineasAproximadas !== 1 ? "s" : ""} usó el costo actual del producto (no hay costo histórico).`,
    );
  }
  if (ganancia.lineasSinCosto > 0 && !sinDatosTotal) {
    mensajesGanancia.push(
      `${ganancia.lineasSinCosto} línea${ganancia.lineasSinCosto !== 1 ? "s" : ""} sin costo capturado, excluida${ganancia.lineasSinCosto !== 1 ? "s" : ""} del cálculo — la ganancia real es mayor a la mostrada.`,
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <style>{`
        @media (min-width: 768px) {
          .rep-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 1rem; }
        }
        @media (min-width: 1024px) {
          .rep-grid-3 { display: grid; grid-template-columns: repeat(3, 1fr); gap: 1rem; }
        }
      `}</style>

      {/* ---- Selector de periodo ---- */}
      <section className="flex flex-col gap-3 superficie rounded-xl bg-card p-4">
        <div className="flex flex-wrap gap-2">
          {PERIODOS.map((p) => (
            <button
              key={p.value}
              type="button"
              onClick={() => elegirPeriodo(p.value)}
              disabled={pending}
              aria-pressed={tipoActivo === p.value}
              className={cn(
                "h-11 rounded-md border px-4 text-sm font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60",
                tipoActivo === p.value
                  ? "border-primary bg-accent text-foreground"
                  : "border-border text-muted-foreground hover:bg-accent",
              )}
            >
              {p.label}
            </button>
          ))}
          <button
            type="button"
            onClick={() => setTipoActivo("personalizado")}
            disabled={pending}
            aria-pressed={tipoActivo === "personalizado"}
            className={cn(
              "h-11 rounded-md border px-4 text-sm font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60",
              tipoActivo === "personalizado"
                ? "border-primary bg-accent text-foreground"
                : "border-border text-muted-foreground hover:bg-accent",
            )}
          >
            Personalizado
          </button>
        </div>

        {tipoActivo === "personalizado" && (
          <div className="flex flex-wrap items-end gap-2">
            <div className="flex flex-col gap-1">
              <label htmlFor="rep-desde" className="text-xs text-muted-foreground">Desde</label>
              <Input
                id="rep-desde"
                type="date"
                value={desdeStr}
                max={hoyISO()}
                onChange={(e) => setDesdeStr(e.target.value)}
                className="h-11 font-mono text-sm"
              />
            </div>
            <div className="flex flex-col gap-1">
              <label htmlFor="rep-hasta" className="text-xs text-muted-foreground">Hasta</label>
              <Input
                id="rep-hasta"
                type="date"
                value={hastaStr}
                max={hoyISO()}
                onChange={(e) => setHastaStr(e.target.value)}
                className="h-11 font-mono text-sm"
              />
            </div>
            <Button onClick={aplicarPersonalizado} disabled={pending} className="h-11">
              Aplicar
            </Button>
          </div>
        )}

        {error && <ErrorBanner>{error}</ErrorBanner>}

        <p className="etiqueta text-xs text-muted-foreground">
          {pending ? "Cargando…" : periodo.etiqueta}
        </p>
      </section>

      {/* ---- Resumen del periodo ---- */}
      <section className="superficie rounded-xl bg-card p-5">
        <h2 className="mb-3 text-sm font-semibold">Resumen del periodo</h2>

        <div className="rep-grid gap-4">
          <div>
            <span className="text-sm text-muted-foreground">Ventas (ingreso)</span>
            <div className="font-heading text-3xl font-semibold tabular-nums">
              {formatPeso(reporte.ventasIngreso)}
            </div>
            {reporte.creditoOtorgado > 0 && (
              <p className="mt-0.5 text-xs text-muted-foreground">
                Incluye {formatPeso(reporte.creditoOtorgado)} a crédito.
              </p>
            )}
          </div>
          <div>
            <span className="text-sm text-muted-foreground">Cobrado en efectivo</span>
            <div className="font-heading text-3xl font-semibold tabular-nums">
              {formatPeso(reporte.cobradoEfectivo)}
            </div>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Flujo real de caja — no incluye crédito.
            </p>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-baseline gap-x-8 gap-y-2 border-t border-border pt-3">
          <div>
            <span className="etiqueta text-xs text-muted-foreground">Tickets</span>
            <div className="text-xl font-semibold tabular-nums">{reporte.numTickets}</div>
          </div>
          <div>
            <span className="etiqueta text-xs text-muted-foreground">Ticket promedio</span>
            <div className="text-xl font-semibold tabular-nums">{formatPeso(reporte.ticketPromedio)}</div>
          </div>
        </div>

        {(formas.length > 0 || abonos.length > 0) && (
          <div className="rep-grid mt-4 gap-4 border-t border-border pt-3">
            {formas.length > 0 && (
              <div className="flex flex-col gap-1">
                <span className="text-xs font-semibold text-muted-foreground">Pagos por forma</span>
                {formas.map(([forma, monto]) => (
                  <div key={forma} className="flex items-center justify-between text-sm">
                    <span className="text-muted-foreground">{FORMAS_LABEL[forma]}</span>
                    <span className="etiqueta tabular-nums">{formatPeso(monto)}</span>
                  </div>
                ))}
              </div>
            )}
            {abonos.length > 0 && (
              <div className="flex flex-col gap-1">
                <span className="text-xs font-semibold text-muted-foreground">Abonos de crédito por forma</span>
                {abonos.map(([forma, monto]) => (
                  <div key={forma} className="flex items-center justify-between text-sm">
                    <span className="text-muted-foreground">{FORMAS_LABEL[forma]}</span>
                    <span className="etiqueta tabular-nums">{formatPeso(monto)}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </section>

      <div className="rep-grid-3 flex flex-col gap-4">
        {/* ---- Ganancia ---- */}
        <section className="superficie rounded-xl bg-card p-5">
          <div className="flex items-center gap-2">
            <TrendingUp className="size-4 text-muted-foreground" />
            <h2 className="text-sm font-semibold">Ganancia</h2>
          </div>
          {sinDatosTotal ? (
            <>
              <div className="mt-3 font-heading text-xl font-semibold text-muted-foreground">Sin datos</div>
              <span className="mt-1.5 inline-flex items-start gap-1.5 rounded-full border border-warning/40 bg-warning/5 px-2.5 py-1 text-xs text-warning">
                <TriangleAlert className="mt-0.5 size-3 shrink-0" />
                Ningún producto vendido en este periodo tiene costo capturado. Agrega el costo en Catálogo para ver
                la ganancia.
              </span>
            </>
          ) : (
            <>
              <div className="mt-3 font-heading text-xl font-semibold tabular-nums text-amber-text">
                {formatPeso(ganancia.monto)}
              </div>
              {mensajesGanancia.length > 0 ? (
                <div className="mt-1.5 flex flex-col gap-1.5">
                  {mensajesGanancia.map((m) => (
                    <span key={m} className="inline-flex w-fit items-start gap-1.5 rounded-full border border-warning/40 bg-warning/5 px-2.5 py-1 text-xs text-warning">
                      <TriangleAlert className="mt-0.5 size-3 shrink-0" />
                      {m}
                    </span>
                  ))}
                </div>
              ) : (
                <p className="mt-1.5 text-xs text-muted-foreground">
                  Exacta: costo del momento de la venta.
                </p>
              )}
            </>
          )}
        </section>

        {/* ---- Inventario ---- */}
        <section className="superficie rounded-xl bg-card p-5">
          <div className="flex items-center gap-2">
            <Package className="size-4 text-muted-foreground" />
            <h2 className="text-sm font-semibold">Inventario</h2>
          </div>
          <div className="mt-3 font-heading text-xl font-semibold tabular-nums text-amber-text">
            {formatPeso(inventario.valorTotal)}
          </div>
          <p className="mt-0.5 text-xs text-muted-foreground">Valor total (existencia × costo).</p>
          {inventario.productosSinCosto > 0 && (
            <span className="mt-1.5 inline-flex w-fit items-start gap-1.5 rounded-full border border-warning/40 bg-warning/5 px-2.5 py-1 text-xs text-warning">
              <TriangleAlert className="mt-0.5 size-3 shrink-0" />
              {inventario.productosSinCosto} producto{inventario.productosSinCosto !== 1 ? "s" : ""} con existencia
              sin costo capturado — el valor los subestima.
            </span>
          )}
          {inventario.stockBajo.length > 0 && (
            <div className="mt-3 flex flex-col gap-1 border-t border-border pt-3">
              <span className="text-xs font-semibold text-muted-foreground">Stock bajo</span>
              {inventario.stockBajo.slice(0, 5).map((p) => (
                <div key={p.id} className="flex items-center justify-between text-xs">
                  <span className="truncate text-muted-foreground">{p.nombre}</span>
                  <span
                    className={cn(
                      "etiqueta shrink-0 tabular-nums",
                      p.existencia < 0 ? "font-semibold text-destructive" : "text-warning",
                    )}
                  >
                    {p.existencia < 0 && <TriangleAlert className="mr-1 inline size-3 align-[-2px]" aria-label="Existencia negativa" />}
                    {p.existencia}
                  </span>
                </div>
              ))}
              {inventario.stockBajo.length > 5 && (
                <Link href="/catalogo" className="etiqueta mt-1 flex items-center gap-1 text-xs text-primary hover:underline">
                  y {inventario.stockBajo.length - 5} más en Catálogo
                  <ArrowRight className="size-3" />
                </Link>
              )}
            </div>
          )}
        </section>

        {/* ---- Cuentas por cobrar ---- */}
        <section className="superficie rounded-xl bg-card p-5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Users className="size-4 text-muted-foreground" />
              <h2 className="text-sm font-semibold">Cuentas por cobrar</h2>
            </div>
            <Link href="/clientes" className="-my-3 flex h-11 items-center gap-1 px-1 text-sm text-primary hover:underline">
              Ver clientes
              <ArrowRight className="size-3" />
            </Link>
          </div>
          <div className="mt-3 font-heading text-xl font-semibold tabular-nums text-amber-text">
            {formatPeso(reporte.cuentasPorCobrarTotal)}
          </div>
          <p className="mt-0.5 text-xs text-muted-foreground">Saldo total de clientes a crédito.</p>
        </section>
      </div>

      {/* ---- Más vendidos ---- */}
      <section className="superficie rounded-xl bg-card">
        <div className="border-b border-border px-5 py-3">
          <h2 className="text-sm font-semibold">Más vendidos (por importe)</h2>
        </div>
        {reporte.masVendidos.length === 0 ? (
          <p className="px-5 py-8 text-center text-sm text-muted-foreground">
            Sin ventas en este periodo.
          </p>
        ) : (
          <ul className="flex flex-col px-3 py-1">
            {reporte.masVendidos.map((p, i) => (
              <li key={p.productoId ?? p.nombre} className="renglon-lista flex items-center gap-3 rounded-lg bg-card px-4 py-2.5">
                <span className="etiqueta w-5 shrink-0 text-xs text-muted-foreground">{i + 1}</span>
                <span className="min-w-0 flex-1 truncate text-sm font-medium" title={p.nombre}>{p.nombre}</span>
                <span className="etiqueta w-20 shrink-0 text-right text-xs text-muted-foreground">
                  {p.vendidoPor === "peso" ? `${p.cantidad} kg` : p.vendidoPor === "unidad" ? `× ${p.cantidad}` : p.cantidad}
                </span>
                <span className="etiqueta w-24 shrink-0 text-right text-sm font-medium tabular-nums">
                  {formatPeso(p.importe)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
