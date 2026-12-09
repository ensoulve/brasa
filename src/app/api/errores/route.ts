// Errores del navegador (observabilidad, 9-dic-2026). La caja manda aquí lo
// que truena en su JavaScript (ver src/components/reporte-errores.tsx) y se
// escribe al log del Worker (Workers Logs, wrangler.jsonc → observability),
// donde se busca por `evento: "error_cliente"`. No se guarda en la base.
//
// Detrás del middleware (no es ruta pública): solo una sesión válida llega
// aquí, así que nadie de fuera puede llenar el log. Todo se recorta.
import { NextResponse } from "next/server";

const MAX_CUERPO = 8_000;

function texto(v: unknown, max: number): string | null {
  return typeof v === "string" && v.length > 0 ? v.slice(0, max) : null;
}

export async function POST(request: Request) {
  let crudo = "";
  try {
    crudo = (await request.text()).slice(0, MAX_CUERPO);
    const datos = JSON.parse(crudo) as Record<string, unknown>;
    console.error(
      JSON.stringify({
        evento: "error_cliente",
        tipo: texto(datos.tipo, 40),
        mensaje: texto(datos.mensaje, 500),
        pila: texto(datos.pila, 3_000),
        ruta: texto(datos.ruta, 200),
        navegador: texto(request.headers.get("user-agent"), 200),
      }),
    );
  } catch {
    // Un cuerpo que no es JSON no se registra.
  }
  return new NextResponse(null, { status: 204 });
}
