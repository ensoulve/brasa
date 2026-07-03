import { defineCloudflareConfig } from "@opennextjs/cloudflare";

// Config exclusiva de `npm run preview` (wrangler dev local en Windows).
// Turbopack (default de `next build` en Next 16) produce chunks de servidor
// que truenan en runtime con ChunkLoadError bajo `wrangler dev` en Windows
// nativo — ver AGENTS.md. `deploy` (el que usa la CI, en Linux) sigue
// usando open-next.config.ts sin tocar, con Turbopack normal.
//
// `buildCommand` es un campo válido de `AwsOpenNextConfig` (lo lee
// buildNextjsApp() al armar el build), pero `defineCloudflareConfig()` no lo
// acepta en su parámetro (su tipo `CloudflareOverrides` no lo incluye, y la
// función tampoco hace spread del input en el objeto que regresa) — hay que
// asignarlo directo sobre el objeto ya construido.
const config = defineCloudflareConfig({});
config.buildCommand = "next build --webpack";

export default config;
