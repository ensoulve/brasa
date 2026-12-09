"use server";
// Dar de baja / reactivar a un empleado (auditoría 9-dic-2026, M3). La regla
// vive en la base: cambiar_activo_usuario() exige dueño-admin, no deja que el
// dueño se dé de baja a sí mismo y solo toca usuarios de su tienda. Un
// usuario dado de baja pierde el acceso en su SIGUIENTE petición (la base lo
// bloquea en cada consulta y cada RPC), y su PIN local queda revocado.

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireRol } from "@/lib/auth/dal";

export async function cambiarActivoUsuario(usuarioId: string, activo: boolean): Promise<void> {
  await requireRol("dueno_admin");
  const supabase = await createClient();
  const { error } = await supabase.rpc("cambiar_activo_usuario", {
    _usuario_id: usuarioId,
    _activo: activo,
  });
  if (error) throw new Error(error.message);
  revalidatePath("/configuracion");
}
