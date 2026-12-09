"use client";
// Quién está operando esta caja ahora mismo (auditoría 9-dic-2026, M4): la
// persona de la sesión real, o la del PIN si el modo PIN está activo, en la
// tienda de la sesión. Lo fija app-shell.tsx; la cola offline lo guarda en
// cada operación que encola para no subirla después a nombre de otra persona
// u otra tienda (ver src/lib/acciones/dueno-operacion.ts).

import type { DuenoOperacion } from "@/lib/acciones/dueno-operacion";

let actual: DuenoOperacion | null = null;

export function fijarOperador(operador: DuenoOperacion | null): void {
  actual = operador;
}

export function operadorActual(): DuenoOperacion | null {
  return actual;
}
