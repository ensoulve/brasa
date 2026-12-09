"use server";
// Acción del servidor para ajuste manual de inventario (Sprint 5 · E5).
// Wrapper delgado sobre ajustar_inventario() (SECURITY DEFINER, valida
// dueño-admin y calcula el signo del lado servidor — ver
// supabase/migrations/20260702000001_turnos_inventario.sql).

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireSesion } from "@/lib/auth/dal";
import type { Producto } from "@/lib/types";
import { errorDeBase } from "@/lib/acciones/errores";
import { comoResultado } from "@/lib/acciones/servidor";

export type TipoAjusteInventario = "entrada" | "merma" | "ajuste";

async function ajustarInventarioBase(
  productoId: string,
  tipo: TipoAjusteInventario,
  cantidad: number,
  motivo?: string,
): Promise<Producto> {
  await requireSesion();
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("ajustar_inventario", {
    _producto_id: productoId,
    _tipo: tipo,
    _cantidad: cantidad,
    _motivo: motivo?.trim() || null,
  });

  if (error) throw errorDeBase(error);
  revalidatePath("/catalogo");
  return data as Producto;
}

// ---- Acciones que llama la pantalla: regresan Resultado (ver src/lib/acciones/resultado.ts) ----

export async function ajustarInventario(...args: Parameters<typeof ajustarInventarioBase>) {
  return comoResultado(() => ajustarInventarioBase(...args));
}
