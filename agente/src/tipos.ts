// Contrato del ticket — ÚNICA fuente de verdad, reutilizada de la app.
//
// NO se define aquí: se reexporta el mismo `TicketVenta` que arma la app en
// src/lib/impresion/ticket.ts. Es un reexport SOLO de tipos (`export type`),
// así que en tiempo de ejecución no arrastra NADA de la app (ni
// `construirTicket`, ni `@/lib/types`) — todo se borra al compilar. El agente
// recibe el payload como JSON por HTTP y lo valida (ver validar.ts); este
// import solo le da seguridad de tipos en tiempo de compilación.
//
// Si algún día cambia la forma del ticket, cambia en un solo lugar (la app) y
// el agente falla a compilar hasta alinearse — que es exactamente lo que
// queremos para que agente y app nunca se desincronicen.
export type {
  TicketVenta,
  LineaTicket,
  PagoTicket,
  AreaImpresion,
} from "../../src/lib/impresion/ticket";
