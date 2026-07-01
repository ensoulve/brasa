import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

// Rutas públicas (no requieren sesión).
const PUBLIC_PATHS = ["/login", "/auth"];

function isPublic(path: string) {
  return PUBLIC_PATHS.some((p) => path === p || path.startsWith(p + "/"));
}

// Refresca la sesión de Supabase en cada request y aplica el guardia de rutas.
// Se invoca desde src/middleware.ts (Edge runtime, compatible con Cloudflare).
export async function updateSession(request: NextRequest) {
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

  // Con sesión en /login -> a la pantalla principal (cobro de mostrador).
  if (user && path === "/login") {
    const url = request.nextUrl.clone();
    url.pathname = "/cobro";
    return NextResponse.redirect(url);
  }

  // Propaga el usuario ya validado (auth.getUser() arriba ya pegó a Supabase)
  // a Server Components y Server Actions vía headers, para que el DAL
  // (src/lib/auth/dal.ts) no repita esa misma llamada de red en cada
  // navegación — el middleware corre siempre antes (matcher cubre todas las
  // rutas no estáticas) y es la única fuente de verdad de la sesión.
  // Reconstruimos la respuesta para que capture el header recién puesto en
  // `request` (NextResponse.next() solo "fotografía" el request en el
  // momento en que se llama), preservando las cookies que ya se hayan fijado.
  if (user) {
    request.headers.set("x-user-id", user.id);
    if (user.email) request.headers.set("x-user-email", user.email);
    const withHeaders = NextResponse.next({ request });
    response.cookies.getAll().forEach((cookie) => withHeaders.cookies.set(cookie));
    response = withHeaders;
  }

  return response;
}
