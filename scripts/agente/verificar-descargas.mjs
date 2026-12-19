// Comprueba que public/descargas trae exactamente los binarios que promete el
// manifiesto del agente (B8, auditoría 9-dic-2026). Los .exe ya no viven en git:
// scripts/agente/bajar-descargas.mjs los baja del bucket público de R2 justo
// antes del build (hasta el 18-dic-2026 venían del GitHub Release). Si falta
// uno o su sha256 no coincide con el manifiesto, el deploy se detiene: un agente en la tienda bajaría un archivo que no pasa su
// verificación, o la página de Configuración enlazaría un instalador roto.
//
// Uso: node scripts/agente/verificar-descargas.mjs
import { createHash } from "node:crypto";
import { readFileSync, existsSync } from "node:fs";
import { basename, join } from "node:path";

const DIR = "public/descargas";
const INSTALADOR = "ensoulve-agente-impresion-setup.exe";
const HOST = "brasa.ensoulve.com"; // HostDescargaDefecto del agente (llave.go)

const manifiesto = JSON.parse(readFileSync(join(DIR, "agente-manifest.json"), "utf8"));
const errores = [];

if (!Number.isInteger(manifiesto.version) || manifiesto.version < 1) {
  errores.push(`versión inválida en el manifiesto: ${manifiesto.version}`);
}
for (const [arch, b] of Object.entries(manifiesto.binarios ?? {})) {
  const url = new URL(b.url);
  if (url.protocol !== "https:" || url.host !== HOST) {
    errores.push(`${arch}: la URL debe ser https://${HOST}/… (el agente rechaza otro host): ${b.url}`);
  }
  const archivo = join(DIR, basename(url.pathname));
  if (!existsSync(archivo)) {
    errores.push(`${arch}: falta ${archivo}`);
    continue;
  }
  const suma = createHash("sha256").update(readFileSync(archivo)).digest("hex");
  if (suma !== b.sha256) errores.push(`${arch}: sha256 de ${archivo} = ${suma}, el manifiesto dice ${b.sha256}`);
  else console.log(`ok  ${arch}  ${basename(archivo)}  ${suma}`);
}
for (const arch of ["amd64", "386"]) {
  if (!manifiesto.binarios?.[arch]) errores.push(`el manifiesto no trae binario para ${arch}`);
}
// El sha256 del instalador vive en scripts/agente/descargas.json (el manifiesto
// solo describe los binarios que baja el agente).
const { instalador } = JSON.parse(readFileSync("scripts/agente/descargas.json", "utf8"));
if (instalador.archivo !== INSTALADOR) errores.push(`descargas.json nombra ${instalador.archivo}; Configuración enlaza ${INSTALADOR}`);
if (!existsSync(join(DIR, INSTALADOR))) errores.push(`falta ${join(DIR, INSTALADOR)} (lo enlaza Configuración)`);
else {
  const suma = createHash("sha256").update(readFileSync(join(DIR, INSTALADOR))).digest("hex");
  if (suma !== instalador.sha256) errores.push(`instalador: sha256 = ${suma}, descargas.json dice ${instalador.sha256}`);
  else console.log(`ok  instalador  ${INSTALADOR}  ${suma}`);
}

if (errores.length) {
  for (const e of errores) console.error(`ERROR ${e}`);
  process.exit(1);
}
