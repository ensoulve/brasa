"use server";
// Cambiar la contraseña propia (pantalla "Tu acceso", 9-dic-2026). Hasta ahora
// no había forma de hacerlo desde la app: la tienda real arranca con
// contraseñas iniciales generadas por scripts/crear-tienda.mjs y cada persona
// debe poder poner la suya.
//
// Se pide la contraseña ACTUAL aunque haya sesión: una caja se queda abierta
// en el mostrador y quien pase no debe poder adueñarse de la cuenta. Se
// comprueba iniciando sesión aparte, con un cliente sin cookies, y esa sesión
// de prueba se cierra al momento (scope "local": solo esa, no las demás del
// usuario). El cambio se hace con la sesión real de la cookie.

import { createClient as clienteSinCookies } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { requireSesion } from "@/lib/auth/dal";
import { ErrorDeNegocio } from "@/lib/acciones/errores";
import { comoResultado } from "@/lib/acciones/servidor";
import { mensajeDeErrorAuth, problemaConContrasenaNueva } from "./contrasena";

async function cambiarContrasenaBase(actual: string, nueva: string, confirmacion: string): Promise<void> {
  const sesion = await requireSesion();
  const problema = problemaConContrasenaNueva(actual, nueva, confirmacion);
  if (problema) throw new ErrorDeNegocio(problema);
  if (!sesion.email) throw new ErrorDeNegocio("Tu cuenta no tiene correo; pide al dueño que la revise.");

  const prueba = clienteSinCookies(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    { auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false } },
  );
  const { data: comprobada, error: eActual } = await prueba.auth.signInWithPassword({ email: sesion.email, password: actual });
  if (eActual || comprobada.user?.id !== sesion.id) {
    throw new ErrorDeNegocio(mensajeDeErrorAuth(eActual?.code) ?? "La contraseña actual no es correcta.");
  }
  await prueba.auth.signOut({ scope: "local" });

  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ password: nueva });
  if (error) {
    const visible = mensajeDeErrorAuth(error.code);
    if (visible) throw new ErrorDeNegocio(visible);
    console.error(JSON.stringify({ evento: "cambiar_contrasena", codigo: error.code ?? null, estado: error.status ?? null }));
    throw new ErrorDeNegocio("No se pudo cambiar la contraseña. Intenta de nuevo.");
  }
}

export async function cambiarContrasena(...args: Parameters<typeof cambiarContrasenaBase>) {
  return comoResultado(() => cambiarContrasenaBase(...args));
}
