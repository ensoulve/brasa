"use client";
// "Revisar pendientes" (auditoría 9-dic-2026, M4): la salida para lo que la
// cola offline no puede subir sola. Antes una venta en "Error" se quedaba así
// para siempre (reintentar repetía el mismo fallo) y lo de otra persona se
// subía a nombre de quien tuviera la sesión.
//
// Cualquiera ve la lista y el porqué de cada operación. Solo el dueño, con
// sesión real (no en modo PIN) y con internet, puede:
//   - "Subir a mi nombre" lo que hizo otra persona que no va a volver a
//     entrar en esta caja;
//   - "Descartar" lo que no debe subir (con motivo);
//   - "Quitar de esta caja" lo que es de otra tienda.
// Descartar y subir a su nombre quedan registrados en el servidor
// (resolucion_offline) y el panel los muestra: nada desaparece sin rastro.

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { formatPeso } from "@/lib/catalogo/formato";
import { desenvolver, mensajeDeError } from "@/lib/acciones/resultado";
import { CODIGO_OTRA_SESION, CODIGO_OTRA_TIENDA } from "@/lib/acciones/dueno-operacion";
import { registrarResolucionOffline, type TipoOperacionOffline } from "@/lib/cola-offline/actions";
import {
  listarAbonosPendientes,
  listarPendientes,
  procesarAbonoPendiente,
  procesarVentaPendiente,
  quitarAbonoPendiente,
  quitarVentaPendiente,
  type AbonoPendiente,
  type VentaPendiente,
} from "@/lib/offline/cola";
import {
  listarEventosTurnoPendientes,
  procesarEventoTurno,
  quitarEventoTurnoPendiente,
  type EventoTurnoPendiente,
} from "@/lib/offline/cola-turno";

type Item =
  | { clase: "venta"; registro: VentaPendiente }
  | { clase: "abono"; registro: AbonoPendiente }
  | { clase: "turno"; registro: EventoTurnoPendiente };

type Accion = "descartar" | "subir" | "quitar";

interface Props {
  abierto: boolean;
  onCerrar: () => void;
  ventas: VentaPendiente[];
  abonos: AbonoPendiente[];
  turno: EventoTurnoPendiente[];
  online: boolean;
  // Dueño con sesión real (no modo PIN): solo él resuelve a mano.
  puedeResolver: boolean;
  // Relee la cola después de resolver algo.
  onCambio: () => void;
  onReintentar: () => void;
}

const SELECTOR_FOCUSABLES =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

function tipoDe(item: Item): TipoOperacionOffline {
  return item.clase;
}

function descripcion(item: Item): string {
  if (item.clase === "venta") {
    const total = item.registro.pagos.reduce((s, p) => s + p.monto, 0);
    return `Venta ${item.registro.folioLocal} · ${formatPeso(total)}`;
  }
  if (item.clase === "abono") return `Abono de crédito · ${formatPeso(item.registro.monto)}`;
  const e = item.registro;
  if (e.tipo === "abrir") return `Apertura de turno · fondo ${formatPeso(e.fondoInicial)}`;
  if (e.tipo === "cerrar") return `Cierre de turno · contado ${formatPeso(e.conteoEfectivo)}`;
  if (e.tipo === "movimiento") {
    return `${e.movTipo === "entrada" ? "Entrada" : "Salida"} de efectivo · ${formatPeso(e.monto)}`;
  }
  return "Cancelación de un movimiento de caja";
}

