"use server";
// Códigos de alta de empleados (9-dic-2026). El dueño genera un código de un
// solo uso en Configuración y se lo da a su cajera; ella crea su cuenta en
// /registro y entra a esta tienda como cajero. La regla vive en la base
// (crear_codigo_empleado / cancelar_codigo_empleado: solo dueño, solo su
// tienda, 7 días de vigencia, máximo 10 pendientes).

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireRol } from "@/lib/auth/dal";
import { errorDeBase } from "@/lib/acciones/errores";
import { comoResultado } from "@/lib/acciones/servidor";

export interface CodigoNuevo {
  codigo: string;
  expira_en: string;
}

async function crearCodigoEmpleadoBase(nota: string): Promise<CodigoNuevo> {
  await requireRol("dueno_admin");
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("crear_codigo_empleado", { _nota: nota.trim() });
  if (error) throw errorDeBase(error);
  revalidatePath("/configuracion");
  return data as CodigoNuevo;
}

async function cancelarCodigoEmpleadoBase(id: string): Promise<void> {
  await requireRol("dueno_admin");
  const supabase = await createClient();
  const { error } = await supabase.rpc("cancelar_codigo_empleado", { _id: id });
  if (error) throw errorDeBase(error);
  revalidatePath("/configuracion");
}

// ---- Acciones que llama la pantalla: regresan Resultado (ver src/lib/acciones/resultado.ts) ----

export async function crearCodigoEmpleado(...args: Parameters<typeof crearCodigoEmpleadoBase>) {
  return comoResultado(() => crearCodigoEmpleadoBase(...args));
}

export async function cancelarCodigoEmpleado(...args: Parameters<typeof cancelarCodigoEmpleadoBase>) {
  return comoResultado(() => cancelarCodigoEmpleadoBase(...args));
}
