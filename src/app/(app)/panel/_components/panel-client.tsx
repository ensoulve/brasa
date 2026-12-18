"use client";
// Panel del dueño (Sprint 6 · E6) — solo lectura. Se refresca sola cada
// ~25s y al recuperar el foco de la ventana/pestaña, para sentirse "casi en
// tiempo real" sin necesitar una conexión persistente todavía.
// TODO: sustituir el polling por Supabase Realtime cuando el piloto lo
// justifique (más de una sucursal viéndolo a la vez, por ejemplo).

import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { ArrowRight, RefreshCw } from "lucide-react";
import { cn } from "@/lib/utils";
import { formatPeso } from "@/lib/catalogo/formato";
import {
  dineroFueraDeCorte,
  resumenHoy,
  turnoActual,
  type DineroFueraDeCorte,
  type MovimientoFueraDeCorte,
  type ResumenHoy,
  type TurnoActualPanel,
} from "@/lib/panel/actions";
import { cuentasPorCobrar, type CuentasPorCobrar } from "@/lib/cliente/actions";
import type { FormaPago } from "@/lib/types";

const INTERVALO_MS = 25_000;

// Debe coincidir con la constante del mismo nombre en panel/actions.ts —
// duplicada aquí porque un módulo "use server" solo puede exportar
// funciones async (no constantes planas), así que no se puede compartir
// directo entre servidor y cliente.
const ZONA_TIENDA = "America/Mazatlan";

const FORMAS_LABEL: Record<FormaPago, string> = {
  efectivo: "Efectivo",
  tarjeta: "Tarjeta",
  transferencia: "Transferencia",
};

interface Props {
  resumenInicial: ResumenHoy;
  turnoInicial: TurnoActualPanel;
  porCobrarInicial: CuentasPorCobrar;
  fueraDeCorteInicial: DineroFueraDeCorte;
}

const CLASE_LABEL: Record<MovimientoFueraDeCorte["clase"], string> = {
  venta: "Venta",
  abono: "Abono",
  reverso_abono: "Reverso de abono",
  devolucion: "Devolución",
};

const MOTIVO_LABEL: Record<MovimientoFueraDeCorte["motivo"], string> = {
  tarde: "llegó después del corte",
  sin_turno: "sin turno abierto",
};

function formatPesoConSigno(centavos: number): string {
  return centavos < 0 ? `−${formatPeso(-centavos)}` : `+${formatPeso(centavos)}`;
}

