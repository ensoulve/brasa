// Lógica PURA de tickets en espera (Sprint 12) — sin IndexedDB, a propósito:
// `node --test` no puede resolver el import relativo real de ./db.ts (Node
// exige extensión explícita en ESM; el resto del proyecto usa imports sin
// extensión porque así los resuelve el bundler de Next). Separando lo puro
// aquí, en-espera.test.ts puede probarlo sin arrastrar ese import. El CRUD
// real vive en ./en-espera.ts, que reexporta todo esto.

import type { CarritoLinea } from "@/app/(app)/cobro/_components/cobro-client";

export interface TicketEnEspera {
  id: string;            // uuid estable (crypto.randomUUID) — sync-ready
  numero: number;         // consecutivo local para el label "Ticket N"
  nombre?: string;        // opcional, tecleado al aparcar (nombre del cliente)
  creadoEn: number;       // Date.now()
  actualizadoEn: number;  // Date.now() en cada guardado — sync-ready
  carrito: CarritoLinea[];
  clienteId: string | null;
  telefono: string;
}

// Siguiente consecutivo local — máximo `numero` de la lista + 1, arranca en
// 1 con la lista vacía.
export function siguienteNumeroDe(tickets: TicketEnEspera[]): number {
  return tickets.reduce((max, t) => Math.max(max, t.numero), 0) + 1;
}

// ¿Ya caducó? — sin depender del reloj real, para que la prueba sea determinista.
export function estaCaducado(actualizadoEn: number, umbralDias: number, ahora: number): boolean {
  return ahora - actualizadoEn > umbralDias * 24 * 60 * 60 * 1000;
}
