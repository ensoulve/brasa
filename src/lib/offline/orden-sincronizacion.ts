// Orden único de sincronización de las colas offline (ver sincronizar.ts).
// Módulo puro (sin IndexedDB ni server actions) para poder probarlo con
// node --test.

import type { AbonoPendiente, VentaPendiente } from "./cola";
import type { EventoTurnoPendiente } from "./cola-turno";

export type ItemSincronizable =
  | { clase: "turno"; creadoEn: string; registro: EventoTurnoPendiente }
  | { clase: "venta"; creadoEn: string; registro: VentaPendiente }
  | { clase: "abono"; creadoEn: string; registro: AbonoPendiente };

// En un EMPATE exacto de hora, lo que abre un turno va primero y lo que lo
// cierra va al final: una venta con la misma marca de tiempo que la apertura
// o el cierre debe caer DENTRO del turno, nunca después de su corte.
function prioridad(item: ItemSincronizable): number {
  if (item.clase !== "turno") return 1;
  if (item.registro.tipo === "abrir") return 0;
  if (item.registro.tipo === "cerrar") return 2;
  return 1;
}

// Más viejo primero por la hora real (creadoEn, ISO del mismo reloj del
// dispositivo). Orden estable para lo demás.
export function ordenarCronologico(items: ItemSincronizable[]): ItemSincronizable[] {
  return items
    .map((item, i) => ({ item, i }))
    .sort((a, b) => {
      const t = Date.parse(a.item.creadoEn) - Date.parse(b.item.creadoEn);
      if (t !== 0) return t;
      const p = prioridad(a.item) - prioridad(b.item);
      if (p !== 0) return p;
      return a.i - b.i;
    })
    .map(({ item }) => item);
}
