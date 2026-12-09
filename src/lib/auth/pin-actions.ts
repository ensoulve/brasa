"use server";
// Acciones del servidor para el PIN local (Sprint 20 · Parte A1). El PIN en sí
// NUNCA llega aquí — estas funciones solo tocan la marca de revocación en
// perfil.pin_revocado_en (ver supabase/migrations/20260728000001_pin_local.sql).

import { createClient } from "@/lib/supabase/server";
import { requireRol, requireSesion } from "@/lib/auth/dal";
import { errorDeBase } from "@/lib/acciones/errores";
import { comoResultado } from "@/lib/acciones/servidor";

// Llamada justo después de guardar un PIN nuevo localmente (con sesión real,
// ver src/lib/offline/pin.ts::establecerPinLocal) — limpia una revocación
// vieja para que el PIN recién creado no quede muerto desde el primer sync.
async function confirmarPinLocalEstablecidoBase(): Promise<void> {
  await requireSesion();
  const supabase = await createClient();
  const { error } = await supabase.rpc("limpiar_revocacion_pin_propio");
  if (error) throw errorDeBase(error);
}

// Solo dueño-admin. Revoca el PIN de cualquier cajero de su tenant (o el
// propio) — surte efecto en el dispositivo del cajero en su próxima
// sincronización (offline no hay revocación posible, ver §5.1).
async function revocarPinLocalBase(usuarioId: string): Promise<void> {
  await requireRol("dueno_admin");
  const supabase = await createClient();
  const { error } = await supabase.rpc("revocar_pin_local", { _usuario_id: usuarioId });
  if (error) throw errorDeBase(error);
}

// Lectura para la sincronización del cliente (src/lib/offline/pin.ts::
// sincronizarRevocacionesPin): perfil_select ya deja ver a cualquiera del
// mismo tenant, así que esto no necesita ser dueño-admin — cualquier sesión
// real puede confirmar el estado de revocación de los PIN guardados en SU
// propio dispositivo.
export async function leerRevocacionesPin(usuarioIds: string[]): Promise<Record<string, string | null>> {
  await requireSesion();
  if (usuarioIds.length === 0) return {};

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("perfil")
    .select("id, pin_revocado_en")
    .in("id", usuarioIds);

  if (error) throw errorDeBase(error);

  const mapa: Record<string, string | null> = {};
  for (const fila of (data ?? []) as { id: string; pin_revocado_en: string | null }[]) {
    mapa[fila.id] = fila.pin_revocado_en;
  }
  return mapa;
}

// ---- Acciones que llama la pantalla: regresan Resultado (ver src/lib/acciones/resultado.ts) ----

export async function confirmarPinLocalEstablecido(...args: Parameters<typeof confirmarPinLocalEstablecidoBase>) {
  return comoResultado(() => confirmarPinLocalEstablecidoBase(...args));
}

export async function revocarPinLocal(...args: Parameters<typeof revocarPinLocalBase>) {
  return comoResultado(() => revocarPinLocalBase(...args));
}
