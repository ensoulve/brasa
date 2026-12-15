"use client";
// Entrada/salida de efectivo sin salir de Cobro (Sprint 21 · B). Antes solo se
// podía desde /turno, dentro de una sección secundaria: para anotar "le di $50
// al repartidor" la cajera abandonaba la venta en curso.
//
// Mismas reglas que /turno (monto > 0, motivo obligatorio en salida) y la
// misma puerta de escritura: registrar_movimiento_caja() vía la acción de
// siempre, con respaldo offline (src/lib/offline/movimiento-caja.ts). Modal
// real: foco atrapado, Escape cierra, Enter guarda, todo ≥44px (mismo patrón
// que ProductoLibre).

import { useEffect, useRef, useState } from "react";
import { ArrowDownToLine, ArrowUpFromLine } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { MoneyInput } from "@/components/ui/money-input";
import { ErrorBanner } from "@/components/ui/error-banner";
import { cn } from "@/lib/utils";
import { formatPeso, parsePeso } from "@/lib/catalogo/formato";
import { mensajeDeError } from "@/lib/acciones/resultado";
import {
  registrarMovimientoCajaConRespaldo,
  resolverTurnoParaMovimiento,
  type TurnoParaMovimiento,
} from "@/lib/offline/movimiento-caja";
import { puedeOperarTurno } from "@/lib/turno/permiso";
import { CampoBusqueda } from "./campo-busqueda";

type Tipo = "entrada" | "salida";

interface Props {
  abierto: boolean;
  onCerrar: () => void;
  // Para la regla de /turno: entradas y salidas son de quien abrió el turno
  // o del dueño (el servidor rechaza las demás).
  usuarioId: string;
  esDueno: boolean;
}

const SELECTOR_FOCUSABLES =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

// Estado del turno al abrir el modal: se pregunta cada vez (puede haberse
// cerrado desde otra caja desde que se cargó Cobro).
type EstadoTurno =
  | { fase: "buscando" }
  | { fase: "listo"; turno: TurnoParaMovimiento }
  | { fase: "sin_turno" }
  | { fase: "ajeno" }
  | { fase: "error"; mensaje: string };

