import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

// Salida forzada: a aquí manda requireSesion() (src/lib/auth/dal.ts) cuando
// hay cookie de Supabase pero no una sesión utilizable — el dueño dio de baja
// al usuario, su perfil no existe en la tienda o el JWT ya no sirve. Cierra la
// sesión y lleva a /login con el motivo para que la pantalla lo explique.
//
// Por qué no redirigir directo a /login: el middleware regresa a /cobro a
// quien trae una cookie de Supabase válida, y /cobro vuelve a exigir sesión —
// un ciclo infinito. /auth es ruta pública (src/lib/supabase/middleware.ts),
// así que este handler corre aunque la cookie siga viva.
const MOTIVOS = new Set(["baja", "sin-perfil", "sin-sesion"]);

export async function GET(request: NextRequest) {
  const motivo = request.nextUrl.searchParams.get("motivo");

  const supabase = await createClient();
  // signOut() solo borra la sesión local si Supabase Auth responde (o dice
  // 401/403/404). Con la red caída devuelve error y deja la cookie — y el
  // ciclo regresaría. Por eso, además, se vencen a mano las cookies de
  // sesión (sb-*): salir debe funcionar siempre.
  await supabase.auth.signOut({ scope: "local" });

  const url = request.nextUrl.clone();
  url.pathname = "/login";
  url.search = MOTIVOS.has(motivo ?? "") ? `?motivo=${motivo}` : "";
  const respuesta = NextResponse.redirect(url);
  for (const cookie of request.cookies.getAll()) {
    if (cookie.name.startsWith("sb-")) respuesta.cookies.delete(cookie.name);
  }
  return respuesta;
}
