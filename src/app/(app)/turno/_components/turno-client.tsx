"use client";
// Apertura/cierre de turno y corte de caja (Sprint 5 · E4). El bloqueo real
// de "no cobrar sin turno" vive en /cobro (ver cobro/page.tsx); esta
// pantalla es donde el turno realmente abre y cierra. Sprint 13 agrega los
// MOVIMIENTOS DE CAJA (entradas/salidas de efectivo fuera de las ventas), que
// ajustan el efectivo esperado del corte.

import { useState, useEffect, useRef, useTransition } from "react";
import { ArrowLeft, Check, Clock, ArrowLeftRight, ArrowDownToLine, ArrowUpFromLine } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ErrorBanner } from "@/components/ui/error-banner";
import { EstadoVacio } from "@/components/ui/estado-vacio";
import { MoneyInput } from "@/components/ui/money-input";
import { cn } from "@/lib/utils";
import { formatPeso, parsePeso } from "@/lib/catalogo/formato";
import {
  abrirTurno,
  cerrarTurno,
  turnoAbierto,
  resumenTurno,
  listarMovimientosCaja,
  registrarMovimientoCaja,
  cancelarMovimientoCaja,
  type ResumenTurno,
} from "@/lib/turno/actions";
import { esErrorDeRed } from "@/lib/offline/cola";
import { encolarEventoTurno, listarEventosTurnoPendientes, quitarEventoTurnoPendiente, type EventoTurnoPendiente } from "@/lib/offline/cola-turno";
import {
  ajustarMovimientoCajaLocal,
  calcularEfectivoEsperadoLocal,
  crearMovimientoCajaLocalTemporal,
  crearTurnoLocalTemporal,
  esIdTurnoLocal,
  fijarTurnoLocal,
  leerEstadoTurnoLocal,
  type TurnoLocalEstado,
} from "@/lib/offline/turno-local";
import type { FormaPago, MovimientoCaja, Turno } from "@/lib/types";
import { puedeOperarTurno } from "@/lib/turno/permiso";
import { desenvolver, mensajeDeError } from "@/lib/acciones/resultado";

const FORMAS_LABEL: Record<FormaPago, string> = {
  efectivo: "Efectivo",
  tarjeta: "Tarjeta",
  transferencia: "Transferencia",
};

type Step = "abrir" | "resumen" | "cerrar" | "corte";

// Resumen "vacío" de un turno recién abierto (sin ventas ni movimientos).
function resumenVacio(fondoInicial: number): ResumenTurno {
  return {
    numVentas: 0,
    totalVentas: 0,
    totalesFormaPago: {},
    totalesAbonos: {},
    totalDevoluciones: 0,
    totalEntradasCaja: 0,
    totalSalidasCaja: 0,
    efectivoEsperado: fondoInicial,
    ventasSinTurno: 0,
  };
}

// Resumen calculado del estado local (Sprint 20 · Parte A3) — el que se usa
// cuando no hay red para preguntarle al servidor. Devoluciones siempre en 0:
// no son encolables en la Parte A (ver cabecera de turno-local.ts). Abonos
// en efectivo SÍ se reflejan (corrección tras autorevisión, 27-jul-2026: ya
// eran encolables desde el Sprint 7, antes de que este sprint existiera) —
// solo se conoce el total agregado, no el desglose por abono individual.
function resumenDesdeLocal(local: TurnoLocalEstado): ResumenTurno {
  return {
    numVentas: local.numVentas,
    totalVentas: local.totalVentas,
    totalesFormaPago: local.totalesFormaPago,
    totalesAbonos: local.abonosEfectivoAcumulados ? { efectivo: local.abonosEfectivoAcumulados } : {},
    totalDevoluciones: 0,
    totalEntradasCaja: local.entradasAcumuladas,
    totalSalidasCaja: local.salidasAcumuladas,
    efectivoEsperado: calcularEfectivoEsperadoLocal(local),
    ventasSinTurno: 0,
  };
}

interface Props {
  turnoInicial: Turno | null;
  resumenInicial: ResumenTurno | null;
  movimientosInicial: MovimientoCaja[];
  cajeroId: string;
  esDuenoAdmin: boolean;
}

