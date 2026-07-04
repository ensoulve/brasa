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
// en vez de desbordar o cortarse.

import { formatPeso } from "@/lib/catalogo/formato";
import type { FormaPago } from "@/lib/types";
import type { TicketVenta } from "@/lib/impresion/ticket";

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
  return (
    <>
      <style>{`
        @page { size: 80mm auto; margin: 0; }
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

            <Divisoria />

            <Fila izq={`Folio: ${ticket.folio}`} der={formatHora(ticket.fecha)} />
            {ticket.cajero && <div>{`Cajero: ${ticket.cajero}`}</div>}

            <Divisoria />

            {ticket.lineas.map((l, i) => (
              <Fila
                key={i}
                izq={`${l.cantidad}  ${l.nombre}`}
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
