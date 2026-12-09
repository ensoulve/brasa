// Dueño de una operación de la cola offline (auditoría 9-dic-2026, M4).
// Sin directivas: lo usan la cola (navegador) y las acciones (servidor).
//
// Cada venta/abono/evento de turno que se guarda sin internet lleva quién la
// hizo y en qué tienda. Al sincronizar, la acción compara contra la sesión
// real de la cookie y NO la registra si es de otra persona u otra tienda
// (antes se subía a nombre de quien tuviera la sesión en ese momento, y en
// un equipo compartido por dos tiendas, a la tienda equivocada).

export interface DuenoOperacion {
  tenantId: string;
  usuarioId: string;
  nombre: string;
}

// Lo que viaja a la acción del servidor (el nombre solo sirve en pantalla).
export type OperacionEsperada = Pick<DuenoOperacion, "tenantId" | "usuarioId">;

export const CODIGO_OTRA_SESION = "otra_sesion";
export const CODIGO_OTRA_TIENDA = "otra_tienda";

export type MotivoEspera = typeof CODIGO_OTRA_SESION | typeof CODIGO_OTRA_TIENDA;

// null = puede registrarse con esta sesión. `esperado` ausente = operación
// encolada antes de este cambio (sin dueño): se sube como antes.
export function motivoDeEspera(
  esperado: OperacionEsperada | null | undefined,
  sesion: { tenantId: string; usuarioId: string },
): MotivoEspera | null {
  if (!esperado) return null;
  if (esperado.tenantId !== sesion.tenantId) return CODIGO_OTRA_TIENDA;
  if (esperado.usuarioId !== sesion.usuarioId) return CODIGO_OTRA_SESION;
  return null;
}
