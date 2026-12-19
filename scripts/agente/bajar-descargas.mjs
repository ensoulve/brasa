// Baja a public/descargas los binarios del agente que promete el manifiesto
// (public/descargas/agente-manifest.json) y el instalador, desde el bucket
// público de R2 `ensoulve-brasa-descargas` (scripts/agente/descargas.json).
// Después hay que correr verificar-descargas.mjs, que compara sha256: el bucket
// no se cree a ciegas, la verdad es el manifiesto (y descargas.json para el
// instalador), que viven en git.
//
// Sustituye a `gh release download` de deploy.yml desde el 18-dic-2026: el
// build corre en Cloudflare Workers Builds y no tiene llave de GitHub.
// Publicar una versión nueva = subir los .exe al bucket (ver
// docs/03-tecnico/Release_del_Agente.md) ANTES de mergear el manifiesto.
//
// Uso: node scripts/agente/bajar-descargas.mjs
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { basename, join } from "node:path";

const DIR = "public/descargas";
const { base, instalador } = JSON.parse(readFileSync("scripts/agente/descargas.json", "utf8"));
const manifiesto = JSON.parse(readFileSync(join(DIR, "agente-manifest.json"), "utf8"));

// [nombre en public/descargas, nombre en el bucket]. El instalador se publica
// siempre con el mismo nombre, pero en el bucket cada versión lleva el suyo
// (`instalador.origen`, p. ej. ensoulve-agente-impresion-setup-v4.exe) para que
// subir uno nuevo no rompa los builds de ramas que todavía esperan el anterior.
const archivos = [
  ...Object.values(manifiesto.binarios ?? {}).map((b) => {
    const n = basename(new URL(b.url).pathname);
    return [n, n];
  }),
  [instalador.archivo, instalador.origen ?? instalador.archivo],
];

for (const [nombre, origen] of archivos) {
  const destino = join(DIR, nombre);
  if (existsSync(destino)) {
    console.log(`ya está  ${nombre}`);
    continue;
  }
  const r = await fetch(`${base}/${encodeURIComponent(origen)}`);
  if (!r.ok) {
    console.error(`ERROR no pude bajar ${origen} de ${base}: HTTP ${r.status}`);
    process.exit(1);
  }
  writeFileSync(destino, Buffer.from(await r.arrayBuffer()));
  console.log(`bajado   ${nombre}`);
}
