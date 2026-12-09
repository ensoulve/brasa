"use server";
// Registro con código (9-dic-2026). Crea la cuenta con Supabase Auth y le pasa
// el código en los metadatos; el trigger brasa_alta.alta_con_codigo (ver
// 20261209000010_alta_con_codigo.sql) lo valida, lo gasta y crea la tienda o
// liga al empleado. Si el código no sirve, Supabase Auth no crea el usuario
// y regresa un error de base genérico: como aquí ya se validó todo lo demás,
// ese error se explica como "revisa el código".

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { normalizarCodigo, problemaConRegistro, tipoDeCodigo } from "@/lib/alta/registro";
import { mensajeDeErrorAuth, problemaConContrasenaNueva } from "@/lib/auth/contrasena";

export type RegistroState = { error?: string; confirmarCorreo?: string } | undefined;

const ORIGEN_PRODUCCION = "https://brasa.ensoulve.com";

// A dónde manda Supabase el enlace de confirmación (si el proyecto la pide).
// Solo el propio sitio o localhost; Supabase Auth vuelve a validar la URL.
async function origen(): Promise<string> {
  const h = await headers();
  const o = h.get("origin");
  if (o === ORIGEN_PRODUCCION || (o && /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(o))) return o;
  return ORIGEN_PRODUCCION;
}

export async function registrarse(_prev: RegistroState, formData: FormData): Promise<RegistroState> {
  const datos = {
    codigo: String(formData.get("codigo") ?? ""),
    tienda: String(formData.get("tienda") ?? ""),
    nombre: String(formData.get("nombre") ?? ""),
    correo: String(formData.get("correo") ?? ""),
  };
  const contrasena = String(formData.get("contrasena") ?? "");
  const confirmacion = String(formData.get("confirmacion") ?? "");

  const problema = problemaConRegistro(datos) ?? problemaConContrasenaNueva("", contrasena, confirmacion);
  if (problema) return { error: problema };

  const esTienda = tipoDeCodigo(datos.codigo) === "tienda";
  const correo = datos.correo.trim().toLowerCase();
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email: correo,
    password: contrasena,
    options: {
      data: {
        codigo_alta: normalizarCodigo(datos.codigo),
        nombre: datos.nombre.trim(),
        ...(esTienda ? { tienda: datos.tienda.trim() } : {}),
      },
      emailRedirectTo: `${await origen()}/auth/confirmar`,
    },
  });

  if (error) {
    if (error.code === "user_already_exists" || error.code === "email_exists") {
      return { error: "Ese correo ya tiene cuenta. Entra con él o usa otro." };
    }
    if (error.code === "signup_disabled" || error.code === "email_provider_disabled") {
      console.error(JSON.stringify({ evento: "registro", codigo: error.code }));
      return { error: "El registro de cuentas está apagado. Avisa a ENSOULVE." };
    }
    if (error.code === "email_address_not_authorized") {
      // El correo de Supabase de fábrica solo manda a miembros del equipo
      // del proyecto: hace falta SMTP propio o apagar la confirmación.
      console.error(JSON.stringify({ evento: "registro", codigo: error.code }));
      return { error: "No se pudo mandar el correo de confirmación a esa dirección. Avisa a ENSOULVE." };
    }
    const visible = mensajeDeErrorAuth(error.code);
    if (visible) return { error: visible };
    if (error.status === 500 || error.code === "unexpected_failure") {
      return { error: "No se pudo crear la cuenta con ese código. Revísalo: cada código sirve una sola vez y vence." };
    }
    console.error(JSON.stringify({ evento: "registro", codigo: error.code ?? null, estado: error.status ?? null }));
    return { error: "No se pudo crear la cuenta. Intenta de nuevo." };
  }

  // Con confirmación de correo activa, Supabase no revela si el correo ya
  // existía: regresa un usuario sin identidades y no manda nada.
  if (data.user && (data.user.identities ?? []).length === 0) {
    return { error: "Ese correo ya tiene cuenta. Entra con él o usa otro." };
  }
  if (data.session) {
    // Sin confirmación de correo, Supabase Auth firma el primer token con el
    // usuario que trae en memoria, sin la tienda que puso el trigger: con ese
    // token RLS no deja ver nada. Renovarlo lo vuelve a leer de la base.
    const { data: renovada, error: errorRenovar } = await supabase.auth.refreshSession();
    if (errorRenovar || !renovada.session?.user.app_metadata?.tenant_id) {
      console.error(JSON.stringify({ evento: "registro_sin_tienda", codigo: errorRenovar?.code ?? null }));
      return { error: "La cuenta se creó, pero no se pudo abrir tu sesión. Entra con tu correo y contraseña." };
    }
    redirect("/cobro");
  }
  return { confirmarCorreo: correo };
}
