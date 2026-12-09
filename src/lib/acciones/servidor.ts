import "server-only";
// Envoltura de las Server Actions de escritura: convierte un error de negocio
// en un Resultado (ver ./resultado.ts para el porqué). Las señales de Next
// (redirect a /auth/salir cuando no hay sesión, notFound…) se vuelven a
// lanzar tal cual con unstable_rethrow, para que sigan navegando.

import { unstable_rethrow } from "next/navigation";
import { ErrorDeNegocio, mensajeVisible } from "./errores";
import type { Resultado } from "./resultado";
import { CODIGO_OTRA_SESION, CODIGO_OTRA_TIENDA, motivoDeEspera, type OperacionEsperada } from "./dueno-operacion";

export async function comoResultado<T>(fn: () => Promise<T>): Promise<Resultado<T>> {
  try {
    return { ok: true, valor: await fn() };
  } catch (e) {
    unstable_rethrow(e);
    const codigo = e instanceof ErrorDeNegocio ? e.codigo : undefined;
    return codigo ? { ok: false, error: mensajeVisible(e), codigo } : { ok: false, error: mensajeVisible(e) };
  }
}

// Cola offline (M4): la operación solo se registra con la sesión de quien la
// hizo, en su tienda. Si no, regresa un código que la cola entiende como
// "espera", no como error.
export function exigirDuenoOperacion(
  sesion: { id: string; tenant: { id: string } },
  esperado: OperacionEsperada | null | undefined,
): void {
  const motivo = motivoDeEspera(esperado, { tenantId: sesion.tenant.id, usuarioId: sesion.id });
  if (motivo === CODIGO_OTRA_TIENDA) {
    throw new ErrorDeNegocio("Esta operación es de otra tienda.", CODIGO_OTRA_TIENDA);
  }
  if (motivo === CODIGO_OTRA_SESION) {
    throw new ErrorDeNegocio("Esta operación la hizo otra persona: se sube cuando esa persona entre en esta caja.", CODIGO_OTRA_SESION);
  }
}
