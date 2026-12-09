"use server";
// Resoluciones a mano de la cola offline (auditoría 9-dic-2026, M4): cuando
// una venta, abono o evento de turno guardado sin internet no puede subir
// (error permanente, o la hizo alguien que ya no va a entrar en esa caja), el
// dueño la descarta con motivo o la sube a su nombre. Cada decisión queda en
// resolucion_offline (20261209000005_cola_offline.sql) y el panel la muestra.

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireRol } from "@/lib/auth/dal";
import { ErrorDeNegocio, errorDeBase } from "@/lib/acciones/errores";
import { comoResultado } from "@/lib/acciones/servidor";

export type TipoOperacionOffline = "venta" | "abono" | "turno";
export type AccionResolucion = "descartada" | "subida_por_otro";

export interface ResolucionInput {
  idempotencia: string;
  tipo: TipoOperacionOffline;
  accion: AccionResolucion;
  motivo: string;
  usuarioOriginal?: string | null;
  ultimoError?: string | null;
  // Lo que decía la operación, para que el dueño la reconozca después
  // (folio local, total, cliente…). Sin datos sensibles: es la misma venta.
  detalle?: Record<string, unknown>;
  creadoEn?: string | null;
}

export interface ResolucionOffline {
  id: string;
  tipo: TipoOperacionOffline;
  accion: AccionResolucion;
  motivo: string;
  ultimo_error: string | null;
  detalle: Record<string, unknown>;
  operacion_creada_en: string | null;
  created_at: string;
  usuario_original: { nombre: string } | null;
  resuelto_por: { nombre: string } | null;
}

async function registrarResolucionOfflineBase(input: ResolucionInput): Promise<void> {
  await requireRol("dueno_admin");
  const motivo = input.motivo.trim();
  if (motivo.length < 3) throw new ErrorDeNegocio("Escribe el motivo (al menos 3 letras).");

  const supabase = await createClient();
  const { error } = await supabase.rpc("registrar_resolucion_offline", {
    _idempotencia: input.idempotencia,
    _tipo: input.tipo,
    _accion: input.accion,
    _motivo: motivo,
    _usuario_original: input.usuarioOriginal ?? null,
    _ultimo_error: input.ultimoError ?? null,
    _detalle: input.detalle ?? {},
    _operacion_creada_en: input.creadoEn ?? null,
  });
  if (error) throw errorDeBase(error);
  revalidatePath("/panel");
}

// Últimos 30 días, para el panel del dueño. Pocas filas por construcción
// (solo lo que se resolvió a mano), con tope explícito por si acaso.
export async function listarResolucionesOffline(): Promise<ResolucionOffline[]> {
  await requireRol("dueno_admin");
  const supabase = await createClient();
  const desde = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
  const { data, error } = await supabase
    .from("resolucion_offline")
    .select(
      "id, tipo, accion, motivo, ultimo_error, detalle, operacion_creada_en, created_at, usuario_original:usuario_original(nombre), resuelto_por:resuelto_por(nombre)",
    )
    .gte("created_at", desde)
    .order("created_at", { ascending: false })
    .limit(200);
  if (error) throw errorDeBase(error);
  return (data ?? []) as unknown as ResolucionOffline[];
}

// ---- Acciones que llama la pantalla: regresan Resultado (ver src/lib/acciones/resultado.ts) ----

export async function registrarResolucionOffline(...args: Parameters<typeof registrarResolucionOfflineBase>) {
  return comoResultado(() => registrarResolucionOfflineBase(...args));
}
