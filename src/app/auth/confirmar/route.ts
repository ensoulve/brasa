import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

// Enlace del correo de confirmación de cuenta (registro con código,
// 9-dic-2026). Supabase Auth regresa aquí con ?code=…; se cambia por la
// sesión (PKCE: el verificador quedó en la cookie al registrarse) y se entra
// a la app. Si el enlace ya no sirve, a /login con el porqué. /auth es ruta
// pública (src/lib/supabase/middleware.ts).
export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get("code");
  const destino = request.nextUrl.clone();
  destino.search = "";

  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      destino.pathname = "/cobro";
      return NextResponse.redirect(destino);
    }
  }
  destino.pathname = "/login";
  destino.search = "?motivo=confirmacion";
  return NextResponse.redirect(destino);
}
