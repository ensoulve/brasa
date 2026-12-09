import "server-only";
// Envoltura de las Server Actions de escritura: convierte un error de negocio
// en un Resultado (ver ./resultado.ts para el porqué). Las señales de Next
// (redirect a /auth/salir cuando no hay sesión, notFound…) se vuelven a
// lanzar tal cual con unstable_rethrow, para que sigan navegando.

import { unstable_rethrow } from "next/navigation";
import { mensajeVisible } from "./errores";
import type { Resultado } from "./resultado";

export async function comoResultado<T>(fn: () => Promise<T>): Promise<Resultado<T>> {
  try {
    return { ok: true, valor: await fn() };
  } catch (e) {
    unstable_rethrow(e);
    return { ok: false, error: mensajeVisible(e) };
  }
}
