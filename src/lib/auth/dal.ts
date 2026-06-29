import "server-only";
import { cache } from "react";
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

// Capa de acceso a datos (DAL). Centraliza la verificación de sesión + el
// tenant y los roles del usuario. `cache` evita repetir la consulta por render.
export const getSesion = cache(async (): Promise<Sesion | null> => {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const { data: perfil } = await supabase
    .from("perfil")
    .select("nombre, tenant:tenant_id ( id, nombre, tipo_negocio, familia, modulos_activos )")
    .eq("id", user.id)
    .single();

  if (!perfil) return null;

  const raw = (perfil as { tenant: TenantRow | TenantRow[] | null }).tenant;
  const tenant = Array.isArray(raw) ? raw[0] : raw;
  if (!tenant) return null;

  const { data: rolesRows } = await supabase
    .from("usuario_rol")
    .select("rol:rol_id ( clave )")
    .eq("perfil_id", user.id);

  const roles = ((rolesRows ?? []) as { rol: { clave: string } | { clave: string }[] | null }[])
    .map((r) => (Array.isArray(r.rol) ? r.rol[0]?.clave : r.rol?.clave))
    .filter((c): c is RolClave => c === "cajero" || c === "dueno_admin");

  return {
    id: user.id,
    email: user.email ?? null,
    nombre: (perfil as { nombre: string }).nombre,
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
