<!-- BEGIN:nextjs-agent-rules -->
# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` before writing any code. Heed deprecation notices.
<!-- END:nextjs-agent-rules -->

## Decisiones de implementación del proyecto (no revertir)

- **Middleware = `middleware.ts` (runtime Edge), NO `proxy.ts`.** Next 16 introduce `proxy.ts` (Node), pero **OpenNext/Cloudflare solo soporta middleware en Edge**. Las rutas de la app sí corren en Node (`nodejs_compat`). Cambiar a `proxy.ts` **rompe el deploy en Cloudflare**. Decidido 28-jun-2026 al montar el Sprint 1. `@opennextjs/cloudflare` soporta Next 16.2.9.

- **Tailwind v4 responsive prefixes (`sm:`, `md:`, `lg:`, `xl:`) NO se generan en este proyecto.** `className="hidden lg:flex"` deja el elemento **siempre oculto** — la regla nunca llega al bundle. Patrón obligatorio para cualquier comportamiento responsive:
  ```tsx
  // En el componente, añadir un <style> tag con media query y clase nominada:
  <style>{`
    @media (max-width: 639px) {
      .mi-clase { display: none !important; }
    }
  `}</style>
  // Y aplicar esa clase al elemento en lugar de className="hidden sm:block"
  ```
  Ver ejemplo en `src/components/app-shell.tsx`. **Nunca uses prefixes responsivos en className.** Descubierto 29-jun-2026 al implementar el header mobile.

- **Sesión por request: no repetir `auth.getUser()` ni dejar consultas relacionadas en serie.** `src/middleware.ts` ya valida la sesión contra Supabase Auth (`auth.getUser()`, viaje de red real) en **toda** ruta no estática, incluidas las Server Actions — su `matcher` las cubre. Por eso:
  - El middleware (`src/lib/supabase/middleware.ts`) propaga el usuario ya validado a Server Components/Actions vía los headers `x-user-id` / `x-user-email` (con `request.headers.set(...)` + reconstruir `NextResponse.next({ request })` para que el header viaje — `NextResponse.next()` solo "fotografía" el request en el momento en que se llama).
  - El DAL (`src/lib/auth/dal.ts`, función `getSesion()`) lee `headers().get("x-user-id")` en vez de volver a llamar `auth.getUser()`. **Nunca agregues un `auth.getUser()` nuevo en un Server Component o Server Action** — usa `requireSesion()`/`getSesion()`, que ya resuelven esto sin red extra.
  - `perfil` + `tenant` + `usuario_rol` (roles) van en **una sola consulta** con embeds anidados de PostgREST (`tenant:tenant_id(...)`, `usuario_rol(rol:rol_id(...))`), no en dos consultas en serie.
  - Cualquier página que llame `requireSesion()`/`requireRol()` y **también** pida sus propios datos (p. ej. `listarProductos()`) debe lanzarlos **en paralelo con `Promise.all`**, no uno tras otro — la consulta de datos no depende de la sesión (RLS ya filtra por tenant vía el JWT de la cookie).
  - Por qué importa: cada consulta a Supabase es un viaje de red real (no es local). Antes de este arreglo, cambiar de sección tardaba 0.7-2.6 s (medido en los logs de `next dev`: middleware + `auth.getUser()` duplicado + 2 consultas en serie + la consulta propia de la página, todo uno detrás de otro). Después: 200-650 ms en estado estable (la primera visita a una ruta en dev siempre compila con Turbopack, eso es aparte y no se puede evitar). El único costo que **debe** quedarse es el `auth.getUser()` del middleware — es la verificación de seguridad real, no se quita. Corregido 30-jun-2026 durante el Sprint 3.

- **No renderices listas largas completas en el servidor sin paginar — ni siquiera 200 filas.** `/catalogo` seguía lento después del arreglo de arriba (consulta ya optimizada, igual costo que `/cobro`) porque pintaba **las 200 filas de la tabla en cada navegación** (sin caché, por `noStore()`): eso es trabajo de CPU del render de React en el servidor, no de red, y no lo arregla paralelizar consultas. Patrón aplicado en `catalogo-client.tsx`: el array completo se sigue cargando al cliente (la búsqueda filtra sobre **todo**, no solo lo visible — eso sigue siendo válido hasta ~1000 productos, ver Sprint 2), pero la **tabla solo renderiza una tajada** (`PAGINA = 50`, con botón "Mostrar más"; reinicia al cambiar el filtro). Si agregas una pantalla con una lista/tabla que puede crecer (inventario, reportes, historial de ventas…), aplica el mismo patrón desde el principio — no esperes a que alguien note que "se siente lento". Corregido 30-jun-2026.

- **Tabla que guarda dinero o existencias (verdad financiera/inventario): escritura SOLO vía función `SECURITY DEFINER`, revocando el grant directo a `authenticated`.** RLS por tenant NO basta: aísla entre tiendas, pero deja que cualquier usuario de ESA tienda escriba la tabla directo por PostgREST (`supabase.from('venta').update({ total: 1 })`) saltándose toda validación de la app. Fue el hallazgo más grave del Sprint 3: las políticas de `venta`/`venta_linea`/`pago`/`folio_contador` daban INSERT/UPDATE a cualquier `authenticated`. Patrón correcto (ver `supabase/migrations/20260630000002_venta_solo_por_rpc.sql`): (1) una función `SECURITY DEFINER` con `set search_path = public` que valida y recalcula todo del lado servidor (nunca confía en montos/totales del cliente) y es la **única puerta de escritura**; (2) `revoke insert, update on <tabla> from authenticated` + quitar las policies de escritura, dejando solo `execute` de la función; (3) una prueba negativa en `rls_isolation.sql` que confirma que el `insert`/`update` directo truena con `insufficient_privilege`, y una positiva de que la función SÍ escribe. **Al agregar tablas de turnos/corte de caja/movimientos de inventario en sprints futuros, usa este patrón desde el diseño, no lo redescubras.** *(Decisión de alcance consciente: `producto` NO está bajo este candado — es catálogo, no libro financiero; su RLS aísla por tenant y `venta_linea` guarda el precio al momento de vender, así que un precio mal editado se corrige reescribiéndolo sin falsear historia. La restricción fina por rol de qué campo edita cada quien queda diferida para el piloto.)* Documentado 1-jul-2026 en la revisión previa al Sprint 4.
