import "server-only";
import { cache } from "react";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { Sesion, RolClave, Familia } from "@/lib/types";

type TenantRow = {
  id: string;
  nombre: string;
  tipo_negocio: string;
  familia: Familia;
  modulos_activos: Record<string, boolean> | null;
};

type RolClaveEmbed = { clave: string } | { clave: string }[] | null;
type PerfilConRoles = {
  nombre: string;
  tenant: TenantRow | TenantRow[] | null;
  usuario_rol: { rol: RolClaveEmbed }[] | null;
};

// Capa de acceso a datos (DAL). Centraliza la verificación de sesión + el
// tenant y los roles del usuario. `cache` evita repetir la consulta por render.
//
// El id del usuario se lee del header `x-user-id`, que pone el middleware
// (src/middleware.ts) tras validar la sesión con auth.getUser() (esa sí pega
// a la red, contra Supabase Auth). El middleware corre SIEMPRE antes de
// cualquier Server Component o Server Action (su matcher cubre todas las
// rutas no estáticas) y es la única fuente de verdad de la sesión — volver a
// llamar auth.getUser() aquí repetiría ese mismo viaje de red en cada
// navegación sin verificar nada nuevo. perfil + tenant + roles van en UNA
// sola consulta (antes eran dos, en serie) para ahorrar otro viaje de red.
export const getSesion = cache(async (): Promise<Sesion | null> => {
  const h = await headers();
  const userId = h.get("x-user-id");
  if (!userId) return null;

  const supabase = await createClient();
  // maybeSingle() (no single()): "sin filas" es un perfil legítimamente
  // inexistente -> sin sesión (data null, error null). Cualquier otro
  // resultado con error es un fallo real de Supabase, no "no tiene perfil";
  // no lo tragamos en silencio como si el usuario no existiera. A diferencia
  // de single(), esto no depende de un código de error concreto de PostgREST.
  const { data: perfil, error } = await supabase
    .from("perfil")
    .select(
      "nombre, tenant:tenant_id ( id, nombre, tipo_negocio, familia, modulos_activos ), usuario_rol ( rol:rol_id ( clave ) )",
    )
    .eq("id", userId)
    .maybeSingle();

  if (error) {
    throw new Error(`getSesion: error al leer perfil — ${error.message}`);
  }
  if (!perfil) return null;

  const p = perfil as unknown as PerfilConRoles;
  const tenant = Array.isArray(p.tenant) ? p.tenant[0] : p.tenant;
  if (!tenant) return null;

  const roles = (p.usuario_rol ?? [])
    .map((r) => (Array.isArray(r.rol) ? r.rol[0]?.clave : r.rol?.clave))
    .filter((c): c is RolClave => c === "cajero" || c === "dueno_admin");

  return {
    id: userId,
    email: h.get("x-user-email"),
    nombre: p.nombre,
    tenant: {
      id: tenant.id,
      nombre: tenant.nombre,
      tipo_negocio: tenant.tipo_negocio,
      familia: tenant.familia,
      modulos_activos: tenant.modulos_activos ?? {},
    },
    roles,
  };
});

// Exige sesión; si no hay, manda a /login.
export const requireSesion = cache(async (): Promise<Sesion> => {
  const sesion = await getSesion();
  if (!sesion) redirect("/login");
  return sesion;
});

// Exige un rol concreto; si no lo tiene, regresa al cobro.
export async function requireRol(rol: RolClave): Promise<Sesion> {
  const sesion = await requireSesion();
  if (!sesion.roles.includes(rol)) redirect("/cobro");
  return sesion;
}

export function tieneRol(sesion: Sesion, rol: RolClave): boolean {
  return sesion.roles.includes(rol);
}
