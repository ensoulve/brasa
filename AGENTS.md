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
