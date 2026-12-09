"use client";
// Estado de cuenta de un cliente (Sprint 7): saldo, historial de cargos/abonos,
// y el abono (dinero-verdad, pasa por el RPC registrar_abono; offline se encola
// con idempotencia igual que una venta). "Recordar por WhatsApp" arma un wa.me
// con el saldo — el mismo patrón que el ticket digital del cobro.
//
// Endurecimiento del review:
//  * Saldo a favor: si el abono excede la deuda, se pide una confirmación de un
//    paso antes de reenviar con el flag (espejo del sobregiro de una venta).
//  * Liquidar: abona el saldo EXACTO (el monto lo calcula el servidor) — quita
//    la causa común de sobrepago.
//  * Revertir: un abono equivocado se deshace (solo dueño-admin) con un
//    movimiento compensatorio; el original queda intacto en el historial.

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { ArrowLeft, Banknote, CreditCard, ArrowLeftRight, MessageSquare, Check, Undo2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ErrorBanner } from "@/components/ui/error-banner";
import { Input } from "@/components/ui/input";
import { KeyHint } from "@/components/ui/key-hint";
import { cn } from "@/lib/utils";
import { formatPeso, parsePeso } from "@/lib/catalogo/formato";
import { registrarAbono, revertirAbono, liquidarCuenta, type EstadoDeCuenta } from "@/lib/cliente/actions";
import { encolarAbono, esErrorDeRed } from "@/lib/offline/cola";
import { registrarAbonoLocal } from "@/lib/offline/turno-local";
import type { FormaPago, MovimientoCuenta } from "@/lib/types";
import { desenvolver, mensajeDeError } from "@/lib/acciones/resultado";

const TIMEOUT_RED_MS = 8_000;
// Movimientos: se pintan por tajadas (AGENTS.md, "No renderices listas largas
// completas"); el saldo ya viene calculado sobre todos.
const PAGINA = 50;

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

// cargo (+) y reverso_abono (+, deshace el abono) suman; abono y nota_credito
// (−, devolución a crédito) restan.
function signoMovimiento(tipo: MovimientoCuenta["tipo"]): 1 | -1 {
  return tipo === "abono" || tipo === "nota_credito" ? -1 : 1;
}

interface Props {
  estadoInicial: EstadoDeCuenta;
  negocio: string;
  esDueno: boolean;
}

