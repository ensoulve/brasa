import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

// Rutas públicas (no requieren sesión). /api/salud: el monitor externo de
// disponibilidad no tiene sesión (ver src/app/api/salud/route.ts). /registro:
// alta con código (9-dic-2026), quien llega ahí todavía no tiene cuenta.
const PUBLIC_PATHS = ["/login", "/registro", "/auth", "/api/salud"];

function isPublic(path: string) {
  return PUBLIC_PATHS.some((p) => path === p || path.startsWith(p + "/"));
}

// Refresca la sesión de Supabase en cada request y aplica el guardia de rutas.
// Se invoca desde src/middleware.ts (Edge runtime, compatible con Cloudflare).
export async function updateSession(request: NextRequest) {
  // Estos headers ya no los lee nadie: el DAL saca la identidad del JWT
  // (mi_sesion(), auditoría 9-dic-2026 A7). Se siguen borrando por si algún
  // código futuro los volviera a leer — que nunca reciba uno del cliente.
  request.headers.delete("x-user-id");
  request.headers.delete("x-user-email");

  let response = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options),
          );
        },
      },
    },
  );

  // IMPORTANTE: no metas lógica entre createServerClient y getUser().
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const path = request.nextUrl.pathname;

  // Sin sesión en ruta protegida -> login.
  if (!user && !isPublic(path)) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    return NextResponse.redirect(url);
  }

  // Con sesión en /login o /registro -> a la pantalla principal (cobro).
  if (user && (path === "/login" || path === "/registro")) {
    const url = request.nextUrl.clone();
    url.pathname = "/cobro";
    return NextResponse.redirect(url);
  }

  return response;
}
