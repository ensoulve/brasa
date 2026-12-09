"use server";
// Datos del negocio que edita el dueño en /configuracion (plan de lanzamiento,
// Fase 1). Por ahora solo el nombre de la tienda: es lo que sale en el
// encabezado de cada ticket. La base exige lo mismo (migración
// 20261209000008): solo el dueño de esa tienda, solo la columna `nombre`,
// entre 1 y 60 caracteres.

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireRol } from "@/lib/auth/dal";
import { ErrorDeNegocio, errorDeBase } from "@/lib/acciones/errores";
import { comoResultado } from "@/lib/acciones/servidor";
import { NOMBRE_NEGOCIO_MAX } from "./limites";

async function cambiarNombreNegocioBase(nombre: string): Promise<string> {
  const sesion = await requireRol("dueno_admin");
  // Un solo espacio entre palabras: lo que se ve en el ticket.
  const limpio = nombre.replace(/\s+/g, " ").trim();
  if (limpio === "") throw new ErrorDeNegocio("Escribe el nombre de la tienda.");
  if (limpio.length > NOMBRE_NEGOCIO_MAX) {
    throw new ErrorDeNegocio(`El nombre de la tienda no puede pasar de ${NOMBRE_NEGOCIO_MAX} caracteres.`);
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("tenant")
    .update({ nombre: limpio })
    .eq("id", sesion.tenant.id)
    .select("id");
  if (error) throw errorDeBase(error);
  if (!data || data.length !== 1) throw new ErrorDeNegocio("No se pudo cambiar el nombre de la tienda.");

  // El nombre sale en el encabezado de todas las pantallas y en el ticket.
  revalidatePath("/", "layout");
  return limpio;
}

// ---- Acciones que llama la pantalla: regresan Resultado (ver src/lib/acciones/resultado.ts) ----

export async function cambiarNombreNegocio(...args: Parameters<typeof cambiarNombreNegocioBase>) {
  return comoResultado(() => cambiarNombreNegocioBase(...args));
}