export function PanelClient({ resumenInicial, turnoInicial, porCobrarInicial, fueraDeCorteInicial }: Props) {
  const [resumen, setResumen] = useState(resumenInicial);
  const [turno, setTurno] = useState(turnoInicial);
  const [porCobrar, setPorCobrar] = useState(porCobrarInicial);
  const [fueraDeCorte, setFueraDeCorte] = useState(fueraDeCorteInicial);
  // null hasta el primer efecto en el cliente: si arrancara en new Date() se
  // desincroniza del render del servidor (mismo tipo de hydration mismatch
  // que ya mordió con el service worker — ver AGENTS.md).
  const [actualizadoEn, setActualizadoEn] = useState<Date | null>(null);
  const [pending, startTransition] = useTransition();
  const montadoRef = useRef(true);

  const refrescar = useCallback(() => {
    startTransition(async () => {
      const [nuevoResumen, nuevoTurno, nuevoPorCobrar, nuevoFueraDeCorte] = await Promise.all([
        resumenHoy(),
        turnoActual(),
        cuentasPorCobrar(),
        dineroFueraDeCorte(),
      ]);
      if (!montadoRef.current) return;
      setResumen(nuevoResumen);
      setTurno(nuevoTurno);
      setPorCobrar(nuevoPorCobrar);
      setFueraDeCorte(nuevoFueraDeCorte);
      setActualizadoEn(new Date());
    });
  }, []);

  useEffect(() => {
    montadoRef.current = true;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setActualizadoEn(new Date());
    const intervalo = setInterval(refrescar, INTERVALO_MS);

    function alCambiarVisibilidad() {
      if (document.visibilityState === "visible") refrescar();
    }
    window.addEventListener("focus", refrescar);
    document.addEventListener("visibilitychange", alCambiarVisibilidad);

    return () => {
      montadoRef.current = false;
      clearInterval(intervalo);
      window.removeEventListener("focus", refrescar);
      document.removeEventListener("visibilitychange", alCambiarVisibilidad);
    };
  }, [refrescar]);

  const formas = Object.entries(resumen.totalesFormaPago) as [FormaPago, number][];

  return (
    <div className="flex w-full flex-col gap-4">
      {/* Tailwind v4 no genera responsive prefixes en este proyecto — rejilla
          de ancho completo (Sistema_de_Diseno §10) via media query nominada,
          mismo patrón que reportes-client.tsx (.rep-grid). */}
      <style>{`
        @media (min-width: 768px) {
          .panel-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 1rem; }
        }
      `}</style>

      <section className="superficie rounded-xl bg-card p-5">
        <div className="flex items-center justify-between gap-2">
          <span className="etiqueta text-xs text-muted-foreground">
            {/* Solo la primera letra: "Viernes, 18 de diciembre", no "18 De Diciembre". */}
            {resumen.fechaLabel.charAt(0).toUpperCase() + resumen.fechaLabel.slice(1)}
          </span>
          <div className="flex items-center gap-1">
            <span className="etiqueta text-xs text-muted-foreground">
              {actualizadoEn
                ? `Actualizado ${actualizadoEn.toLocaleTimeString("es-MX", {
                    timeZone: ZONA_TIENDA,
                    hour: "2-digit",
                    minute: "2-digit",
                    second: "2-digit",
                  })}`
                : "—"}
            </span>
            <button
              type="button"
              onClick={refrescar}
              disabled={pending}
              aria-label="Actualizar ahora"
              title="Actualizar ahora"
              className="flex size-11 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground disabled:opacity-50"
            >
              <RefreshCw className={cn("size-4", pending && "animate-spin")} />
            </button>
          </div>
        </div>

        <div className="mt-4 flex items-end justify-between gap-3">
          <div>
            <span className="text-sm text-muted-foreground">Vendido hoy</span>
            <div className="font-heading text-3xl font-semibold tabular-nums">
              {formatPeso(resumen.totalVentas)}
            </div>
          </div>
          <div className="text-right">
            <span className="etiqueta text-xs text-muted-foreground">Ventas</span>
            <div className="etiqueta text-xl tabular-nums">{resumen.numVentas}</div>
          </div>
        </div>

        {formas.length > 0 && (
          <div className="mt-3 flex flex-col gap-1 border-t border-border pt-3">
            {formas.map(([forma, monto]) => (
              <div key={forma} className="flex items-center justify-between text-xs text-muted-foreground">
                <span>{FORMAS_LABEL[forma]}</span>
                <span className="etiqueta tabular-nums">{formatPeso(monto)}</span>
              </div>
            ))}
          </div>
        )}
      </section>

      <div className="panel-grid flex flex-col gap-4">
        <section className="superficie rounded-xl bg-card p-5">
          <h2 className="etiqueta mb-3 text-xs text-muted-foreground">Turno actual</h2>
          {turno ? (
            <dl className="flex flex-col gap-2 text-sm">
              <Row k="Cajero" v={turno.cajeroNombre ?? "—"} />
              <Row k="Fondo inicial" v={formatPeso(turno.turno.fondo_inicial)} />
              <Row
                k="Desde"
                v={new Date(turno.turno.apertura).toLocaleTimeString("es-MX", {
                  timeZone: ZONA_TIENDA,
                  hour: "2-digit",
                  minute: "2-digit",
                })}
              />
              <Row k="Efectivo esperado" v={formatPeso(turno.efectivoEsperado)} />
            </dl>
          ) : (
            <p className="text-sm text-muted-foreground">No hay turno abierto en este momento.</p>
          )}
        </section>

        <section className="superficie rounded-xl bg-card p-5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="etiqueta text-xs text-muted-foreground">Cuentas por cobrar</h2>
            <Link
              href="/clientes"
              className="etiqueta flex items-center gap-1 text-xs text-primary transition-colors hover:underline"
            >
              Ver clientes
              <ArrowRight className="size-3" />
            </Link>
          </div>

          <div className="mt-3 flex items-baseline justify-between">
            <span className="text-sm text-muted-foreground">Total adeudado</span>
            <span className="font-heading text-xl font-semibold tabular-nums text-amber-text">
              {formatPeso(porCobrar.totalSaldo)}
            </span>
          </div>

          {porCobrar.clientes.length === 0 ? (
            <p className="mt-2 text-xs text-muted-foreground">Nadie debe en este momento.</p>
          ) : (
            <ul className="mt-3 flex flex-col gap-1 border-t border-border pt-3">
              {porCobrar.clientes.slice(0, 5).map((c) => (
                <li key={c.cliente_id}>
                  <Link
                    href={`/clientes/${c.cliente_id}`}
                    className="flex items-center justify-between gap-2 rounded-md px-1 py-1 text-sm transition-colors hover:bg-accent"
                  >
                    <span className="truncate">{c.nombre}</span>
                    <span className="etiqueta shrink-0 tabular-nums text-muted-foreground">{formatPeso(c.saldo)}</span>
                  </Link>
                </li>
              ))}
              {porCobrar.clientes.length > 5 && (
                <li className="px-1 pt-1 text-xs text-muted-foreground">
                  y {porCobrar.clientes.length - 5} más…
                </li>
              )}
            </ul>
          )}
        </section>
      </div>

      {fueraDeCorte.movimientos.length > 0 && (
        <section className="superficie rounded-xl bg-card p-5" aria-labelledby="fuera-de-corte-titulo">
          <h2 id="fuera-de-corte-titulo" className="etiqueta text-xs text-muted-foreground">
            Efectivo fuera de corte · últimos {fueraDeCorte.dias} días
          </h2>
          <p className="mt-2 text-sm text-muted-foreground">
            Movimientos de efectivo que no entraron en ningún corte de caja. Explican un sobrante o
            faltante de ese día; el corte ya cerrado no se modifica.
          </p>
          <div className="mt-3 flex items-baseline justify-between">
            <span className="text-sm text-muted-foreground">Neto</span>
            <span className="font-heading text-xl font-semibold tabular-nums text-amber-text">
              {formatPesoConSigno(fueraDeCorte.netoEfectivo)}
            </span>
          </div>
          <ul className="mt-3 flex flex-col gap-1 border-t border-border pt-3">
            {fueraDeCorte.movimientos.slice(0, 8).map((m) => (
              <li key={`${m.clase}-${m.id}`} className="flex items-center justify-between gap-2 px-1 py-1 text-sm">
                <span className="min-w-0">
                  <span className="block truncate">
                    {CLASE_LABEL[m.clase]}
                    {m.referencia ? ` ${m.referencia}` : ""}
                  </span>
                  <span className="block text-xs text-muted-foreground">
                    {new Date(m.creadoEn).toLocaleString("es-MX", {
                      timeZone: ZONA_TIENDA,
                      day: "numeric",
                      month: "short",
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                    {" · "}
                    {MOTIVO_LABEL[m.motivo]}
                  </span>
                </span>
                <span className="etiqueta shrink-0 tabular-nums">{formatPesoConSigno(m.efectivo)}</span>
              </li>
            ))}
            {fueraDeCorte.movimientos.length > 8 && (
              <li className="px-1 pt-1 text-xs text-muted-foreground">
                y {fueraDeCorte.movimientos.length - 8} más…
              </li>
            )}
          </ul>
        </section>
      )}

      <div className="panel-grid flex flex-col gap-4">
        <Link
          href="/proveedores"
          className="etiqueta flex h-11 items-center justify-center gap-1.5 rounded-md border border-border text-sm text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
        >
          Ver proveedores
          <ArrowRight className="size-3.5" />
        </Link>

        <Link
          href="/reportes"
          className="etiqueta flex h-11 items-center justify-center gap-1.5 rounded-md border border-border text-sm text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
        >
          Ver reportes completos
          <ArrowRight className="size-3.5" />
        </Link>
      </div>
    </div>
  );
}

function Row({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex items-center justify-between">
      <dt className="text-muted-foreground">{k}</dt>
      <dd className="font-medium tabular-nums">{v}</dd>
    </div>
  );
}
