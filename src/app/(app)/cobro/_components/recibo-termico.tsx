"use client";
// Recibo térmico (Sprint 6 · impresión, paso 1/6 — plantilla de
// docs/03-tecnico/Hardware_Perifericos_e_Impresion.md §4.1, adaptada a
// Comercio: sin "Mesa", con "Cajero"). Vive siempre montado y oculto en
// pantalla; solo se hace visible bajo @media print (ver el bloque de estilo
// abajo) — así window.print() (disparado desde imprimir.ts) imprime SOLO
// este nodo, no el resto de /cobro.
//
// Ancho fijo por filas flex (nombre a la izquierda, importe a la derecha)
// en vez de una cuadrícula de caracteres monoespaciados de ancho fijo: así
// no se rompe si el rollo real es de 58mm en vez de 80mm — el texto envuelve
// en vez de desbordar o cortarse. Lo único que SÍ depende del ancho físico es
// el `@page { size }`: se refleja el que ya eligió Configuración → Impresora
// al conectar el agente (agente-config.ts) — mismo ajuste por instalación que
// usa el agente (agente-go/internal/agente/escpos.go AnchoCaracteres), no un
// valor fijo de la plataforma.

import { useCallback, useEffect, useRef, useState } from "react";
import { formatPeso } from "@/lib/catalogo/formato";
import type { FormaPago } from "@/lib/types";
import type { TicketVenta } from "@/lib/impresion/ticket";
import { leerConfigAgente } from "@/lib/impresion/agente-config";

const FORMAS_LABEL: Record<FormaPago, string> = {
  efectivo: "Efectivo",
  tarjeta: "Tarjeta",
  transferencia: "Transferencia",
};

export const ID_RECIBO_IMPRIMIBLE = "recibo-imprimible";

interface Props {
  ticket: TicketVenta | null;
}

export function ReciboTermico({ ticket }: Props) {
  // Arranca en 80mm (lo mismo que devuelve leerConfigAgente() en el servidor,
  // sin localStorage) y se actualiza tras montar — evita un mismatch de
  // hidratación en el <style> si el ancho guardado fuera 58mm. Guard de
  // montaje + función async con un `await` antes del setState: mismo patrón
  // que probarConexion() en use-agente-impresion.ts, que es lo que mantiene
  // contenta a react-hooks/set-state-in-effect en este código base.
  const [anchoMm, setAnchoMm] = useState<58 | 80>(80);
  const montadoRef = useRef(true);
  const leerAncho = useCallback(async () => {
    await Promise.resolve();
    const mm = leerConfigAgente().anchoPapel ?? 80;
    if (montadoRef.current) setAnchoMm(mm);
  }, []);
  useEffect(() => {
    montadoRef.current = true;
    void leerAncho();
    return () => {
      montadoRef.current = false;
    };
  }, [leerAncho]);

  return (
    <>
      <style>{`
        @page { size: ${anchoMm}mm auto; margin: 0; }
        @media screen {
          #${ID_RECIBO_IMPRIMIBLE} { display: none; }
        }
        @media print {
          body * { visibility: hidden; }
          #${ID_RECIBO_IMPRIMIBLE}, #${ID_RECIBO_IMPRIMIBLE} * { visibility: visible; }
          #${ID_RECIBO_IMPRIMIBLE} {
            display: block;
            position: absolute;
            left: 0;
            top: 0;
            width: 100%;
          }
        }
      `}</style>

      <div
        id={ID_RECIBO_IMPRIMIBLE}
        style={{
          fontFamily: "var(--font-ibm-plex-mono), monospace",
          fontSize: "12px",
          lineHeight: 1.4,
          color: "#000",
          background: "#fff",
          padding: "3mm",
          width: "100%",
          boxSizing: "border-box",
        }}
      >
        {ticket && (
          <>
            <div style={{ textAlign: "center", fontWeight: 700, fontSize: "13px" }}>
              {ticket.negocio}
            </div>
            {/* TODO: domicilio/RFC/teléfono configurables por tenant — no
                inventar datos fiscales; se omite hasta que existan. */}

            {/* Reimpresión (Sprint 10C): copia desde /ventas, no el original. */}
            {ticket.reimpresion && (
              <div style={{ textAlign: "center", fontWeight: 700 }}>REIMPRESIÓN</div>
            )}

            <Divisoria />

            <Fila izq={`Folio: ${ticket.folio}`} der={formatHora(ticket.fecha)} />
            {ticket.cajero && <div>{`Cajero: ${ticket.cajero}`}</div>}

            <Divisoria />

            {ticket.lineas.map((l, i) => (
              <Fila
                key={i}
                // Nivel de mayoreo (Sprint 9A): se marca solo en las líneas NO
                // normales (l.nivel presente) — transparencia para el cliente de
                // mayoreo. Las normales salen idénticas a siempre.
                izq={`${l.cantidad}${l.vendidoPor === "peso" ? "kg" : ""}  ${l.nombre}${l.nivel ? ` (${l.nivel})` : ""}`}
                der={formatPeso(l.importe)}
              />
            ))}

            <Divisoria />

            <Fila izq="Subtotal" der={formatPeso(ticket.subtotal)} />
            <Fila izq="TOTAL" der={formatPeso(ticket.total)} negrita />
            {ticket.pagos.map((p, i) => (
              <div key={i}>
                <Fila izq={FORMAS_LABEL[p.forma]} der={formatPeso(p.recibido ?? p.monto)} />
                {p.forma === "efectivo" && p.cambio != null && (
                  <Fila izq="Cambio" der={formatPeso(p.cambio)} />
                )}
              </div>
            ))}

            {/* Venta a crédito (Sprint 7): marca + cliente + saldo tras la venta. */}
            {ticket.aCredito && (
              <>
                <Divisoria />
                <div style={{ textAlign: "center", fontWeight: 700 }}>A CRÉDITO</div>
                {ticket.clienteNombre && <Fila izq="Cliente" der={ticket.clienteNombre} />}
                {ticket.saldoNuevo != null && <Fila izq="Saldo" der={formatPeso(ticket.saldoNuevo)} />}
              </>
            )}

            <Divisoria />

            <div style={{ textAlign: "center" }}>¡Gracias por su compra!</div>
          </>
        )}
      </div>
    </>
  );
}

function Divisoria() {
  return <div style={{ borderTop: "1px dashed #000", margin: "2mm 0" }} />;
}

function Fila({ izq, der, negrita }: { izq: string; der: string; negrita?: boolean }) {
  return (
    <div
      style={{
        display: "flex",
        justifyContent: "space-between",
        gap: "6px",
        fontWeight: negrita ? 700 : 400,
        fontSize: negrita ? "13px" : undefined,
      }}
    >
      <span style={{ overflowWrap: "anywhere" }}>{izq}</span>
      <span style={{ whiteSpace: "nowrap" }}>{der}</span>
    </div>
  );
}

function formatHora(iso: string): string {
  return new Date(iso).toLocaleString("es-MX", {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}
