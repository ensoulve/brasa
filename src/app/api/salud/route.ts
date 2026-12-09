// Salud del sistema (observabilidad, 9-dic-2026) para un monitor externo de
// disponibilidad (UptimeRobot, Better Stack…): GET /api/salud responde 200 si
// la app corre y la base contesta, 503 si no. Pública (el monitor no tiene
// sesión) y sin detalles internos: solo "ok"/"falla" y cuánto tardó.
//
// La consulta es con la llave pública y sin sesión: RLS no deja ver ninguna
// fila (y sin permisos de lectura PostgREST contesta 401/403), pero cualquier
// respuesta de PostgREST por debajo de 500 prueba que la base está viva. Un
// 5xx o un error de red es la falla que el monitor debe avisar.
import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export const dynamic = "force-dynamic";

const LIMITE_MS = 5_000;

export async function GET() {
  const inicio = Date.now();
  let base: "ok" | "falla" = "falla";
  try {
    const supabase = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
      { auth: { persistSession: false, autoRefreshToken: false } },
    );
    const { status } = await supabase
      .from("tenant")
      .select("id", { head: true })
      .limit(1)
      .abortSignal(AbortSignal.timeout(LIMITE_MS));
    base = status > 0 && status < 500 ? "ok" : "falla";
  } catch {
    base = "falla";
  }
  const ms = Date.now() - inicio;
  if (base === "falla") console.error(JSON.stringify({ evento: "salud_falla", ms }));
  return NextResponse.json(
    { ok: base === "ok", base, ms },
    { status: base === "ok" ? 200 : 503, headers: { "Cache-Control": "no-store" } },
  );
}
