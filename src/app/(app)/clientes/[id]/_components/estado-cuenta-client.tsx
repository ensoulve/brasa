"use client";
// Estado de cuenta de un cliente (Sprint 7): saldo, historial de cargos/abonos,
// y el abono (dinero-verdad, pasa por el RPC registrar_abono; offline se encola
// con idempotencia igual que una venta). "Recordar por WhatsApp" arma un wa.me
// con el saldo — el mismo patrón que el ticket digital del cobro.

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { ArrowLeft, Banknote, CreditCard, ArrowLeftRight, MessageSquare, Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ErrorBanner } from "@/components/ui/error-banner";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { formatPeso, parsePeso } from "@/lib/catalogo/formato";
import { registrarAbono, type EstadoDeCuenta } from "@/lib/cliente/actions";
import { encolarAbono, esErrorDeRed } from "@/lib/offline/cola";
import type { FormaPago, MovimientoCuenta } from "@/lib/types";

const TIMEOUT_RED_MS = 8_000;

function conTimeout<T>(promesa: Promise<T>, ms: number): Promise<T> {
  return Promise.race([
    promesa,
    new Promise<never>((_, reject) =>
      setTimeout(() => reject(new DOMException("Tiempo de espera agotado.", "AbortError")), ms),
    ),
  ]);
}

const FORMAS: { value: FormaPago; label: string; icon: typeof Banknote }[] = [
  { value: "efectivo", label: "Efectivo", icon: Banknote },
  { value: "tarjeta", label: "Tarjeta", icon: CreditCard },
  { value: "transferencia", label: "Transferencia", icon: ArrowLeftRight },
];

const FORMA_LABEL: Record<FormaPago, string> = {
  efectivo: "Efectivo",
  tarjeta: "Tarjeta",
  transferencia: "Transferencia",
};

type MovimientoLocal = MovimientoCuenta & { pendiente?: boolean };

interface Props {
  estadoInicial: EstadoDeCuenta;
  negocio: string;
}