// Lo que se guarda en el servidor para reconocer la operación después.
function detalle(item: Item): Record<string, unknown> {
  if (item.clase === "venta") {
    const r = item.registro;
    return {
      folio_local: r.folioLocal,
      total: r.pagos.reduce((s, p) => s + p.monto, 0),
      pagos: r.pagos,
      lineas: r.lineas,
      cliente_id: r.clienteId ?? null,
    };
  }
  if (item.clase === "abono") {
    const r = item.registro;
    return { cliente_id: r.clienteId, monto: r.monto, forma: r.forma };
  }
  const e = item.registro;
  if (e.tipo === "abrir") return { tipo: e.tipo, fondo_inicial: e.fondoInicial };
  if (e.tipo === "cerrar") return { tipo: e.tipo, turno_id: e.turnoId, conteo_efectivo: e.conteoEfectivo };
  if (e.tipo === "movimiento") return { tipo: e.tipo, turno_id: e.turnoId, mov_tipo: e.movTipo, monto: e.monto, motivo: e.motivo };
  return { tipo: e.tipo, movimiento_id: e.movimientoId };
}

function hora(iso: string): string {
  return new Date(iso).toLocaleString("es-MX", { dateStyle: "short", timeStyle: "short" });
}

function estadoTexto(item: Item): { texto: string; alerta: boolean } {
  const r = item.registro;
  if (r.esperando === CODIGO_OTRA_TIENDA) return { texto: "Es de otra tienda: no se puede subir con esta sesión.", alerta: true };
  if (r.esperando === CODIGO_OTRA_SESION) {
    return {
      texto: `Espera a que ${r.dueno?.nombre ?? "quien la hizo"} entre con su contraseña en esta caja.`,
      alerta: false,
    };
  }
  if (r.estado === "error") return { texto: `Error: ${r.ultimoError ?? "no se pudo subir."}`, alerta: true };
  return { texto: "Pendiente de subir.", alerta: false };
}

