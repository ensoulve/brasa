// ¿Los respaldos de la base siguen al día? (18-dic-2026). Desde que el respaldo
// dejó GitHub Actions corre en la PC de Abraham (scripts/respaldo/respaldar.mjs,
// cada 4 h mientras su sesión de Windows está iniciada) y ya no hay un correo
// de GitHub cuando falla. Este endpoint es la alarma externa: un monitor
// (UptimeRobot) lo consulta y avisa si responde 503.
//
// Después de cada respaldo exitoso, respaldar.mjs sube un estado mínimo
// ({ "subido": "<ISO>" }, sin nombres de archivo ni datos) al bucket PÚBLICO de
// descargas. Se lee por su URL pública a propósito: así la app no necesita un
// binding con escritura al bucket de los respaldos (si el Worker se viera
// comprometido, no podría borrarlos).
//
// Límite: 26 h. La PC se apaga de noche, así que un umbral de horas daría una
// falsa alarma diaria; un día completo sin respaldo sí es para avisar.
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

const ESTADO_URL = "https://pub-fcc29fdd6a2343ee93bbe28cc9f600c5.r2.dev/estado/respaldo.json";
const LIMITE_HORAS = 26;

export async function GET() {
  let subido: Date | null = null;
  try {
    const r = await fetch(ESTADO_URL, { cache: "no-store", signal: AbortSignal.timeout(5_000) });
    if (r.ok) {
      const json = (await r.json()) as { subido?: unknown };
      const fecha = typeof json.subido === "string" ? new Date(json.subido) : null;
      if (fecha && !Number.isNaN(fecha.getTime())) subido = fecha;
    }
  } catch {
    subido = null;
  }
  const horas = subido ? Math.round(((Date.now() - subido.getTime()) / 3_600_000) * 10) / 10 : null;
  const ok = horas !== null && horas <= LIMITE_HORAS;
  if (!ok) console.error(JSON.stringify({ evento: "respaldo_atrasado", horas }));
  return NextResponse.json(
    { ok, ultimo: subido?.toISOString() ?? null, horas, limite_horas: LIMITE_HORAS },
    { status: ok ? 200 : 503, headers: { "Cache-Control": "no-store" } },
  );
}