export function EstadoCuentaClient({ estadoInicial, negocio }: Props) {
  const { cliente } = estadoInicial;
  const [movimientos, setMovimientos] = useState<MovimientoLocal[]>(estadoInicial.movimientos);
  const [saldo, setSaldo] = useState(estadoInicial.saldo);

  const [montoStr, setMontoStr] = useState("");
  const [forma, setForma] = useState<FormaPago>("efectivo");
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState(false);

  const monto = montoStr.trim() ? parsePeso(montoStr) : null;
  const puedeAbonar = monto != null && monto > 0;

  function aplicarLocal(mov: MovimientoLocal) {
    setMovimientos((prev) => [mov, ...prev]);
    setSaldo((prev) => prev - mov.monto); // un abono baja el saldo
    setMontoStr("");
    setOk(true);
    setTimeout(() => setOk(false), 2500);
  }

  function abonar() {
    if (!puedeAbonar || monto == null) return;
    setError(null);
    const idempotencia = crypto.randomUUID();
    const creadoEn = new Date().toISOString();

    // Fila optimista para el historial (offline o mientras vuelve el servidor).
    const sintetico: MovimientoLocal = {
      id: idempotencia,
      tenant_id: cliente.tenant_id,
      cliente_id: cliente.id,
      venta_id: null,
      abono_id: null,
      turno_id: null,
      tipo: "abono",
      monto,
      forma,
      cajero_id: null,
      idempotencia,
      created_at: creadoEn,
    };

    async function encolar() {
      await encolarAbono(cliente.id, monto!, forma);
      aplicarLocal({ ...sintetico, pendiente: true });
    }

    startTransition(async () => {
      if (!navigator.onLine) {
        try { await encolar(); } catch { setError("No se pudo guardar el abono localmente."); }
        return;
      }
      try {
        const mov = await conTimeout(
          registrarAbono(cliente.id, monto, forma, { idempotencia, creadoEn }),
          TIMEOUT_RED_MS,
        );
        aplicarLocal(mov as MovimientoLocal);
      } catch (e) {
        if (esErrorDeRed(e)) {
          try { await encolar(); } catch { setError("No se pudo guardar el abono localmente."); }
          return;
        }
        setError(e instanceof Error ? e.message : "Error al registrar el abono.");
      }
    });
  }

  const whatsappUrl = useMemo(() => {
    const tel = (cliente.telefono ?? "").replace(/\D/g, "");
    if (tel.length !== 10) return null;
    const mensaje =
      `Hola ${cliente.nombre}, le recordamos su saldo pendiente en ${negocio}: ${formatPeso(saldo)}. ¡Gracias!`;
    return `https://wa.me/52${tel}?text=${encodeURIComponent(mensaje)}`;
  }, [cliente.telefono, cliente.nombre, negocio, saldo]);

  const sobreLimite = cliente.limite_credito != null && saldo > cliente.limite_credito;

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-4">
      <Link
        href="/clientes"
        className="flex items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground"
      >
        <ArrowLeft className="size-4" />
        Volver a clientes
      </Link>

      {/* Encabezado: cliente + saldo */}
      <section className="rounded-xl border border-border bg-card p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="font-heading text-lg font-semibold">{cliente.nombre}</h2>
            <p className="mono text-[11px] text-muted-foreground">
              {cliente.telefono ?? "Sin teléfono"}
              {cliente.limite_credito != null ? ` · límite ${formatPeso(cliente.limite_credito)}` : " · sin límite"}
            </p>
          </div>
          <div className="text-right">
            <p className="mono text-[11px] text-muted-foreground">Saldo</p>
            <p className={cn("font-heading text-3xl font-semibold tabular-nums", saldo > 0 && "text-warning")}>
              {formatPeso(saldo)}
            </p>
          </div>
        </div>

        {sobreLimite && (
          <p className="mt-3 rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">
            El saldo supera el límite de crédito.
          </p>
        )}

        {whatsappUrl && (
          <a
            href={whatsappUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-4 inline-flex h-11 items-center gap-2 rounded-md border border-border px-3 text-sm text-muted-foreground transition-colors hover:bg-accent"
          >
            <MessageSquare className="size-4" />
            Recordar por WhatsApp
          </a>
        )}
      </section>

      {/* Abonar */}
      <section className="rounded-xl border border-border bg-card p-5">
        <h3 className="mb-3 font-heading text-base font-semibold">Registrar abono</h3>
        <div className="flex flex-col gap-3">
          <div className="grid grid-cols-3 gap-2">
            {FORMAS.map(({ value, label, icon: Icon }) => (
              <button
                key={value}
                type="button"
                onClick={() => setForma(value)}
                className={cn(
                  "flex h-14 flex-col items-center justify-center gap-1 rounded-lg border text-xs font-medium transition-colors",
                  forma === value
                    ? "border-primary bg-accent text-foreground"
                    : "border-border text-muted-foreground hover:bg-accent",
                )}
              >
                <Icon className="size-4" />
                {label}
              </button>
            ))}
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="abono-monto" className="text-xs text-muted-foreground">Monto del abono</label>
            <div className="relative max-w-xs">
              <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground">$</span>
              <Input
                id="abono-monto"
                type="text"
                inputMode="decimal"
                placeholder="0.00"
                value={montoStr}
                onChange={(e) => setMontoStr(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter" && puedeAbonar) abonar(); }}
                className="h-11 pl-7 font-mono"
              />
            </div>
          </div>

          {error && <ErrorBanner>{error}</ErrorBanner>}
          {ok && (
            <p className="flex items-center gap-1.5 text-sm text-primary">
              <Check className="size-4" /> Abono registrado.
            </p>
          )}

          <Button onClick={abonar} disabled={!puedeAbonar || pending} className="h-11 w-fit">
            {pending ? "Registrando…" : "Registrar abono"}
          </Button>
        </div>
      </section>

      {/* Historial */}
      <section className="rounded-xl border border-border bg-card">
        <div className="border-b border-border px-5 py-3">
          <h3 className="font-heading text-base font-semibold">Movimientos</h3>
        </div>
        {movimientos.length === 0 ? (
          <p className="px-5 py-8 text-center text-sm text-muted-foreground">
            Sin movimientos todavía.
          </p>
        ) : (
          <ul className="divide-y divide-border">
            {movimientos.map((m) => (
              <li key={m.id} className="flex items-center justify-between gap-3 px-5 py-3">
                <div className="min-w-0">
                  <p className="text-sm font-medium">
                    {m.tipo === "cargo" ? "Cargo (venta a crédito)" : `Abono · ${m.forma ? FORMA_LABEL[m.forma] : ""}`}
                    {m.pendiente && (
                      <span className="ml-2 mono text-[10px] text-primary uppercase">Pendiente</span>
                    )}
                  </p>
                  <p className="mono text-[11px] text-muted-foreground">
                    {new Date(m.created_at).toLocaleString("es-MX", {
                      day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit",
                    })}
                  </p>
                </div>
                <span
                  className={cn(
                    "mono shrink-0 text-sm font-medium tabular-nums",
                    m.tipo === "cargo" ? "text-foreground" : "text-primary",
                  )}
                >
                  {m.tipo === "cargo" ? "+" : "−"}{formatPeso(m.monto)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
