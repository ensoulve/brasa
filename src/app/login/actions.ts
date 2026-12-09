"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { MENSAJE_SALIDA } from "./motivos";

export type LoginState = { error?: string } | undefined;

export async function iniciarSesion(
  _prev: LoginState,
  formData: FormData,
): Promise<LoginState> {
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");

  if (!email || !password) {
    return { error: "Escribe tu correo y contraseña." };
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });

  if (error) {
    return { error: "Correo o contraseña incorrectos." };
  }

  // La contraseña es correcta, pero eso no basta: un empleado dado de baja
  // (o sin perfil en ninguna tienda) no debe quedarse con una sesión que solo
  // lo rebotaría a /auth/salir. Se le dice aquí mismo, sin dejarle cookie.
  // mi_sesion() ya usa el JWT recién emitido (auditoría 9-dic-2026, M3).
  const { data: perfil, error: errorPerfil } = await supabase.rpc("mi_sesion");
  const motivo = errorPerfil
    ? "No se pudo confirmar tu usuario. Intenta de nuevo."
    : !perfil
      ? MENSAJE_SALIDA["sin-perfil"]
      : !(perfil as { activo: boolean }).activo
        ? MENSAJE_SALIDA.baja
        : null;
  if (motivo) {
    await supabase.auth.signOut({ scope: "local" });
    return { error: motivo };
  }

  redirect("/cobro");
}
