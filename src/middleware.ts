import { type NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/middleware";

// Next 16 renombró el middleware a "proxy", PERO el proxy corre en runtime
// Node.js, que OpenNext/Cloudflare todavía no soporta. Por eso usamos la
// convención clásica `middleware.ts`, que compila a **Edge runtime** —
// compatible con Cloudflare Workers y con @supabase/ssr.
// Refresca la sesión de Supabase y aplica el guardia de rutas.
export async function middleware(request: NextRequest) {
  return await updateSession(request);
}

export const config = {
  // Corre en todas las rutas salvo estáticos e imágenes.
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};
