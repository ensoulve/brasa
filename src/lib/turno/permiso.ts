// ¿Quién puede registrar entradas/salidas de efectivo o cerrar el turno
// abierto? (9-dic-2026, cambios de /turno que estaban sin subir desde el 19-ago.)
//
// La misma regla que ya aplica el servidor en cerrar_turno(),
// registrar_movimiento_caja() y cancelar_movimiento_caja(): quien abrió el
// turno o el dueño. Aquí solo sirve para que la pantalla no ofrezca algo que
// el servidor va a rechazar (sin red, el rechazo llegaría horas después, al
// sincronizar, y el corte local ya habría contado ese efectivo).
//
// Lógica pura y sin imports en tiempo de ejecución, para que `node --test` la
// pruebe sin arrastrar IndexedDB (ver en-espera-util.ts). Por eso el prefijo
// de los ids locales vive aquí y turno-local.ts lo toma de este archivo.

// Id de un turno o movimiento creado en este dispositivo sin red, que todavía
// no tiene id del servidor.
export const PREFIJO_ID_LOCAL = "local-";

export function esIdTurnoLocal(id: string): boolean {
  return id.startsWith(PREFIJO_ID_LOCAL);
}

export interface TurnoParaPermiso {
  id: string;
  cajero_id: string | null;
}

export function puedeOperarTurno(turno: TurnoParaPermiso | null, usuarioId: string, esDueno: boolean): boolean {
  if (!turno) return false;
  if (esDueno) return true;
  // Un turno abierto sin red en ESTE dispositivo todavía no tiene cajero
  // (cajero_id null): lo abrió quien está usando la caja. Al sincronizar, el
  // servidor lo registra a nombre de esa sesión.
  if (esIdTurnoLocal(turno.id)) return true;
  return turno.cajero_id !== null && turno.cajero_id === usuarioId;
}
