// Modelo del trabajo de impresión (Sprint 6 · impresión, paso 1/6 — ver
// docs/03-tecnico/Arquitectura_de_Impresion.md §6). ÚNICA fuente de verdad
// de qué lleva un ticket: tanto el fallback por navegador (este paso, ver
// imprimir.ts + recibo-termico.tsx) como el futuro agente de impresión local
// (paso 2, ESC-POS) parten de este mismo tipo — construirlo una vez aquí
// evita que agente y fallback se desincronicen sobre qué campos lleva.
//
// Módulo puro (sin "use client"/"use server"): solo tipos y una función que
// arma el payload a partir de datos ya calculados — no toca red ni DOM, así
// que es seguro de importar tanto en componentes de servidor como de cliente.

import type { FormaPago } from "@/lib/types";

// "ticket" = mostrador (Comercio, hoy). "cocina"/"barra" quedan reservadas
// para cuando el vertical Restaurante rutee comandas por área (§3.6) — el
// campo existe desde ahora para no tener que rehacer el payload entonces.
export type AreaImpresion = "ticket" | "cocina" | "barra";

export interface LineaTicket {
  nombre: string;
  cantidad: number;
  precioUnitario: number; // centavos
  importe: number;        // centavos
  vendidoPor?: "unidad" | "peso";
  // Nivel de precio aplicado (Sprint 9A). OPCIONAL y solo presente cuando NO es
  // el precio normal: se imprime como etiqueta corta en la línea (pantalla y
  // papel) para dar transparencia al cliente de mayoreo. Ausente = precio
  // normal → la línea sale idéntica a antes (los golden del agente Go no
  // cambian, igual que el bloque de crédito).
  nivel?: string;
}

export interface PagoTicket {
  forma: FormaPago;
  monto: number;            // centavos
  recibido: number | null;  // centavos; solo forma "efectivo"
  cambio: number | null;    // centavos; solo forma "efectivo"
}

export interface TicketVenta {
  area: AreaImpresion;
  negocio: string;       // sesion.tenant.nombre
  folio: string;
  fecha: string;         // ISO — se formatea al renderizar (recibo-termico.tsx), no aquí
  cajero: string | null; // sesion.nombre; null si no se conoce (no debería pasar en /cobro)
  lineas: LineaTicket[];
  subtotal: number; // centavos
  total: number;    // centavos
  pagos: PagoTicket[];
  abrirCajon: boolean; // el agente (paso 2) lo lee para decidir si pulsa el cajón
  // Crédito (Sprint 7) — campos OPCIONALES: una venta normal los omite, así el
  // ticket sale byte-idéntico (los tests golden del agente Go no cambian). En
  // una venta a crédito marcan "A CRÉDITO" + cliente + saldo tras la venta.
  aCredito?: boolean;
  clienteNombre?: string | null;
  saldoNuevo?: number | null; // centavos, saldo del cliente después de esta venta
  // Reimpresión (Sprint 10C) — campo OPCIONAL: una venta recién cobrada lo omite,
  // así el ticket sale byte-idéntico (los golden del agente Go no cambian). Al
  // reimprimir una copia desde /ventas se marca true → el encabezado dice
  // "REIMPRESIÓN" (pantalla y papel) para no confundir la copia con el original.
  reimpresion?: boolean;
}

// Arma el TicketVenta a partir de datos YA confirmados (folio/total reales
// del servidor cuando los hay — nunca se recalculan aquí). `area` por
// defecto "ticket"; `abrirCajon` se deriva solo (solo tiene sentido abrir el
// cajón si hubo efectivo de por medio — una venta 100% tarjeta/transferencia
// no debería disparar el pulso).
export function construirTicket(datos: {
  area?: AreaImpresion;
  negocio: string;
  folio: string;
  fecha: string;
  cajero: string | null;
  lineas: LineaTicket[];
  subtotal: number;
  total: number;
  pagos: PagoTicket[];
  aCredito?: boolean;
  clienteNombre?: string | null;
  saldoNuevo?: number | null;
  reimpresion?: boolean;
}): TicketVenta {
  return {
    area: datos.area ?? "ticket",
    negocio: datos.negocio,
    folio: datos.folio,
    fecha: datos.fecha,
    cajero: datos.cajero,
    lineas: datos.lineas,
    subtotal: datos.subtotal,
    total: datos.total,
    pagos: datos.pagos,
    abrirCajon: datos.pagos.some((p) => p.forma === "efectivo"),
    // Solo se incluyen si es a crédito, para no alterar el ticket normal.
    ...(datos.aCredito
      ? { aCredito: true, clienteNombre: datos.clienteNombre ?? null, saldoNuevo: datos.saldoNuevo ?? null }
      : {}),
    // Solo se incluye al reimprimir, para no alterar el ticket normal (byte-idéntico).
    ...(datos.reimpresion ? { reimpresion: true } : {}),
  };
}
