"use server";
// Latido de caja (observabilidad, 9-dic-2026; migración 20261209000009). La
// caja manda un resumen de su cola offline; la tienda, el usuario y la hora
// los pone la base (registrar_latido_caja).
//
// Sin requireSesion() a propósito: esto corre en segundo plano cada pocos
// minutos, también en modo PIN, y requireSesion() sin sesión REDIRIGE a
// /auth/salir; aquí un "sin sesión" solo debe fallar en silencio. La RPC
// exige auth.uid() + tienda del JWT por su cuenta (no confía en nada que no
// venga del JWT verificado por PostgREST).

import { createClient } from "@/lib/supabase/server";
import { errorDeBase } from "@/lib/acciones/errores";
import { comoResultado } from "@/lib/acciones/servidor";
import { requireRol } from "@/lib/auth/dal";

export interface LatidoCajaInput {
  dispositivoId: string;
  pendientes: number;
  conError: number;
  enEspera: number;
  masViejoEn: string | null;
  descripcion: string | null;
}

async function registrarLatidoCajaBase(datos: LatidoCajaInput): Promise<void> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("registrar_latido_caja", {
    _dispositivo_id: datos.dispositivoId,
    _pendientes: Math.max(0, Math.trunc(datos.pendientes)),
    _con_error: Math.max(0, Math.trunc(datos.conError)),
    _en_espera: Math.max(0, Math.trunc(datos.enEspera)),
    _mas_viejo_en: datos.masViejoEn,
    _descripcion: datos.descripcion,
    _version_app: process.env.NEXT_PUBLIC_VERSION_APP ?? null,
  });
  if (error) throw errorDeBase(error);
}

export async function registrarLatidoCaja(...args: Parameters<typeof registrarLatidoCajaBase>) {
  return comoResultado(() => registrarLatidoCajaBase(...args));
}

export interface LatidoCaja {
  dispositivo_id: string;
  descripcion: string | null;
  pendientes: number;
  con_error: number;
  en_espera: number;
  mas_viejo_en: string | null;
  version_app: string | null;
  ultimo_latido: string;
  usuario: { nombre: string } | null;
}

// Lectura para el panel (solo dueño; la base también lo exige). A lo más 20
// renglones por tienda (tope de la RPC), así que no necesita paginar. Regresa
// también la hora de la consulta, para pintar "hace X min" sin leer el reloj
// dentro del componente.
export async function listarLatidosCaja(): Promise<{ latidos: LatidoCaja[]; consultadoEn: number }> {
  await requireRol("dueno_admin");
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("latido_caja")
    .select("dispositivo_id, descripcion, pendientes, con_error, en_espera, mas_viejo_en, version_app, ultimo_latido, usuario:usuario_id ( nombre )")
    .order("ultimo_latido", { ascending: false });
  if (error) throw errorDeBase(error);
  const latidos = (data ?? []).map((r) => {
    const u = (r as { usuario: { nombre: string } | { nombre: string }[] | null }).usuario;
    return { ...(r as Omit<LatidoCaja, "usuario">), usuario: Array.isArray(u) ? (u[0] ?? null) : u };
  });
  return { latidos, consultadoEn: Date.now() };
}