export function TurnoClient({ turnoInicial, resumenInicial, movimientosInicial, cajeroId, esDuenoAdmin }: Props) {
  const [turno, setTurno] = useState(turnoInicial);
  const [resumen, setResumen] = useState(resumenInicial);
  const [movimientos, setMovimientos] = useState<MovimientoCaja[]>(movimientosInicial);
  const [step, setStep] = useState<Step>(turnoInicial ? "resumen" : "abrir");
  const [fondoStr, setFondoStr] = useState("");
  const [conteoStr, setConteoStr] = useState("");
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [turnoCerrado, setTurnoCerrado] = useState<Turno | null>(null);
  const [ventasSinTurnoCierre, setVentasSinTurnoCierre] = useState(0);

  // --- Estado de la sección "Movimientos de caja" (Sprint 13) ---
  // Formulario de captura: null (cerrado) o el tipo elegido; el motivo/monto se
  // capturan cuando está abierto. Confirmación de dos toques para cancelar.
  const [formMov, setFormMov] = useState<"entrada" | "salida" | null>(null);
  const [movMontoStr, setMovMontoStr] = useState("");
  const [movMotivo, setMovMotivo] = useState("");
  const [movError, setMovError] = useState<string | null>(null);
  // Booleano explícito (NO useTransition): isPending de useTransition no se
  // reinicia de forma confiable tras una transición con varios `await` de
  // server actions encadenados (registrarMovimientoCaja + recargarTurno) —
  // quirk de React 19 que dejaba el botón atorado en "Guardando…" después del
  // primer movimiento. Mismo patrón que `ocupado` en conexion-impresora.tsx.
  const [movOcupado, setMovOcupado] = useState(false);
  const [confirmarCancelar, setConfirmarCancelar] = useState<string | null>(null);

  // Entradas/salidas y el cierre son de quien abrió el turno o del dueño (la
  // misma regla que aplica el servidor, ver src/lib/turno/permiso.ts). Los
  // demás ven el turno y sus movimientos, sin poder cambiarlos.
  const puedeActuar = puedeOperarTurno(turno, cajeroId, esDuenoAdmin);

  // Valor de `step` siempre al día, actualizado en cada render (no solo cuando
  // el efecto de abajo se re-suscribe). `refrescar()` es async: una llamada
  // que arrancó con step "cerrar" puede seguir en vuelo cuando el usuario ya
  // cerró el turno y pasó a "corte" — si esa llamada decidiera con el `step`
  // capturado en su closure (el de "cerrar"), pisaría la pantalla de cierre
  // justo cuando resuelve. Leer stepRef.current en vez de `step` hace que la
  // decisión se tome con el step real en el momento en que se aplica, no con
  // el que había cuando arrancó la llamada.
  const stepRef = useRef(step);
  useEffect(() => {
    stepRef.current = step;
  }, [step]);

  useEffect(() => {
    async function refrescar() {
      try {
        const actual = await turnoAbierto();
        // El cajero está viendo el resumen de un cierre recién hecho — no lo
        // pisamos con nada; de ahí solo sale con el botón "Abrir nuevo turno".
        if (stepRef.current === "corte") {
          return;
        }
        if (actual) {
          const [res, movs] = await Promise.all([
            resumenTurno(actual),
            listarMovimientosCaja(actual.id),
          ]);
          setTurno(actual);
          setResumen(res);
          setMovimientos(movs);
          // Fuente local (Sprint 20 · Parte A3): en línea, el servidor manda —
          // se siembra/actualiza el espejo local para que quede al día por si
          // luego se pierde la conexión a media sesión.
          await fijarTurnoLocal(actual);
          // Solo forzar a ir a 'resumen' si veníamos de la pantalla de 'abrir'
          if (stepRef.current === "abrir") {
            setStep("resumen");
          }
        } else {
          // Si en la base de datos no hay turno abierto pero la UI está activa,
          // nos regresamos al paso de abrir de forma automática.
          if (stepRef.current === "resumen" || stepRef.current === "cerrar") {
            setTurno(null);
            setResumen(null);
            setMovimientos([]);
            setStep("abrir");
          }
          await fijarTurnoLocal(null);
        }
      } catch (e) {
        // Sin red (o sesión vencida, modo PIN): el servidor no puede
        // confirmar nada. En vez de dejar la pantalla congelada con lo que
        // haya traído el render inicial (posible foto vieja), se cae al
        // estado LOCAL — es la única fuente que puede haberse actualizado
        // DESPUÉS de ese último render (Sprint 20 · Parte A3, hueco #3 de
        // A.0: sin esto, un turno abierto/cerrado offline nunca se reflejaba
        // aquí tras un reinicio).
        console.error("Error al refrescar el estado del turno en focus:", e);
        if (stepRef.current === "corte") return;

        const local = await leerEstadoTurnoLocal();
        if (!local.turno) {
          if (stepRef.current === "resumen" || stepRef.current === "cerrar") {
            setTurno(null);
            setResumen(null);
            setMovimientos([]);
            setStep("abrir");
          }
          return;
        }
        const eventos = await listarEventosTurnoPendientes();
        const movsLocales: MovimientoCaja[] = eventos
          .filter((ev): ev is Extract<EventoTurnoPendiente, { tipo: "movimiento" }> => ev.tipo === "movimiento" && ev.turnoId === local.turno!.id)
          .map((ev) => crearMovimientoCajaLocalTemporal(ev.idempotencia, ev.turnoId, ev.movTipo, ev.monto, ev.motivo, ev.creadoEn));
        setTurno(local.turno);
        setResumen(resumenDesdeLocal(local));
        setMovimientos(movsLocales);
        if (stepRef.current === "abrir") setStep("resumen");
      }
    }

    window.addEventListener("focus", refrescar);
    refrescar();

    return () => {
      window.removeEventListener("focus", refrescar);
    };
    // `turno` NO va en deps a propósito: refrescar() nunca lo lee (recalcula todo
    // desde el servidor), pero cada llamada exitosa hace setTurno(actual) con un
    // objeto recién fetcheado — referencia distinta aunque los datos sean iguales.
    // Si `turno` estuviera en deps, ese cambio de referencia re-dispara el efecto,
    // que vuelve a llamar refrescar() sin que haya habido un evento de foco real,
    // formando un loop infinito de peticiones (visto en vivo: turnoAbierto/
    // resumenTurno/listarMovimientosCaja disparándose sin parar contra Supabase
    // real mientras el turno seguía abierto). `step` sigue en deps porque sí
    // determina el comportamiento (qué rama tomar) y sus transiciones son eventos
    // reales, no ecos de refrescar() a sí mismo.
  }, [step]);

  // Abrir turno offline (Sprint 20 · Parte A3): igual patrón que crearVenta/
  // encolarVenta — un error de RED cae a encolar la apertura con su clave de
  // idempotencia (abrir_turno() la reconoce en el reintento y no duplica) y
  // se construye un turno LOCAL temporal para que /cobro pueda vender de
  // inmediato (ver src/lib/offline/turno-local.ts).
  function handleAbrir() {
    const fondo = parsePeso(fondoStr);
    if (fondo == null) {
      setError("Escribe un fondo inicial válido.");
      return;
    }
    setError(null);
    startTransition(async () => {
      const idempotencia = crypto.randomUUID();
      const creadoEn = new Date().toISOString();
      try {
        const nuevo = desenvolver(await abrirTurno(fondo, { idempotencia, creadoEn }));
        await fijarTurnoLocal(nuevo, idempotencia);
        setTurno(nuevo);
        setResumen(resumenVacio(nuevo.fondo_inicial));
        setMovimientos([]);
        setFondoStr("");
        setStep("resumen");
      } catch (e) {
        if (esErrorDeRed(e)) {
          try {
            await encolarEventoTurno({ idempotencia, tipo: "abrir", fondoInicial: fondo, creadoEn });
            const local = crearTurnoLocalTemporal(idempotencia, fondo, creadoEn);
            await fijarTurnoLocal(local, idempotencia);
            setTurno(local);
            setResumen(resumenVacio(fondo));
            setMovimientos([]);
            setFondoStr("");
            setStep("resumen");
          } catch {
            setError("No se pudo guardar la apertura localmente. Intenta de nuevo.");
          }
          return;
        }
        setError(mensajeDeError(e, "Error al abrir el turno."));
      }
    });
  }

  function irACerrar() {
    setError(null);
    setConteoStr("");
    setStep("cerrar");
  }

  // Cerrar turno offline (Sprint 20 · Parte A3 — única parte de A que toca
  // dinero). El efectivo_esperado se calcula con el corte LOCAL corriendo
  // (Decisión 1 de la arquitectura, ya cerrada: gana el corte local). Se
  // encola con idempotencia (cerrar_turno() la reconoce en el reintento) y
  // el turno local se limpia de inmediato para que /cobro sepa que hace
  // falta abrir uno nuevo.
  function handleCerrar() {
    if (!turno) return;
    const conteo = parsePeso(conteoStr);
    if (conteo == null) {
      setError("Escribe el efectivo contado.");
      return;
    }
    setError(null);
    startTransition(async () => {
      const idempotencia = crypto.randomUUID();
      const creadoEn = new Date().toISOString();
      try {
        const cerrado = desenvolver(await cerrarTurno(turno.id, conteo, { idempotencia, creadoEn }));
        await fijarTurnoLocal(null);
        setVentasSinTurnoCierre(resumen?.ventasSinTurno ?? 0);
        setTurnoCerrado(cerrado);
        setStep("corte");
      } catch (e) {
        if (esErrorDeRed(e)) {
          try {
            const local = await leerEstadoTurnoLocal();
            const efectivoEsperado = calcularEfectivoEsperadoLocal(local);
            await encolarEventoTurno({
              idempotencia,
              tipo: "cerrar",
              turnoId: turno.id,
              aperturaIdempotencia: local.idempotenciaApertura,
              conteoEfectivo: conteo,
              creadoEn,
            });
            const cerradoLocal: Turno = {
              ...turno,
              estado: "cerrado",
              cierre: creadoEn,
              conteo_efectivo: conteo,
              efectivo_esperado: efectivoEsperado,
              diferencia: conteo - efectivoEsperado,
              totales_forma_pago: local.totalesFormaPago,
              total_abonos: {},
              total_devoluciones: 0,
              total_entradas_caja: local.entradasAcumuladas,
              total_salidas_caja: local.salidasAcumuladas,
            };
            await fijarTurnoLocal(null);
            setVentasSinTurnoCierre(0);
            setTurnoCerrado(cerradoLocal);
            setStep("corte");
          } catch {
            setError("No se pudo guardar el cierre localmente. Intenta de nuevo.");
          }
          return;
        }
        setError(mensajeDeError(e, "Error al cerrar el turno."));
      }
    });
  }

  function nuevoTurno() {
    setTurno(null);
    setResumen(null);
    setMovimientos([]);
    setTurnoCerrado(null);
    setError(null);
    setStep("abrir");
  }

  // --- Movimientos de caja ---
  function abrirFormMov(tipo: "entrada" | "salida") {
    setMovError(null);
    setConfirmarCancelar(null);
    setMovMontoStr("");
    setMovMotivo("");
    setFormMov(tipo);
  }

  function cerrarFormMov() {
    setFormMov(null);
    setMovError(null);
    setMovMontoStr("");
    setMovMotivo("");
  }

  async function recargarTurno(turnoId: string) {
    const actual = turno && turno.id === turnoId ? turno : await turnoAbierto();
    if (!actual) return;
    const [res, movs] = await Promise.all([
      resumenTurno(actual),
      listarMovimientosCaja(actual.id),
    ]);
    setResumen(res);
    setMovimientos(movs);
  }

  // Registrar entrada/salida offline (Sprint 20 · Parte A3): se encola con
  // idempotencia y se ajusta el corte LOCAL corriendo de inmediato — sin
  // esto el corte local sale mal (A.3 del plan). El movimiento aparece en la
  // lista con un id temporal hasta que sincronice.
  function handleRegistrarMov() {
    if (!turno || !formMov) return;
    const monto = parsePeso(movMontoStr);
    if (monto == null || monto <= 0) {
      setMovError("Escribe un monto válido.");
      return;
    }
    if (formMov === "salida" && movMotivo.trim() === "") {
      setMovError("Indica el motivo de la salida de efectivo.");
      return;
    }
    setMovError(null);
    setMovOcupado(true);
    (async () => {
      const idempotencia = crypto.randomUUID();
      const creadoEn = new Date().toISOString();
      try {
        desenvolver(await registrarMovimientoCaja(turno.id, formMov, monto, { motivo: movMotivo, idempotencia, creadoEn }));
        await ajustarMovimientoCajaLocal(formMov, monto, 1);
        await recargarTurno(turno.id);
        cerrarFormMov();
      } catch (e) {
        if (esErrorDeRed(e)) {
          try {
            const local = await leerEstadoTurnoLocal();
            await encolarEventoTurno({
              idempotencia,
              tipo: "movimiento",
              turnoId: turno.id,
              aperturaIdempotencia: local.idempotenciaApertura,
              movTipo: formMov,
              monto,
              motivo: movMotivo.trim() || null,
              creadoEn,
            });
            await ajustarMovimientoCajaLocal(formMov, monto, 1);
            const nuevoLocal = await leerEstadoTurnoLocal();
            setResumen(resumenDesdeLocal(nuevoLocal));
            setMovimientos((prev) => [
              crearMovimientoCajaLocalTemporal(idempotencia, turno.id, formMov, monto, movMotivo.trim() || null, creadoEn),
              ...prev,
            ]);
            cerrarFormMov();
          } catch {
            setMovError("No se pudo guardar el movimiento localmente. Intenta de nuevo.");
          }
          return;
        }
        setMovError(mensajeDeError(e, "No se pudo registrar el movimiento."));
      } finally {
        setMovOcupado(false);
      }
    })();
  }

  // Cancelar un movimiento offline (Sprint 20 · Parte A3): si el movimiento
  // ELEGIDO todavía no había sincronizado (id local temporal), cancelarlo es
  // simplemente NO mandarlo nunca — se quita de la cola, sin reverso, porque
  // el servidor jamás lo vio. Si ya tiene id real (se registró en línea, o
  // ya sincronizó), cancelarlo offline SÍ necesitaría un reverso remoto que
  // Parte A no resuelve — se bloquea con un mensaje claro, nunca en silencio.
  function handleCancelarMov(movimientoId: string) {
    if (!turno) return;
    setMovError(null);
    setMovOcupado(true);
    (async () => {
      try {
        if (esIdTurnoLocal(movimientoId)) {
          const idempotenciaMov = movimientoId.slice("local-".length);
          const original = movimientos.find((m) => m.id === movimientoId);
          await quitarEventoTurnoPendiente(idempotenciaMov);
          if (original) await ajustarMovimientoCajaLocal(original.tipo as "entrada" | "salida", original.monto, -1);
          setMovimientos((prev) => prev.filter((m) => m.id !== movimientoId));
          const nuevoLocal = await leerEstadoTurnoLocal();
          setResumen(resumenDesdeLocal(nuevoLocal));
          setConfirmarCancelar(null);
          return;
        }
        desenvolver(await cancelarMovimientoCaja(movimientoId));
        const original = movimientos.find((m) => m.id === movimientoId);
        if (original) await ajustarMovimientoCajaLocal(original.tipo as "entrada" | "salida", original.monto, -1);
        await recargarTurno(turno.id);
        setConfirmarCancelar(null);
      } catch (e) {
        if (esErrorDeRed(e)) {
          setMovError("No se puede cancelar un movimiento ya sincronizado sin conexión. Intenta cuando vuelva el internet.");
          return;
        }
        setMovError(mensajeDeError(e, "No se pudo cancelar el movimiento."));
      } finally {
        setMovOcupado(false);
      }
    })();
  }

  if (step === "abrir") {
    return (
      <section className="superficie flex w-full max-w-sm flex-col gap-4 rounded-xl bg-card p-6">
        <EstadoVacio
          icono={Clock}
          titulo="Abrir turno"
          mensaje="Captura el fondo inicial de caja para empezar a cobrar."
        />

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
      <div className="flex w-full flex-col gap-4">
        {/* Tailwind v4 no genera responsive prefixes en este proyecto — rejilla
            de ancho completo (Sistema_de_Diseno §10) via media query nominada,
            mismo patrón que panel-client.tsx (.panel-grid). */}
        <style>{`
          @media (min-width: 768px) {
            .turno-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 1rem; align-items: start; }
          }
        `}</style>

        <div className="turno-grid flex flex-col gap-4">
        <section className="superficie rounded-xl bg-card p-5">
          <div className="flex items-center justify-between">
            <span className="etiqueta text-xs text-muted-foreground">Turno abierto</span>
            <span className="etiqueta text-xs text-muted-foreground">
              Desde {new Date(turno.apertura).toLocaleTimeString("es-MX", { hour: "2-digit", minute: "2-digit" })}
            </span>
          </div>

          <div className="mt-4 flex items-baseline justify-between">
            <span className="text-sm text-muted-foreground">Fondo inicial</span>
            <span className="font-heading text-xl font-semibold tabular-nums">{formatPeso(turno.fondo_inicial)}</span>
          </div>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="text-sm text-muted-foreground">Ventas del turno</span>
            <span className="etiqueta text-sm tabular-nums">{resumen?.numVentas ?? 0}</span>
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
                  <span className="etiqueta tabular-nums">{formatPeso(monto)}</span>
                </div>
              ))}
            </div>
          )}

          {resumen && Object.keys(resumen.totalesAbonos).length > 0 && (
            <div className="mt-3 flex flex-col gap-1 border-t border-border pt-3">
              <span className="etiqueta text-xs uppercase text-muted-foreground">Abonos de crédito</span>
              {(Object.entries(resumen.totalesAbonos) as [FormaPago, number][]).map(([forma, monto]) => (
                <div key={forma} className="flex items-center justify-between text-xs text-muted-foreground">
                  <span>{FORMAS_LABEL[forma]}</span>
                  <span className="etiqueta tabular-nums">{formatPeso(monto)}</span>
                </div>
              ))}
            </div>
          )}

          {resumen && resumen.totalDevoluciones > 0 && (
            <div className="mt-3 flex items-center justify-between border-t border-border pt-3 text-xs text-muted-foreground">
              <span>Devoluciones (efectivo)</span>
              <span className="etiqueta tabular-nums text-destructive">−{formatPeso(resumen.totalDevoluciones)}</span>
            </div>
          )}

          {resumen && (resumen.totalEntradasCaja > 0 || resumen.totalSalidasCaja > 0) && (
            <div className="mt-3 flex flex-col gap-1 border-t border-border pt-3">
              {resumen.totalEntradasCaja > 0 && (
                <div className="flex items-center justify-between text-xs text-muted-foreground">
                  <span>Entradas (efectivo)</span>
                  <span className="etiqueta tabular-nums text-success">+{formatPeso(resumen.totalEntradasCaja)}</span>
                </div>
              )}
              {resumen.totalSalidasCaja > 0 && (
                <div className="flex items-center justify-between text-xs text-muted-foreground">
                  <span>Salidas (efectivo)</span>
                  <span className="etiqueta tabular-nums text-destructive">−{formatPeso(resumen.totalSalidasCaja)}</span>
                </div>
              )}
            </div>
          )}

          {resumen && (
            <div className="mt-3 flex items-baseline justify-between border-t border-border pt-3">
              <span className="text-sm text-muted-foreground">Efectivo esperado en caja</span>
              <span className="font-heading text-xl font-semibold tabular-nums">{formatPeso(resumen.efectivoEsperado)}</span>
            </div>
          )}

          {resumen && resumen.ventasSinTurno > 0 && (
            <p className="mt-3 rounded-md border border-warning/40 bg-warning/5 px-3 py-2 text-xs text-warning">
              {resumen.ventasSinTurno} venta{resumen.ventasSinTurno !== 1 ? "s" : ""} en este rango de tiempo sin turno asignado.
            </p>
          )}
        </section>

        <MovimientosCaja
          movimientos={movimientos}
          soloLectura={!puedeActuar}
          formMov={formMov}
          movMontoStr={movMontoStr}
          movMotivo={movMotivo}
          movError={movError}
          movOcupado={movOcupado}
          confirmarCancelar={confirmarCancelar}
          onAbrirForm={abrirFormMov}
          onCerrarForm={cerrarFormMov}
          onMontoChange={setMovMontoStr}
          onMotivoChange={setMovMotivo}
          onRegistrar={handleRegistrarMov}
          onPedirCancelar={setConfirmarCancelar}
          onConfirmarCancelar={handleCancelarMov}
        />
        </div>

        {puedeActuar ? (
          <Button onClick={irACerrar} variant="outline" className="h-12 w-full max-w-sm text-base">
            Cerrar turno
          </Button>
        ) : (
          <AvisoTurnoAjeno />
        )}
      </div>
    );
  }

  if (step === "cerrar") {
    if (!puedeActuar) {
      return (
        <div className="flex w-full max-w-sm flex-col gap-4">
          <AvisoTurnoAjeno />
        </div>
      );
    }

    return (
      <div className="flex w-full max-w-sm flex-col gap-4">
        <button
          type="button"
          onClick={() => setStep("resumen")}
          className="flex items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground"
        >
          <ArrowLeft className="size-4" />
          Volver
        </button>

        <section className="superficie flex flex-col gap-4 rounded-xl bg-card p-6">
          <div>
            <h2 className="font-heading text-base font-semibold">Cerrar turno</h2>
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
      <div className="superficie flex w-full max-w-sm flex-col items-center gap-3 rounded-xl bg-card p-6 text-center">
        <div className="flex size-12 items-center justify-center rounded-full border border-primary/30 bg-primary/10 text-primary">
          <Check className="size-6" />
        </div>
        <h2 className="font-heading text-base font-semibold">Turno cerrado</h2>

        <div className="flex w-full flex-col gap-1.5 border-t border-border pt-3">
          <div className="flex items-baseline justify-between text-sm">
            <span className="text-muted-foreground">Fondo inicial</span>
            <span className="etiqueta tabular-nums">{formatPeso(turnoCerrado.fondo_inicial)}</span>
          </div>
          {(Object.entries(turnoCerrado.totales_forma_pago ?? {}) as [FormaPago, number][]).map(([forma, monto]) => (
            <div key={forma} className="flex items-baseline justify-between text-sm">
              <span className="text-muted-foreground">{FORMAS_LABEL[forma]}</span>
              <span className="etiqueta tabular-nums">{formatPeso(monto)}</span>
            </div>
          ))}
          {(Object.entries(turnoCerrado.total_abonos ?? {}) as [FormaPago, number][]).map(([forma, monto]) => (
            <div key={`abono-${forma}`} className="flex items-baseline justify-between text-sm">
              <span className="text-muted-foreground">Abono {FORMAS_LABEL[forma].toLowerCase()}</span>
              <span className="etiqueta tabular-nums">{formatPeso(monto)}</span>
            </div>
          ))}
          {(turnoCerrado.total_devoluciones ?? 0) > 0 && (
            <div className="flex items-baseline justify-between text-sm">
              <span className="text-muted-foreground">Devoluciones (efectivo)</span>
              <span className="etiqueta tabular-nums text-destructive">−{formatPeso(turnoCerrado.total_devoluciones ?? 0)}</span>
            </div>
          )}
          {(turnoCerrado.total_entradas_caja ?? 0) > 0 && (
            <div className="flex items-baseline justify-between text-sm">
              <span className="text-muted-foreground">Entradas (efectivo)</span>
              <span className="etiqueta tabular-nums text-success">+{formatPeso(turnoCerrado.total_entradas_caja ?? 0)}</span>
            </div>
          )}
          {(turnoCerrado.total_salidas_caja ?? 0) > 0 && (
            <div className="flex items-baseline justify-between text-sm">
              <span className="text-muted-foreground">Salidas (efectivo)</span>
              <span className="etiqueta tabular-nums text-destructive">−{formatPeso(turnoCerrado.total_salidas_caja ?? 0)}</span>
            </div>
          )}
          <div className="flex items-baseline justify-between text-sm">
            <span className="text-muted-foreground">Efectivo esperado</span>
            <span className="etiqueta tabular-nums">{formatPeso(turnoCerrado.efectivo_esperado ?? 0)}</span>
          </div>
          <div className="flex items-baseline justify-between text-sm">
            <span className="text-muted-foreground">Efectivo contado</span>
            <span className="etiqueta tabular-nums">{formatPeso(turnoCerrado.conteo_efectivo ?? 0)}</span>
          </div>
        </div>

        <div className="flex w-full items-baseline justify-between border-t border-border pt-3">
          <span className="text-sm font-medium">Diferencia</span>
          <span
            className={cn(
              "font-heading text-3xl font-semibold tabular-nums",
              diferencia < 0 ? "text-destructive" : diferencia > 0 ? "text-warning" : "text-success",
            )}
          >
            {formatPeso(diferencia)}
          </span>
        </div>

        {ventasSinTurnoCierre > 0 && (
          <p className="w-full rounded-md border border-warning/40 bg-warning/5 px-3 py-2 text-xs text-warning">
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

// Turno abierto por otra persona: se puede ver, pero entradas, salidas y el
// cierre son de quien lo abrió o del dueño.
function AvisoTurnoAjeno() {
  return (
    <p className="w-full max-w-sm rounded-md border border-border px-4 py-3 text-sm text-muted-foreground">
      Este turno lo abrió otra persona. Solo ella o el dueño pueden registrar entradas y salidas de efectivo o cerrarlo.
    </p>
  );
}

// ---- Sección "Movimientos de caja" (Sprint 13) ------------------------------
// Vive en el paso `resumen`: dos botones (Entrada / Salida) que abren un
// formulario inline (monto + motivo), y la lista de movimientos del turno con
// "Cancelar" por fila (confirmación de dos toques). Las filas ya reversadas se
// muestran atenuadas/tachadas, no desaparecen (historia inmutable).

interface MovimientosCajaProps {
  movimientos: MovimientoCaja[];
  // Turno de otra persona: se ve la lista, sin Entrada/Salida ni Cancelar.
  soloLectura: boolean;
  formMov: "entrada" | "salida" | null;
  movMontoStr: string;
  movMotivo: string;
  movError: string | null;
  movOcupado: boolean;
  confirmarCancelar: string | null;
  onAbrirForm: (tipo: "entrada" | "salida") => void;
  onCerrarForm: () => void;
  onMontoChange: (v: string) => void;
  onMotivoChange: (v: string) => void;
  onRegistrar: () => void;
  onPedirCancelar: (id: string | null) => void;
  onConfirmarCancelar: (id: string) => void;
}

function MovimientosCaja({
  movimientos,
  soloLectura,
  formMov,
  movMontoStr,
  movMotivo,
  movError,
  movOcupado,
  confirmarCancelar,
  onAbrirForm,
  onCerrarForm,
  onMontoChange,
  onMotivoChange,
  onRegistrar,
  onPedirCancelar,
  onConfirmarCancelar,
}: MovimientosCajaProps) {
  // Ids de movimientos originales que ya tienen un reverso (para tacharlos).
  const reversados = new Set(
    movimientos.filter((m) => m.reverso_de != null).map((m) => m.reverso_de as string),
  );

  return (
    <section className="superficie rounded-xl bg-card p-5">
      <div className="flex items-center gap-2">
        <ArrowLeftRight className="size-4 text-muted-foreground" />
        <span className="etiqueta text-xs uppercase text-muted-foreground">Movimientos de caja</span>
      </div>

      {soloLectura ? (
        movimientos.length === 0 && <p className="mt-3 text-sm text-muted-foreground">Sin entradas ni salidas en este turno.</p>
      ) : formMov === null ? (
        <div className="mt-3 grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => onAbrirForm("entrada")}
            className="flex h-11 items-center justify-center gap-2 rounded-md border border-border text-sm text-foreground transition-colors hover:bg-accent"
          >
            <ArrowDownToLine className="size-4 text-success" />
            Entrada
          </button>
          <button
            type="button"
            onClick={() => onAbrirForm("salida")}
            className="flex h-11 items-center justify-center gap-2 rounded-md border border-border text-sm text-foreground transition-colors hover:bg-accent"
          >
            <ArrowUpFromLine className="size-4 text-destructive" />
            Salida
          </button>
        </div>
      ) : (
        <div className="mt-3 flex flex-col gap-3 rounded-lg border border-border p-3">
          <div className="flex items-center gap-2">
            {formMov === "entrada" ? (
              <ArrowDownToLine className="size-4 text-success" />
            ) : (
              <ArrowUpFromLine className="size-4 text-destructive" />
            )}
            <span className="text-sm font-medium">
              {formMov === "entrada" ? "Entrada de efectivo" : "Salida de efectivo"}
            </span>
          </div>

          <div className="flex flex-col gap-2">
            <label htmlFor="mov-monto" className="text-xs text-muted-foreground">
              Monto
            </label>
            <MoneyInput id="mov-monto" value={movMontoStr} onChange={onMontoChange} onEnter={onRegistrar} />
          </div>

          <div className="flex flex-col gap-2">
            <label htmlFor="mov-motivo" className="text-xs text-muted-foreground">
              Motivo {formMov === "salida" ? "(obligatorio)" : "(opcional)"}
            </label>
            <Input
              id="mov-motivo"
              value={movMotivo}
              onChange={(e) => onMotivoChange(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") onRegistrar();
                if (e.key === "Escape") onCerrarForm();
              }}
              placeholder={formMov === "salida" ? "Pago al repartidor, retiro a caja fuerte…" : "Inyección de cambio…"}
              className="h-11 text-sm"
            />
          </div>

          {movError && <ErrorBanner>{movError}</ErrorBanner>}

          <div className="flex gap-2">
            <Button onClick={onRegistrar} disabled={movOcupado} className="h-11 flex-1">
              {movOcupado ? "Guardando…" : "Guardar"}
            </Button>
            <button
              type="button"
              onClick={onCerrarForm}
              className="h-11 rounded-md border border-border px-4 text-sm text-muted-foreground transition-colors hover:bg-accent"
            >
              Cancelar
            </button>
          </div>
        </div>
      )}

      {!soloLectura && formMov === null && movError && (
        <div className="mt-3">
          <ErrorBanner>{movError}</ErrorBanner>
        </div>
      )}

      {movimientos.length > 0 && (
        // Lista corta (movimientos por turno, no por mes) dentro de un panel
        // que ya lleva el relieve completo — renglón discreto para dar
        // textura sin apilar sombra sobre sombra.
        <ul className="mt-3 flex flex-col gap-1.5 border-t border-border pt-3">
          {movimientos.map((m) => {
            const esReverso = m.tipo === "reverso_entrada" || m.tipo === "reverso_salida";
            const anulado = reversados.has(m.id);
            // Signo mostrado: entrada +, salida −, reverso_entrada −, reverso_salida +.
            const positivo = m.tipo === "entrada" || m.tipo === "reverso_salida";
            const etiqueta = esReverso
              ? m.tipo === "reverso_entrada"
                ? "Cancelación de entrada"
                : "Cancelación de salida"
              : m.tipo === "entrada"
                ? "Entrada"
                : "Salida";
            return (
              <li key={m.id} className="renglon-lista flex items-center justify-between gap-2 rounded-md bg-card px-2 py-1.5">
                <div className={cn("flex min-w-0 flex-col", (esReverso || anulado) && "opacity-60")}>
                  <div className="flex items-center gap-1.5">
                    {!esReverso &&
                      (m.tipo === "entrada" ? (
                        <ArrowDownToLine className="size-3.5 shrink-0 text-success" />
                      ) : (
                        <ArrowUpFromLine className="size-3.5 shrink-0 text-destructive" />
                      ))}
                    <span className={cn("text-sm", anulado && "line-through")}>{etiqueta}</span>
                    <span className="etiqueta shrink-0 text-xs text-muted-foreground">
                      {new Date(m.created_at).toLocaleTimeString("es-MX", { hour: "2-digit", minute: "2-digit" })}
                    </span>
                  </div>
                  {m.motivo && (
                    <span className="truncate text-xs text-muted-foreground" title={m.motivo}>
                      {m.motivo}
                    </span>
                  )}
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  <span
                    className={cn(
                      "etiqueta text-sm tabular-nums",
                      anulado && "line-through",
                      esReverso ? "text-muted-foreground" : positivo ? "text-success" : "text-destructive",
                    )}
                  >
                    {positivo ? "+" : "−"}
                    {formatPeso(m.monto)}
                  </span>

                  {!soloLectura && !esReverso && !anulado && (
                    confirmarCancelar === m.id ? (
                      <span className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => onConfirmarCancelar(m.id)}
                          disabled={movOcupado}
                          className="h-11 rounded-md border border-destructive/40 bg-destructive/3 px-2.5 text-xs font-medium text-destructive transition-colors hover:bg-destructive/3"
                        >
                          Confirmar
                        </button>
                        <button
                          type="button"
                          onClick={() => onPedirCancelar(null)}
                          className="h-11 rounded-md border border-border px-2.5 text-xs text-muted-foreground transition-colors hover:bg-accent"
                        >
                          No
                        </button>
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onPedirCancelar(m.id)}
                        className="h-11 rounded-md border border-border px-2.5 text-xs text-muted-foreground transition-colors hover:bg-accent"
                      >
                        Cancelar
                      </button>
                    )
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
