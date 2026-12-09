import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { Sesion, RolClave, Familia } from "@/lib/types";

type SesionRpc = {
  id: string;
  nombre: string;
  activo: boolean;
  email: string | null;
  tenant: {
    id: string;
    nombre: string;
    tipo_negocio: string;
    familia: Familia;
    modulos_activos: Record<string, boolean> | null;
  };
  roles: string[];
};

// Resultado completo de resolver la sesión: además de "hay / no hay", dice
// POR QUÉ no hay, para que requireSesion mande a la pantalla correcta.
export type EstadoSesion =
  | { tipo: "ok"; sesion: Sesion }
  | { tipo: "sin-sesion" }   // no hay JWT válido (o el middleware no corrió)
  | { tipo: "baja" }         // el dueño dio de baja a este usuario
  | { tipo: "sin-perfil" };  // JWT válido pero sin perfil en su tienda

// Capa de acceso a datos (DAL). Centraliza la sesión: usuario, tienda y roles
// en UNA llamada (`mi_sesion()`), con `cache` para no repetirla en el mismo
// render.
//
// La identidad sale del JWT de la cookie, verificado por PostgREST con las
// llaves del proyecto (auth.uid() dentro de mi_sesion) — NO de un header.
// Antes se leía `x-user-id`, que solo el middleware limpiaba: si el
// middleware no corría (un bypass del framework, una ruta fuera del matcher),
// un cajero con sesión podía mandar el id del dueño y pasar requireRol
// (auditoría 9-dic-2026, A7). Cuesta lo mismo que antes: sustituye a la
// consulta de perfil + tienda + roles que ya se hacía; el auth.getUser() del
// middleware sigue siendo la única verificación contra Supabase Auth.
export const resolverSesion = cache(async (): Promise<EstadoSesion> => {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("mi_sesion");

  if (error) {
    // JWT ausente, vencido o inválido (PostgREST: PGRST301/PGRST302/401), o
    // un anónimo sin permiso de ejecutar (42501): no hay sesión utilizable.
    if (error.code === "42501" || error.code?.startsWith("PGRST3")) {
      return { tipo: "sin-sesion" };
    }
    throw new Error(`getSesion: error al leer la sesión — ${error.message}`);
  }
  if (!data) return { tipo: "sin-perfil" };

  const p = data as SesionRpc;
  if (!p.activo) return { tipo: "baja" };

  const roles = (p.roles ?? []).filter(
    (c): c is RolClave => c === "cajero" || c === "dueno_admin",
  );

  return {
    tipo: "ok",
    sesion: {
      id: p.id,
      email: p.email,
      nombre: p.nombre,
      tenant: {
        id: p.tenant.id,
        nombre: p.tenant.nombre,
        tipo_negocio: p.tenant.tipo_negocio,
        familia: p.tenant.familia,
        modulos_activos: p.tenant.modulos_activos ?? {},
      },
      roles,
    },
  };
});

export const getSesion = cache(async (): Promise<Sesion | null> => {
  const estado = await resolverSesion();
  return estado.tipo === "ok" ? estado.sesion : null;
});

// Exige sesión. Si no la hay, cierra la cookie (si quedó una) y manda a
// /login con el motivo: mandar directo a /login con una cookie válida haría un
// ciclo (el middleware regresa a /cobro a quien trae sesión de Supabase).
export const requireSesion = cache(async (): Promise<Sesion> => {
  const estado = await resolverSesion();
  if (estado.tipo === "ok") return estado.sesion;
  redirect(`/auth/salir?motivo=${estado.tipo}`);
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