export function MovimientoCajaDialogo({ abierto, onCerrar, usuarioId, esDueno }: Props) {
  const [tipo, setTipo] = useState<Tipo>("salida");
  const [montoStr, setMontoStr] = useState("");
  const [motivo, setMotivo] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [estadoTurno, setEstadoTurno] = useState<EstadoTurno>({ fase: "buscando" });
  const panelRef = useRef<HTMLDivElement>(null);
  const disparadorRef = useRef<HTMLElement | null>(null);

  // Cada apertura empieza limpia (ajuste durante el render, no en el efecto:
  // regla react-hooks/set-state-in-effect).
  const [abiertoPrevio, setAbiertoPrevio] = useState(abierto);
  if (abierto !== abiertoPrevio) {
    setAbiertoPrevio(abierto);
    if (abierto) {
      setTipo("salida");
      setMontoStr("");
      setMotivo("");
      setError(null);
      setOcupado(false);
      setEstadoTurno({ fase: "buscando" });
    }
  }

  useEffect(() => {
    if (!abierto) return;
    let vivo = true;
    disparadorRef.current = document.activeElement as HTMLElement | null;
    resolverTurnoParaMovimiento().then(
      (turno) => {
        if (!vivo) return;
        if (!turno) setEstadoTurno({ fase: "sin_turno" });
        else if (!puedeOperarTurno(turno, usuarioId, esDueno)) setEstadoTurno({ fase: "ajeno" });
        else setEstadoTurno({ fase: "listo", turno });
      },
      (e) => {
        if (vivo) setEstadoTurno({ fase: "error", mensaje: mensajeDeError(e, "No se pudo consultar el turno abierto.") });
      },
    );
    return () => {
      vivo = false;
      disparadorRef.current?.focus?.();
    };
  }, [abierto, usuarioId, esDueno]);

  if (!abierto) return null;

  function guardar() {
    if (estadoTurno.fase !== "listo" || ocupado) return;
    const monto = parsePeso(montoStr);
    if (monto == null || monto <= 0) {
      setError("Escribe un monto válido.");
      return;
    }
    // Mismo mensaje que /turno y que la acción del servidor.
    if (tipo === "salida" && motivo.trim() === "") {
      setError("Indica el motivo de la salida de efectivo.");
      return;
    }
    setError(null);
    setOcupado(true);
    const turno = estadoTurno.turno;
    (async () => {
      try {
        const { pendiente } = await registrarMovimientoCajaConRespaldo(turno, tipo, monto, motivo);
        const que = tipo === "entrada" ? "Entrada" : "Salida";
        toast.success(
          pendiente
            ? `${que} de ${formatPeso(monto)} guardada sin internet; se sube al volver la conexión.`
            : `${que} de ${formatPeso(monto)} registrada en el turno.`,
        );
        onCerrar();
      } catch (e) {
        setError(mensajeDeError(e, "No se pudo registrar el movimiento."));
        setOcupado(false);
      }
    })();
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLDivElement>) {
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      onCerrar();
      return;
    }
    if (e.key !== "Tab") return;
    const nodos = panelRef.current?.querySelectorAll<HTMLElement>(SELECTOR_FOCUSABLES);
    if (!nodos || nodos.length === 0) return;
    const primero = nodos[0];
    const ultimo = nodos[nodos.length - 1];
    if (e.shiftKey && document.activeElement === primero) {
      e.preventDefault();
      ultimo.focus();
    } else if (!e.shiftKey && document.activeElement === ultimo) {
      e.preventDefault();
      primero.focus();
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      onClick={(e) => { if (e.target === e.currentTarget) onCerrar(); }}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label="Entrada o salida de efectivo"
        onKeyDown={handleKeyDown}
        className="flex w-full max-w-sm flex-col gap-4 rounded-xl border border-border bg-card p-5 shadow-lg"
      >
        <h2 className="font-heading text-base font-semibold">Entrada o salida de efectivo</h2>

        {estadoTurno.fase === "buscando" && (
          <p className="text-sm text-muted-foreground" role="status">Buscando el turno abierto…</p>
        )}
        {estadoTurno.fase === "sin_turno" && (
          <p className="text-sm text-muted-foreground" role="status">
            No hay un turno abierto. Ábrelo en Turno para registrar movimientos de caja.
          </p>
        )}
        {estadoTurno.fase === "ajeno" && (
          <p className="text-sm text-muted-foreground" role="status">
            Este turno lo abrió otra persona. Solo ella o el dueño pueden registrar entradas y salidas de efectivo.
          </p>
        )}
        {estadoTurno.fase === "error" && <ErrorBanner>{estadoTurno.mensaje}</ErrorBanner>}

        {estadoTurno.fase === "listo" && (
          <>
            <div role="radiogroup" aria-label="Tipo de movimiento" className="grid grid-cols-2 gap-2">
              {(["entrada", "salida"] as const).map((t) => {
                const Icono = t === "entrada" ? ArrowDownToLine : ArrowUpFromLine;
                return (
                  <button
                    key={t}
                    type="button"
                    role="radio"
                    aria-checked={tipo === t}
                    onClick={() => setTipo(t)}
                    className={cn(
                      "flex h-11 items-center justify-center gap-2 rounded-md border text-sm transition-colors",
                      tipo === t ? "border-primary bg-accent text-foreground" : "border-border text-muted-foreground hover:bg-accent",
                    )}
                  >
                    <Icono className={cn("size-4", t === "entrada" ? "text-success" : "text-destructive")} />
                    {t === "entrada" ? "Entrada" : "Salida"}
                  </button>
                );
              })}
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="mc-monto" className="text-xs text-muted-foreground">Monto</label>
              <MoneyInput id="mc-monto" value={montoStr} onChange={setMontoStr} onEnter={guardar} />
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="mc-motivo" className="text-xs text-muted-foreground">
                Motivo {tipo === "salida" ? "(obligatorio)" : "(opcional)"}
              </label>
              {/* contenteditable, no <input>: en Cobro ningún campo de texto
                  es <input> para que los gestores de contraseñas no salten
                  (ver la cabecera de campo-busqueda.tsx). */}
              <CampoBusqueda
                id="mc-motivo"
                role="textbox"
                aria-label="Motivo del movimiento"
                value={motivo}
                onValueChange={setMotivo}
                onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); guardar(); } }}
                placeholder={tipo === "salida" ? "Pago al repartidor, retiro a caja fuerte…" : "Inyección de cambio…"}
                placeholderLeft="0.75rem"
                className="h-11 pl-3 text-sm"
              />
            </div>
          </>
        )}

        {error && <ErrorBanner>{error}</ErrorBanner>}

        <div className="flex gap-2">
          <button
            type="button"
            onClick={onCerrar}
            className="flex h-11 flex-1 items-center justify-center rounded-md border border-border text-sm text-muted-foreground transition-colors hover:bg-accent"
          >
            {estadoTurno.fase === "listo" ? "Cancelar" : "Cerrar"}
          </button>
          {estadoTurno.fase === "listo" && (
            <Button type="button" onClick={guardar} disabled={ocupado} className="clay-cta h-11 flex-1">
              {ocupado ? "Guardando…" : "Guardar"}
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