export function PendientesDialog({
  abierto,
  onCerrar,
  ventas,
  abonos,
  turno,
  online,
  puedeResolver,
  onCambio,
  onReintentar,
}: Props) {
  const [abiertaEn, setAbiertaEn] = useState<{ id: string; accion: Accion } | null>(null);
  const [motivo, setMotivo] = useState("");
  const [trabajando, setTrabajando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const disparadorRef = useRef<HTMLElement | null>(null);

  // Cada apertura empieza limpia (ajuste durante el render, no en un efecto).
  const [abiertoPrevio, setAbiertoPrevio] = useState(abierto);
  if (abierto !== abiertoPrevio) {
    setAbiertoPrevio(abierto);
    if (abierto) {
      setAbiertaEn(null);
      setMotivo("");
      setError(null);
      setAviso(null);
    }
  }

  useEffect(() => {
    if (!abierto) return;
    disparadorRef.current = document.activeElement as HTMLElement | null;
    panelRef.current?.querySelector<HTMLElement>(SELECTOR_FOCUSABLES)?.focus();
    return () => {
      disparadorRef.current?.focus?.();
    };
  }, [abierto]);

  if (!abierto) return null;

  const items: Item[] = [
    ...ventas.map((registro): Item => ({ clase: "venta", registro })),
    ...abonos.map((registro): Item => ({ clase: "abono", registro })),
    ...turno.map((registro): Item => ({ clase: "turno", registro })),
  ].sort((a, b) => a.registro.creadoEn.localeCompare(b.registro.creadoEn));

  function handleKeyDown(e: React.KeyboardEvent<HTMLDivElement>) {
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      if (!trabajando) onCerrar();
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

  async function sigueEnCola(item: Item): Promise<Item["registro"] | undefined> {
    const id = item.registro.idempotencia;
    const lista =
      item.clase === "venta"
        ? await listarPendientes()
        : item.clase === "abono"
          ? await listarAbonosPendientes()
          : await listarEventosTurnoPendientes();
    return (lista as Item["registro"][]).find((r) => r.idempotencia === id);
  }

  async function quitarLocal(item: Item) {
    if (item.clase === "venta") await quitarVentaPendiente(item.registro.idempotencia);
    else if (item.clase === "abono") await quitarAbonoPendiente(item.registro.idempotencia);
    else await quitarEventoTurnoPendiente(item.registro.idempotencia);
  }

  async function confirmar(item: Item, accion: Accion) {
    setTrabajando(true);
    setError(null);
    setAviso(null);
    try {
      if (accion === "quitar") {
        // De otra tienda: no se puede registrar en ESTA tienda (sería
        // mezclar datos), solo se quita de esta caja.
        await quitarLocal(item);
        setAviso("Se quitó de esta caja.");
      } else if (accion === "descartar") {
        desenvolver(
          await registrarResolucionOffline({
            idempotencia: item.registro.idempotencia,
            tipo: tipoDe(item),
            accion: "descartada",
            motivo,
            usuarioOriginal: item.registro.dueno?.usuarioId ?? null,
            ultimoError: item.registro.ultimoError ?? null,
            detalle: detalle(item),
            creadoEn: item.registro.creadoEn,
          }),
        );
        await quitarLocal(item);
        setAviso("Descartada. Queda registrada con su motivo en el panel.");
      } else {
        const resultado =
          item.clase === "venta"
            ? await procesarVentaPendiente(item.registro, { aMiNombre: true })
            : item.clase === "abono"
              ? await procesarAbonoPendiente(item.registro, { aMiNombre: true })
              : await procesarEventoTurno(item.registro, new Map(), { aMiNombre: true });
        if (resultado === "cortar") throw new Error("Sin conexión con el servidor. Intenta de nuevo cuando vuelva el internet.");
        const quedo = await sigueEnCola(item);
        if (quedo) throw new Error(quedo.ultimoError ?? "No se pudo subir.");
        // Ya subió: se registra quién la subió y por qué.
        try {
          desenvolver(
            await registrarResolucionOffline({
              idempotencia: item.registro.idempotencia,
              tipo: tipoDe(item),
              accion: "subida_por_otro",
              motivo,
              usuarioOriginal: item.registro.dueno?.usuarioId ?? null,
              detalle: detalle(item),
              creadoEn: item.registro.creadoEn,
            }),
          );
          setAviso("Subida a tu nombre. Queda registrada con su motivo en el panel.");
        } catch (e) {
          setAviso(`Subida a tu nombre, pero no se pudo guardar el motivo: ${mensajeDeError(e, "error al guardar.")}`);
        }
      }
      setAbiertaEn(null);
      setMotivo("");
      onCambio();
    } catch (e) {
      setError(mensajeDeError(e, "No se pudo completar. Intenta de nuevo."));
    } finally {
      setTrabajando(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget && !trabajando) onCerrar();
      }}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="pendientes-titulo"
        onKeyDown={handleKeyDown}
        className="flex max-h-[85vh] w-full max-w-lg flex-col gap-3 rounded-xl border border-border bg-card p-5 shadow-lg"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id="pendientes-titulo" className="font-heading text-base font-semibold">
              Operaciones guardadas sin internet
            </h2>
            <p className="text-xs text-muted-foreground">
              Se suben solas al volver el internet, con la sesión de quien las hizo.
            </p>
          </div>
          <button
            type="button"
            onClick={onCerrar}
            disabled={trabajando}
            className="flex h-11 shrink-0 items-center rounded-md border border-border px-3 text-sm text-muted-foreground hover:bg-accent"
          >
            Cerrar
          </button>
        </div>

        {error && (
          <p role="alert" className="rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">
            {error}
          </p>
        )}
        {aviso && (
          <p role="status" className="rounded-md border border-border px-3 py-2 text-sm">
            {aviso}
          </p>
        )}

        {items.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">No queda nada por subir.</p>
        ) : (
          <ul className="flex flex-col divide-y divide-border overflow-y-auto">
            {items.map((item) => {
              const r = item.registro;
              const { texto, alerta } = estadoTexto(item);
              const atorada = r.estado === "error" || !!r.esperando;
              const formAbierto = abiertaEn?.id === r.idempotencia ? abiertaEn.accion : null;
              return (
                <li key={r.idempotencia} className="flex flex-col gap-2 py-3">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-sm font-medium">{descripcion(item)}</span>
                    <span className="etiqueta shrink-0 text-xs text-muted-foreground">{hora(r.creadoEn)}</span>
                  </div>
                  {r.dueno && <span className="text-xs text-muted-foreground">La hizo: {r.dueno.nombre}</span>}
                  <span className={alerta ? "text-xs text-destructive" : "text-xs text-muted-foreground"}>{texto}</span>

                  {atorada && !puedeResolver && (
                    <span className="text-xs text-muted-foreground">Si no se resuelve sola, pide al dueño que la revise aquí.</span>
                  )}

                  {atorada && puedeResolver && !formAbierto && (
                    <div className="flex flex-wrap gap-2">
                      {r.estado === "error" && !r.esperando && (
                        <button
                          type="button"
                          onClick={onReintentar}
                          disabled={!online || trabajando}
                          className="flex h-11 items-center rounded-md border border-border px-3 text-sm hover:bg-accent disabled:opacity-50"
                        >
                          Reintentar
                        </button>
                      )}
                      {r.esperando === CODIGO_OTRA_SESION && (
                        <button
                          type="button"
                          onClick={() => {
                            setAbiertaEn({ id: r.idempotencia, accion: "subir" });
                            setMotivo("");
                          }}
                          disabled={!online || trabajando}
                          className="flex h-11 items-center rounded-md border border-border px-3 text-sm hover:bg-accent disabled:opacity-50"
                        >
                          Subir a mi nombre
                        </button>
                      )}
                      {r.esperando === CODIGO_OTRA_TIENDA ? (
                        <button
                          type="button"
                          onClick={() => setAbiertaEn({ id: r.idempotencia, accion: "quitar" })}
                          disabled={trabajando}
                          className="flex h-11 items-center rounded-md border border-destructive/40 px-3 text-sm text-destructive hover:bg-destructive/5 disabled:opacity-50"
                        >
                          Quitar de esta caja
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setAbiertaEn({ id: r.idempotencia, accion: "descartar" });
                            setMotivo("");
                          }}
                          disabled={!online || trabajando}
                          className="flex h-11 items-center rounded-md border border-destructive/40 px-3 text-sm text-destructive hover:bg-destructive/5 disabled:opacity-50"
                        >
                          Descartar
                        </button>
                      )}
                    </div>
                  )}

                  {formAbierto && (
                    <div className="flex flex-col gap-2 rounded-md border border-border p-3">
                      {formAbierto === "quitar" ? (
                        <p className="text-sm">
                          Se borra de esta caja sin subirse. Solo hazlo si sabes que esta operación ya se registró en su tienda.
                        </p>
                      ) : (
                        <>
                          <label htmlFor={`motivo-${r.idempotencia}`} className="text-xs text-muted-foreground">
                            {formAbierto === "descartar"
                              ? "Motivo para descartarla (queda registrado). La venta no se registra: su dinero y mercancía no entran al sistema."
                              : `Motivo para subirla a tu nombre (queda registrado junto con quién la hizo${r.dueno ? `: ${r.dueno.nombre}` : ""}).`}
                          </label>
                          <textarea
                            id={`motivo-${r.idempotencia}`}
                            value={motivo}
                            onChange={(e) => setMotivo(e.target.value)}
                            maxLength={300}
                            rows={2}
                            className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                          />
                        </>
                      )}
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => setAbiertaEn(null)}
                          disabled={trabajando}
                          className="flex h-11 flex-1 items-center justify-center rounded-md border border-border text-sm text-muted-foreground hover:bg-accent"
                        >
                          Cancelar
                        </button>
                        <Button
                          type="button"
                          onClick={() => void confirmar(item, formAbierto)}
                          disabled={trabajando || (formAbierto !== "quitar" && motivo.trim().length < 3)}
                          className="h-11 flex-1"
                          variant={formAbierto === "subir" ? "default" : "destructive"}
                        >
                          {trabajando
                            ? "Un momento…"
                            : formAbierto === "subir"
                              ? "Subir a mi nombre"
                              : formAbierto === "quitar"
                                ? "Quitar"
                                : "Descartar"}
                        </Button>
                      </div>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