export function EstadoCuentaClient({ estadoInicial, negocio, esDueno }: Props) {
  const { cliente } = estadoInicial;
  const [movimientos, setMovimientos] = useState<MovimientoLocal[]>(estadoInicial.movimientos);
  const [saldo, setSaldo] = useState(estadoInicial.saldo);
  const [visibles, setVisibles] = useState(PAGINA);

  const [montoStr, setMontoStr] = useState("");
  const [forma, setForma] = useState<FormaPago>("efectivo");
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState(false);

  // Confirmación de saldo a favor (un paso): guarda cuántos centavos quedarían
  // a favor mientras espera el "Confirmar" del cajero.
  const [aFavorPend, setAFavorPend] = useState<number | null>(null);
  // Qué abono se está revirtiendo (para deshabilitar solo su botón).
  const [revirtiendoId, setRevirtiendoId] = useState<string | null>(null);

  // Accesibilidad de teclado (auditoría 8-jul): foco nativo real (roving)
  // para la rejilla de forma de pago — mismo patrón que /cobro. montoRef es
  // el "reposo" de esta pantalla: ahí regresa el foco al cancelar/cerrar el
  // aviso de saldo a favor, y donde ya empieza autoFocus al cargar.
  const formaBtnRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const montoRef = useRef<HTMLInputElement>(null);
  const confirmarAFavorRef = useRef<HTMLButtonElement>(null);

  // El panel de saldo a favor es una confirmación que interrumpe el flujo
  // (alertdialog, no dialog genérico) — al aparecer, el foco entra solo al
  // botón primario ("Confirmar"), igual que un cuadro de confirmación nativo.
  useEffect(() => {
    if (aFavorPend != null) confirmarAFavorRef.current?.focus();
  }, [aFavorPend]);

  function cerrarAvisoAFavor() {
    setAFavorPend(null);
    montoRef.current?.focus();
  }

  function handleFormaKeyDown(e: React.KeyboardEvent<HTMLButtonElement>, index: number) {
    let next = index;
    if (e.key === "ArrowRight") next = (index + 1) % FORMAS.length;
    else if (e.key === "ArrowLeft") next = (index - 1 + FORMAS.length) % FORMAS.length;
    else return;
    e.preventDefault();
    formaBtnRefs.current[next]?.focus();
  }

  const monto = montoStr.trim() ? parsePeso(montoStr) : null;
  const puedeAbonar = monto != null && monto > 0;

  // Abonos ya revertidos: sus reversos apuntan a ellos vía revierte_a. Un abono
  // revertido ya no ofrece el botón de revertir.
  const revertidos = useMemo(
    () =>
      new Set(
        movimientos
          .filter((m) => m.tipo === "reverso_abono" && m.revierte_a)
          .map((m) => m.revierte_a as string),
      ),
    [movimientos],
  );

  function aplicarAbonoLocal(mov: MovimientoLocal) {
    setMovimientos((prev) => [mov, ...prev]);
    setSaldo((prev) => prev - mov.monto); // un abono baja el saldo
    setMontoStr("");
    setAFavorPend(null);
    setOk(true);
    setTimeout(() => setOk(false), 2500);
    // Reposo de la pantalla: listo para el siguiente abono sin tocar el mouse.
    montoRef.current?.focus();
  }

  // Paso 1: valida y, si el abono deja saldo a favor, pide confirmación en vez
  // de registrar. Paso 2 (confirmar) reentra con permitir=true.
  function abonar(permitir = false) {
    if (!puedeAbonar || monto == null) return;
    setError(null);

    if (!permitir && monto > saldo) {
      setAFavorPend(monto - saldo); // dispara la confirmación de un paso
      return;
    }

    setAFavorPend(null);
    const idempotencia = crypto.randomUUID();
    const creadoEn = new Date().toISOString();

    const sintetico: MovimientoLocal = {
      id: idempotencia,
      tenant_id: cliente.tenant_id,
      cliente_id: cliente.id,
      venta_id: null,
      abono_id: null,
      turno_id: null,
      fuera_de_corte: false,
      tipo: "abono",
      monto,
      forma,
      cajero_id: null,
      idempotencia,
      revierte_a: null,
      created_at: creadoEn,
    };

    async function encolar() {
      await encolarAbono(cliente.id, monto!, forma, { permitirSaldoAFavor: permitir });
      aplicarAbonoLocal({ ...sintetico, pendiente: true });
      await registrarAbonoLocal(forma, monto!);
    }

    startTransition(async () => {
      if (!navigator.onLine) {
        try { await encolar(); } catch { setError("No se pudo guardar el abono localmente."); }
        return;
      }
      try {
        const mov = desenvolver(await conTimeout(
          registrarAbono(cliente.id, monto, forma, { idempotencia, creadoEn, permitirSaldoAFavor: permitir }),
          TIMEOUT_RED_MS,
        ));
        aplicarAbonoLocal(mov as MovimientoLocal);
        await registrarAbonoLocal(forma, monto);
      } catch (e) {
        if (esErrorDeRed(e)) {
          try { await encolar(); } catch { setError("No se pudo guardar el abono localmente."); }
          return;
        }
        setError(mensajeDeError(e, "Error al registrar el abono."));
      }
    });
  }

  // Liquidar: abona el saldo EXACTO. El servidor calcula el monto desde
  // saldo_cliente (no el cliente). Online-only: sin conexión, el cajero puede
  // teclear el importe a mano.
  function liquidar() {
    if (saldo <= 0) return;
    setError(null);
    if (!navigator.onLine) {
      setError("Para liquidar necesitas conexión. Sin internet, registra el abono a mano.");
      return;
    }
    startTransition(async () => {
      try {
        const mov = desenvolver(await conTimeout(liquidarCuenta(cliente.id, forma), TIMEOUT_RED_MS));
        aplicarAbonoLocal(mov as MovimientoLocal);
      } catch (e) {
        setError(mensajeDeError(e, "Error al liquidar la cuenta."));
      }
    });
  }

  // Revertir un abono (solo dueño-admin): registra el reverso compensatorio y
  // suma de vuelta al saldo. El abono original queda intacto en el historial.
  function revertir(abono: MovimientoLocal) {
    setError(null);
    setRevirtiendoId(abono.id);
    startTransition(async () => {
      try {
        const rev = desenvolver(await revertirAbono(abono.id, cliente.id));
        setMovimientos((prev) => [rev as MovimientoLocal, ...prev]);
        setSaldo((prev) => prev + rev.monto); // el reverso deshace el abono
      } catch (e) {
        setError(mensajeDeError(e, "Error al revertir el abono."));
      } finally {
        setRevirtiendoId(null);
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
  const aFavor = saldo < 0;

  return (
    <div className="flex w-full max-w-2xl flex-col gap-4">
      <Link
        href="/clientes"
        className="flex items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground"
      >
        <ArrowLeft className="size-4" />
        Volver a clientes
      </Link>

      {/* Encabezado: cliente + saldo */}
      <section className="clay-panel rounded-xl bg-card p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="font-heading text-base font-semibold">{cliente.nombre}</h2>
            <p className="mono text-[11px] text-muted-foreground">
              {cliente.telefono ?? "Sin teléfono"}
              {cliente.limite_credito != null ? ` · límite ${formatPeso(cliente.limite_credito)}` : " · sin límite"}
            </p>
          </div>
          <div className="text-right">
            <p className="mono text-[11px] text-muted-foreground">{aFavor ? "Saldo a favor" : "Saldo"}</p>
            <p className={cn("font-heading text-3xl font-semibold tabular-nums", saldo > 0 && "text-amber-text")}>
              {formatPeso(Math.abs(saldo))}
            </p>
          </div>
        </div>

        {sobreLimite && (
          <p className="mt-3 rounded-md border border-destructive/40 bg-destructive/3 px-3 py-2 text-xs text-destructive">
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
      <section className="clay-panel rounded-xl bg-card p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-heading text-base font-semibold">Registrar abono</h3>
          {saldo > 0 && (
            <Button
              type="button"
              variant="outline"
              className="h-11"
              disabled={pending}
              onClick={liquidar}
            >
              Liquidar {formatPeso(saldo)}
            </Button>
          )}
        </div>
        <div className="flex flex-col gap-3">
          <div className="grid grid-cols-3 gap-2">
            {FORMAS.map(({ value, label, icon: Icon }, i) => (
              <button
                key={value}
                ref={(el) => { formaBtnRefs.current[i] = el; }}
                type="button"
                onClick={() => setForma(value)}
                onKeyDown={(e) => handleFormaKeyDown(e, i)}
                className={cn(
                  "flex h-14 flex-col items-center justify-center gap-1 rounded-lg border text-xs font-medium transition-colors",
                  "focus-visible:outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50",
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
                ref={montoRef}
                id="abono-monto"
                type="text"
                inputMode="decimal"
                placeholder="0.00"
                value={montoStr}
                onChange={(e) => { setMontoStr(e.target.value); setAFavorPend(null); }}
                onKeyDown={(e) => { if (e.key === "Enter" && puedeAbonar) abonar(); }}
                className="h-11 pl-7 font-mono"
                autoFocus
              />
            </div>
          </div>

          {error && <ErrorBanner>{error}</ErrorBanner>}
          {ok && (
            <p className="flex items-center gap-1.5 text-sm text-primary">
              <Check className="size-4" /> Movimiento registrado.
            </p>
          )}

          {aFavorPend != null ? (
            // Confirmación de un paso: el abono deja saldo a favor del cliente.
            // alertdialog (no dialog genérico): interrumpe para pedir sí/no,
            // como un confirm() nativo — el foco entra solo al botón primario
            // (efecto de arriba) y Esc cierra devolviendo el foco al monto.
            <div
              role="alertdialog"
              aria-label="Confirmar abono con saldo a favor"
              onKeyDown={(e) => { if (e.key === "Escape") { e.preventDefault(); cerrarAvisoAFavor(); } }}
              className="flex flex-col gap-2 rounded-md border border-warning/40 bg-warning/5 p-3"
            >
              <p className="text-sm text-foreground">
                Este abono deja <span className="font-semibold">{formatPeso(aFavorPend)}</span> a favor del cliente.
                ¿Confirmar?
              </p>
              <div className="flex items-center gap-2">
                <Button ref={confirmarAFavorRef} onClick={() => abonar(true)} disabled={pending} className="clay-cta h-11 w-fit">
                  {pending ? "Registrando…" : "Confirmar abono a favor"}
                </Button>
                <Button
                  variant="ghost"
                  onClick={cerrarAvisoAFavor}
                  disabled={pending}
                  className="h-11 w-fit gap-1.5"
                >
                  Cancelar <KeyHint>Esc</KeyHint>
                </Button>
              </div>
            </div>
          ) : (
            <Button onClick={() => abonar()} disabled={!puedeAbonar || pending} className="clay-cta h-11 w-fit gap-2">
              {pending ? "Registrando…" : (<>Registrar abono <KeyHint>Enter</KeyHint></>)}
            </Button>
          )}
        </div>
      </section>

      {/* Historial */}
      <section className="clay-panel rounded-xl bg-card">
        <div className="border-b border-border px-5 py-3">
          <h3 className="font-heading text-base font-semibold">Movimientos</h3>
        </div>
        {movimientos.length === 0 ? (
          <p className="px-5 py-8 text-center text-sm text-muted-foreground">
            Sin movimientos todavía.
          </p>
        ) : (
          // Lista larga (Spec §4, criterio de densidad): renglón discreto
          // (solo sombra externa) en vez del relieve completo — el panel de
          // arriba ya lleva el relieve, aquí solo se quiere textura, no ruido.
          <>
            <ul className="flex flex-col gap-2 p-3">
              {movimientos.slice(0, visibles).map((m) => {
                const esReverso = m.tipo === "reverso_abono";
                const puedeRevertir =
                  esDueno && m.tipo === "abono" && !m.pendiente && !revertidos.has(m.id);
                return (
                  <li key={m.id} className="clay-renglon-discreto flex items-center justify-between gap-3 rounded-lg bg-card px-4 py-3">
                    <div className="min-w-0">
                      <p className="text-sm font-medium">
                        {m.tipo === "cargo"
                          ? "Cargo (venta a crédito)"
                          : m.tipo === "nota_credito"
                            ? "Nota de crédito (devolución)"
                            : esReverso
                              ? `Reverso de abono · ${m.forma ? FORMA_LABEL[m.forma] : ""}`
                              : `Abono · ${m.forma ? FORMA_LABEL[m.forma] : ""}`}
                        {m.pendiente && (
                          <span className="ml-2 mono text-[11px] text-primary uppercase">Pendiente</span>
                        )}
                        {m.tipo === "abono" && revertidos.has(m.id) && (
                          <span className="ml-2 mono text-[11px] text-muted-foreground uppercase">Revertido</span>
                        )}
                      </p>
                      <p className="mono text-[11px] text-muted-foreground">
                        {new Date(m.created_at).toLocaleString("es-MX", {
                          day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit",
                        })}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-3">
                      <span
                        className={cn(
                          "mono text-sm font-medium tabular-nums",
                          m.tipo === "abono" || m.tipo === "nota_credito" ? "text-primary" : esReverso ? "text-muted-foreground" : "text-foreground",
                        )}
                      >
                        {signoMovimiento(m.tipo) > 0 ? "+" : "−"}{formatPeso(m.monto)}
                      </span>
                      {puedeRevertir && (
                        <Button
                          variant="ghost"
                          className="h-11 gap-1.5 text-muted-foreground"
                          disabled={pending && revirtiendoId === m.id}
                          onClick={() => revertir(m)}
                          title="Deshacer este abono"
                        >
                          <Undo2 className="size-4" />
                          {pending && revirtiendoId === m.id ? "Revirtiendo…" : "Revertir"}
                        </Button>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
            {movimientos.length > visibles && (
              <div className="flex justify-center border-t border-border p-3">
                <Button variant="outline" onClick={() => setVisibles((v) => v + PAGINA)} className="h-11">
                  Mostrar más ({movimientos.length - visibles} restantes)
                </Button>
              </div>
            )}
          </>
        )}
      </section>
    </div>
  );
}
