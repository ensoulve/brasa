<!-- BEGIN:nextjs-agent-rules -->
# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` before writing any code. Heed deprecation notices.
<!-- END:nextjs-agent-rules -->

## Decisiones de implementación del proyecto (no revertir)

- **Middleware = `middleware.ts` (runtime Edge), NO `proxy.ts`.** Next 16 introduce `proxy.ts` (Node), pero **OpenNext/Cloudflare solo soporta middleware en Edge**. Las rutas de la app sí corren en Node (`nodejs_compat`). Cambiar a `proxy.ts` **rompe el deploy en Cloudflare**. Decidido 28-jun-2026 al montar el Sprint 1. `@opennextjs/cloudflare` soporta Next 16.2.9.
