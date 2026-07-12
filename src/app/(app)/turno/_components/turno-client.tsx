"use client";
// Apertura/cierre de turno y corte de caja (Sprint 5 · E4). El bloqueo real
// de "no cobrar sin turno" vive en /cobro (ver cobro/page.tsx); esta
// pantalla es donde el turno realmente abre y cierra.

import { useState, useEffect, useTransition } from "react";
import { ArrowLeft, Check, Clock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ErrorBanner } from "@/components/ui/error-banner";
import { MoneyInput } from "@/components/ui/money-input";
import { cn } from "@/lib/utils";
import { formatPeso, parsePeso } from "@/lib/catalogo/formato";
import { abrirTurno, cerrarTurno, turnoAbierto, resumenTurno, type ResumenTurno } from "@/lib/turno/actions";
import type { FormaPago, Turno } from "@/lib/types";

const FORMAS_LABEL: Record<FormaPago, string> = {
  efectivo: "Efectivo",
  tarjeta: "Tarjeta",
  transferencia: "Transferencia",
};

type Step = "abrir" | "resumen" | "cerrar" | "corte";

interface Props {
  turnoInicial: Turno | null;
  resumenInicial: ResumenTurno | null;
}

export function TurnoClient({ turnoInicial, resumenInicial }: Props) {
  const [turno, setTurno] = useState(turnoInicial);
  const [resumen, setResumen] = useState(resumenInicial);
  const [step, setStep] = useState<Step>(turnoInicial ? "resumen" : "abrir");
  const [fondoStr, setFondoStr] = useState("");
  const [conteoStr, setConteoStr] = useState("");
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [turnoCerrado, setTurnoCerrado] = useState<Turno | null>(null);
  const [ventasSinTurnoCierre, setVentasSinTurnoCierre] = useState(0);

  useEffect(() => {
    async function refrescar() {
      try {
        const actual = await turnoAbierto();
        if (actual) {
          const res = await resumenTurno(actual);
          setTurno(actual);
          setResumen(res);
          // Solo forzar a ir a 'resumen' si veníamos de la pantalla de 'abrir'
          if (step === "abrir") {
            setStep("resumen");
          }
        } else {
          // Si en la base de datos no hay turno abierto pero la UI está activa,
          // nos regresamos al paso de abrir de forma automática.
          if (step === "resumen" || step === "cerrar") {
            setTurno(null);
            setResumen(null);
            setStep("abrir");
          }
        }
      } catch (e) {
        console.error("Error al refrescar el estado del turno en focus:", e);
      }
    }

    window.addEventListener("focus", refrescar);
    refrescar();

    return () => {
      window.removeEventListener("focus", refrescar);
    };
  }, [step, turno]);

  function handleAbrir() {
    const fondo = parsePeso(fondoStr);
    if (fondo == null) {
      setError("Escribe un fondo inicial válido.");
      return;
    }
    setError(null);
    startTransition(async () => {
      try {
        const nuevo = await abrirTurno(fondo);
        setTurno(nuevo);
        setResumen({
          numVentas: 0,
          totalVentas: 0,
          totalesFormaPago: {},
          totalesAbonos: {},
          totalDevoluciones: 0,
          efectivoEsperado: nuevo.fondo_inicial,
          ventasSinTurno: 0,
        });
        setFondoStr("");
        setStep("resumen");
      } catch (e) {
        setError(e instanceof Error ? e.message : "Error al abrir el turno.");
      }
    });
  }

  function irACerrar() {
    setError(null);
    setConteoStr("");
    setStep("cerrar");
  }

  function handleCerrar() {
    if (!turno) return;
    const conteo = parsePeso(conteoStr);
    if (conteo == null) {
      setError("Escribe el efectivo contado.");
      return;
    }
    setError(null);
    startTransition(async () => {
      try {
        const cerrado = await cerrarTurno(turno.id, conteo);
        setVentasSinTurnoCierre(resumen?.ventasSinTurno ?? 0);
        setTurnoCerrado(cerrado);
        setStep("corte");
      } catch (e) {
        setError(e instanceof Error ? e.message : "Error al cerrar el turno.");
      }
    });
  }

  function nuevoTurno() {
    setTurno(null);
    setResumen(null);
    setTurnoCerrado(null);
    setError(null);
    setStep("abrir");
  }

  if (step === "abrir") {
    return (
      <section className="mx-auto flex w-full max-w-sm flex-col gap-4 rounded-xl border border-border bg-card p-6">
        <div className="flex flex-col items-center gap-2 text-center">
          <div className="flex size-12 items-center justify-center rounded-full border border-border text-muted-foreground">
            <Clock className="size-6" />
          </div>
          <h2 className="font-heading text-lg font-semibold">Abrir turno</h2>
          <p className="text-sm text-muted-foreground">
            Captura el fondo inicial de caja para empezar a cobrar.
          </p>
        </div>

        <div className="flex flex-col gap-2">
          <label htmlFor="fondo" className="text-xs text-muted-foreground">
            Fondo inicial
          </label>
          <MoneyInput id="fondo" value={fondoStr} onChange={setFondoStr} onEnter={handleAbrir} />
        </div>

        {error && <ErrorBanner>{error}</ErrorBanner>}

        <Button onClick={handleAbrir} disabled={!fondoStr || pending} className="h-12 w-full text-base">
          {pending ? "Abriendo…" : "Abrir turno"}
        </Button>
      </section>
    );
  }

  if (step === "resumen" && turno) {
    return (
      <div className="mx-auto flex w-full max-w-sm flex-col gap-4">
        <section className="rounded-xl border border-border bg-card p-5">
          <div className="flex items-center justify-between">
            <span className="mono text-[11px] text-muted-foreground">Turno abierto</span>
            <span className="mono text-[11px] text-muted-foreground">
              Desde {new Date(turno.apertura).toLocaleTimeString("es-MX", { hour: "2-digit", minute: "2-digit" })}
            </span>
          </div>

          <div className="mt-4 flex items-baseline justify-between">
            <span className="text-sm text-muted-foreground">Fondo inicial</span>
            <span className="font-heading text-lg font-semibold tabular-nums">{formatPeso(turno.fondo_inicial)}</span>
          </div>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="text-sm text-muted-foreground">Ventas del turno</span>
            <span className="mono text-sm tabular-nums">{resumen?.numVentas ?? 0}</span>
          </div>
          <div className="mt-1 flex items-baseline justify-between">
            <span className="text-sm text-muted-foreground">Total cobrado</span>
            <span className="font-heading text-xl font-semibold tabular-nums">{formatPeso(resumen?.totalVentas ?? 0)}</span>
          </div>

          {resumen && Object.keys(resumen.totalesFormaPago).length > 0 && (
            <div className="mt-3 flex flex-col gap-1 border-t border-border pt-3">
              {(Object.entries(resumen.totalesFormaPago) as [FormaPago, number][]).map(([forma, monto]) => (
                <div key={forma} className="flex items-center justify-between text-xs text-muted-foreground">
                  <span>{FORMAS_LABEL[forma]}</span>
                  <span className="mono tabular-nums">{formatPeso(monto)}</span>
                </div>
              ))}
            </div>
          )}

          {resumen && Object.keys(resumen.totalesAbonos).length > 0 && (
            <div className="mt-3 flex flex-col gap-1 border-t border-border pt-3">
              <span className="mono text-[10px] uppercase text-muted-foreground">Abonos de crédito</span>
              {(Object.entries(resumen.totalesAbonos) as [FormaPago, number][]).map(([forma, monto]) => (
                <div key={forma} className="flex items-center justify-between text-xs text-muted-foreground">
                  <span>{FORMAS_LABEL[forma]}</span>
                  <span className="mono tabular-nums">{formatPeso(monto)}</span>
                </div>
              ))}
            </div>
          )}

          {resumen && resumen.totalDevoluciones > 0 && (
            <div className="mt-3 flex items-center justify-between border-t border-border pt-3 text-xs text-muted-foreground">
              <span>Devoluciones (efectivo)</span>
              <span className="mono tabular-nums text-destructive">−{formatPeso(resumen.totalDevoluciones)}</span>
            </div>
          )}

          {resumen && (
            <div className="mt-3 flex items-baseline justify-between border-t border-border pt-3">
              <span className="text-sm text-muted-foreground">Efectivo esperado en caja</span>
              <span className="font-heading text-lg font-semibold tabular-nums">{formatPeso(resumen.efectivoEsperado)}</span>
            </div>
          )}

          {resumen && resumen.ventasSinTurno > 0 && (
            <p className="mt-3 rounded-md border border-warning/40 bg-warning/10 px-3 py-2 text-xs text-warning">
              {resumen.ventasSinTurno} venta{resumen.ventasSinTurno !== 1 ? "s" : ""} en este rango de tiempo sin turno asignado.
            </p>
          )}
        </section>

        <Button onClick={irACerrar} variant="outline" className="h-12 w-full text-base">
          Cerrar turno
        </Button>
      </div>
    );
  }

  if (step === "cerrar") {
    return (
      <div className="mx-auto flex w-full max-w-sm flex-col gap-4">
        <button
          type="button"
          onClick={() => setStep("resumen")}
          className="flex items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground"
        >
          <ArrowLeft className="size-4" />
          Volver
        </button>

        <section className="flex flex-col gap-4 rounded-xl border border-border bg-card p-6">
          <div>
            <h2 className="font-heading text-lg font-semibold">Cerrar turno</h2>
            <p className="text-sm text-muted-foreground">
              Cuenta el efectivo físico en caja y captúralo aquí.
            </p>
          </div>

          <div className="flex flex-col gap-2">
            <label htmlFor="conteo" className="text-xs text-muted-foreground">
              Efectivo contado
            </label>
            <MoneyInput id="conteo" value={conteoStr} onChange={setConteoStr} onEnter={handleCerrar} />
          </div>

          {error && <ErrorBanner>{error}</ErrorBanner>}

          <Button onClick={handleCerrar} disabled={!conteoStr || pending} className="h-12 w-full text-base">
            {pending ? "Cerrando…" : "Confirmar cierre"}
          </Button>
        </section>
      </div>
    );
  }

  if (step === "corte" && turnoCerrado) {
    const diferencia = turnoCerrado.diferencia ?? 0;
    return (
      <div className="mx-auto flex w-full max-w-sm flex-col items-center gap-3 rounded-xl border border-border bg-card p-6 text-center">
        <div className="flex size-12 items-center justify-center rounded-full border border-primary/30 bg-primary/10 text-primary">
          <Check className="size-6" />
        </div>
        <h2 className="font-heading text-lg font-semibold">Turno cerrado</h2>

        <div className="flex w-full flex-col gap-1.5 border-t border-border pt-3">
          <div className="flex items-baseline justify-between text-sm">
            <span className="text-muted-foreground">Fondo inicial</span>
            <span className="mono tabular-nums">{formatPeso(turnoCerrado.fondo_inicial)}</span>
          </div>
          {(Object.entries(turnoCerrado.totales_forma_pago ?? {}) as [FormaPago, number][]).map(([forma, monto]) => (
            <div key={forma} className="flex items-baseline justify-between text-sm">
              <span className="text-muted-foreground">{FORMAS_LABEL[forma]}</span>
              <span className="mono tabular-nums">{formatPeso(monto)}</span>
            </div>
          ))}
          {(Object.entries(turnoCerrado.total_abonos ?? {}) as [FormaPago, number][]).map(([forma, monto]) => (
            <div key={`abono-${forma}`} className="flex items-baseline justify-between text-sm">
              <span className="text-muted-foreground">Abono {FORMAS_LABEL[forma].toLowerCase()}</span>
              <span className="mono tabular-nums">{formatPeso(monto)}</span>
            </div>
          ))}
          {(turnoCerrado.total_devoluciones ?? 0) > 0 && (
            <div className="flex items-baseline justify-between text-sm">
              <span className="text-muted-foreground">Devoluciones (efectivo)</span>
              <span className="mono tabular-nums text-destructive">−{formatPeso(turnoCerrado.total_devoluciones ?? 0)}</span>
            </div>
          )}
          <div className="flex items-baseline justify-between text-sm">
            <span className="text-muted-foreground">Efectivo esperado</span>
            <span className="mono tabular-nums">{formatPeso(turnoCerrado.efectivo_esperado ?? 0)}</span>
          </div>
          <div className="flex items-baseline justify-between text-sm">
            <span className="text-muted-foreground">Efectivo contado</span>
            <span className="mono tabular-nums">{formatPeso(turnoCerrado.conteo_efectivo ?? 0)}</span>
          </div>
        </div>

        <div className="flex w-full items-baseline justify-between border-t border-border pt-3">
          <span className="text-sm font-medium">Diferencia</span>
          <span
            className={cn(
              "font-heading text-2xl font-semibold tabular-nums",
              diferencia < 0 ? "text-destructive" : diferencia > 0 ? "text-warning" : "text-success",
            )}
          >
            {formatPeso(diferencia)}
          </span>
        </div>

        {ventasSinTurnoCierre > 0 && (
          <p className="w-full rounded-md border border-warning/40 bg-warning/10 px-3 py-2 text-xs text-warning">
            {ventasSinTurnoCierre} venta{ventasSinTurnoCierre !== 1 ? "s" : ""} de este turno quedaron sin asignar — revísalas.
          </p>
        )}

        <Button onClick={nuevoTurno} className="h-12 w-full text-base">
          Abrir nuevo turno
        </Button>
      </div>
    );
  }

  return null;
}
