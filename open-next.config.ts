import { defineCloudflareConfig } from "@opennextjs/cloudflare";

// Configuración mínima para el piloto: la app corre en Cloudflare Workers vía
// OpenNext. La caché incremental en R2 se agrega en el Sprint 7 (junto con el
// respaldo offsite a R2). Ver docs/03-tecnico/Arquitectura_Tecnica.md.
export default defineCloudflareConfig({});
