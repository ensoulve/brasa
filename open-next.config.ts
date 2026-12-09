import { defineCloudflareConfig } from "@opennextjs/cloudflare";

// Configuración mínima para el piloto: la app corre en Cloudflare Workers vía
// OpenNext. La caché incremental en R2 se agrega en el Sprint 7 (junto con el
// respaldo offsite a R2). Ver docs/03-tecnico/Arquitectura_Tecnica.md.
//
// buildCommand: "next build --webpack" — universal, no solo para el deploy
// manual de Windows (decisión de Abraham, 29-jul-2026). Turbopack (default
// de `next build` en Next 16) produce un bundle de servidor que rompe el
// despacho interno de rutas de Next.js/OpenNext bajo el bundling de
// Wrangler: "TypeError: components.ComponentMod.handler is not a function"
// — causó una caída real de producción (incidente 29-jul), confirmado con
// una matriz de 4 combinaciones build×keep_names vía `versions upload`
// contra el edge real (nunca `deploy`, ver docs/06-entrega/
// Sprint_20_Offline_Local_First.md). Antes se pensaba que esto solo
// afectaba `wrangler dev` en Windows nativo (ver AGENTS.md, el
// `ChunkLoadError` hermano de este bug) y por eso `open-next.config.ts`
// (el que usa `npm run deploy` Y la CI en `.github/workflows/deploy.yml`,
// Linux) se dejaba con Turbopack — pero el incidente demostró que también
// rompe un deploy real, y la propia documentación de OpenNext trata
// Turbopack como soporte más nuevo/menos probado para este adaptador,
// recomendando webpack en general (no solo como parche de Windows). Único
// costo: el build de despliegue tarda más — no afecta `next dev` ni el
// día a día de desarrollo, `open-next.config.ts` solo lo lee OpenNext al
// construir para Cloudflare.
const config = defineCloudflareConfig({});
config.buildCommand = "next build --webpack";

export default config;
