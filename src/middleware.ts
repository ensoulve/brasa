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
  // Corre en todas las rutas salvo estáticos, imágenes, el shell de la PWA
  // (sw.js/manifest.json deben poder cargar sin depender de una sesión en
  // vivo — es justo lo que necesita el modo offline, Sprint 4 · E3), y las
  // descargas públicas del agente (`/descargas/*.exe`): son binarios estáticos
  // que cualquiera debe poder bajar sin sesión — pasarlos por el guardia de
  // auth los redirigía a /login (rompía la descarga) y colaba un auth.getUser()
  // extra por descarga.
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|sw\\.js|manifest\\.json|descargas|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};
