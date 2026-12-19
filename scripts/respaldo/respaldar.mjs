#!/usr/bin/env node
// ============================================================================
// ENSOULVE Brasa — Respaldo de la base (pg_dump) a Cloudflare R2
//
// Sustituye a .github/workflows/respaldo.yml desde el 18-dic-2026 (GitHub
// Actions dejó de correr por cobro y la decisión fue no pagar nada por ahora).
// Corre en la PC de Abraham con el Programador de tareas de Windows cada 4 h
// (ver instalar-tarea.ps1), pero no tiene nada de Windows: sirve igual en
// Linux/macOS.
//
// Hace exactamente lo mismo que hacía el workflow:
//   1. pg_dump --no-owner (CON permisos: sin --no-acl, ver AGENTS.md) → .sql.gz
//   2. Guardia: el dump debe traer el GRANT de public.venta (si alguien
//      regresa --no-acl, falla en vez de guardar un respaldo sin candado).
//   3. Huella del candado (scripts/respaldo/permisos.sql) → .permisos.txt,
//      la que scripts/restore-drill.sh compara al restaurar.
//   4. Sube los dos archivos a R2: respaldos/brasa_prod_<fecha>.{sql.gz,permisos.txt}
//      (mismos nombres y carpeta que antes, así el drill no cambia).
//
// Requiere:
//   SUPABASE_DB_URL  (de .env.local; usa el Session pooler, puerto 5432)
//   R2_BUCKET_NAME   (bucket de R2 donde ya caían los respaldos)
//   pg_dump y psql de PostgreSQL 17 (PG_BIN = carpeta de los binarios si no
//   están en el PATH)
//   wrangler con sesión iniciada (`npx wrangler login`) para subir a R2.
//
// Uso:  node --env-file=.env.local scripts/respaldo/respaldar.mjs
//
// Deja la bitácora en <carpeta del repo>/.respaldos/respaldo.log y el último
// éxito en .respaldos/ultimo.json (la carpeta está en .gitignore). Los .sql.gz
// locales se borran después de subirlos: el respaldo vive en R2, no en la PC.
// ============================================================================
import { spawn } from "node:child_process";
import { createReadStream, createWriteStream, existsSync } from "node:fs";
import { appendFile, mkdir, rm, writeFile, readFile } from "node:fs/promises";
import { join, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createGzip, createGunzip } from "node:zlib";
import { createInterface } from "node:readline";
import { pipeline } from "node:stream/promises";
import { avisar } from "./avisar.mjs";

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const CARPETA = join(RAIZ, ".respaldos");
const BITACORA = join(CARPETA, "respaldo.log");
const ES_WINDOWS = process.platform === "win32";

async function log(mensaje) {
  const linea = `${new Date().toISOString()} ${mensaje}`;
  console.log(linea);
  await appendFile(BITACORA, linea + "\n").catch(() => {});
}

function binario(nombre) {
  const exe = ES_WINDOWS ? `${nombre}.exe` : nombre;
  return process.env.PG_BIN ? join(process.env.PG_BIN, exe) : exe;
}

// Corre un comando; si `salida` es un stream, manda ahí stdout. Nunca imprime
// la URL de la base: va solo como argumento, no en los mensajes de error.
function correr(cmd, args, { salida, shell = false } = {}) {
  return new Promise((ok, mal) => {
    const hijo = spawn(cmd, args, {
      stdio: ["ignore", salida ? "pipe" : "inherit", "pipe"],
      shell,
      windowsHide: true,
    });
    let errores = "";
    hijo.stderr.on("data", (d) => (errores += d.toString()));
    const terminado = new Promise((fin) => hijo.on("close", fin));
    const copia = salida ? pipeline(hijo.stdout, salida) : Promise.resolve();
    hijo.on("error", mal);
    Promise.all([terminado, copia])
      .then(([codigo]) => {
        if (codigo === 0) ok(errores);
        else mal(new Error(`${cmd.split(/[\\/]/).pop()} salió con código ${codigo}: ${errores.trim().slice(-800)}`));
      })
      .catch(mal);
  });
}

async function versionMayor(nombre) {
  let texto = "";
  await new Promise((ok, mal) => {
    const h = spawn(binario(nombre), ["--version"], { windowsHide: true });
    h.stdout.on("data", (d) => (texto += d));
    h.on("error", () => mal(new Error(`No encontré ${nombre}. Instala el cliente de PostgreSQL 17 o pon su carpeta bin en PG_BIN.`)));
    h.on("close", ok);
  });
  const m = texto.match(/(\d+)\.\d+/);
  return m ? Number(m[1]) : 0;
}

async function contarGrantsVenta(archivoGz) {
  const lineas = createInterface({ input: createReadStream(archivoGz).pipe(createGunzip()) });
  const patron = /^GRANT .* ON TABLE public\.venta TO authenticated;/;
  let n = 0;
  for await (const l of lineas) if (patron.test(l)) n++;
  return n;
}

// Sube un archivo a R2 con wrangler (sesión OAuth de `npx wrangler login`).
async function subirAR2(destino, archivo, extra = []) {
  const wrangler = join(RAIZ, "node_modules", ".bin", ES_WINDOWS ? "wrangler.cmd" : "wrangler");
  if (!existsSync(wrangler)) throw new Error("No está wrangler en node_modules (corre npm ci en el repo).");
  // .cmd en Windows necesita shell; las rutas van entre comillas por si traen espacios.
  const comillas = (s) => (ES_WINDOWS ? `"${s}"` : s);
  await correr(comillas(wrangler), ["r2", "object", "put", comillas(destino), "--file", comillas(archivo), "--remote", ...extra], {
    shell: ES_WINDOWS,
  });
}

async function main() {
  await mkdir(CARPETA, { recursive: true });
  const url = process.env.SUPABASE_DB_URL;
  const bucket = process.env.R2_BUCKET_NAME;
  if (!url) throw new Error("Falta SUPABASE_DB_URL (¿corriste con --env-file=.env.local?).");
  if (!bucket) throw new Error("Falta R2_BUCKET_NAME (va en .env.local).");

  for (const b of ["pg_dump", "psql"]) {
    const v = await versionMayor(b);
    if (v < 17) throw new Error(`${b} es versión ${v}; se necesita 17 (la base es Postgres 17 y un pg_dump viejo se niega).`);
  }

  const ts = new Date().toISOString().replace(/[-:]/g, "").replace("T", "_").slice(0, 15);
  const dump = `brasa_prod_${ts}.sql.gz`;
  const permisos = `brasa_prod_${ts}.permisos.txt`;
  const rutaDump = join(CARPETA, dump);
  const rutaPermisos = join(CARPETA, permisos);

  try {
    await log(`Inicio: ${dump}`);
    // SIN --no-acl: los GRANT/REVOKE son el candado del dinero.
    const gzip = createGzip();
    const archivo = createWriteStream(rutaDump);
    const escritura = pipeline(gzip, archivo);
    await correr(binario("pg_dump"), [url, "--no-owner"], { salida: gzip });
    await escritura;

    const grants = await contarGrantsVenta(rutaDump);
    if (grants === 0) throw new Error("El dump no trae los permisos de public.venta (¿se agregó --no-acl?).");

    await correr(
      binario("psql"),
      [url, "-X", "-q", "-t", "-A", "-v", "ON_ERROR_STOP=1", "-f", join(RAIZ, "scripts", "respaldo", "permisos.sql")],
      { salida: createWriteStream(rutaPermisos) },
    );
    const huella = await readFile(rutaPermisos, "utf8");
    if (!/^tabla\|venta\|authenticated\|/m.test(huella)) throw new Error("La huella de permisos salió vacía o incompleta.");

    await subirAR2(`${bucket}/respaldos/${dump}`, rutaDump);
    await subirAR2(`${bucket}/respaldos/${permisos}`, rutaPermisos);

    const subido = new Date().toISOString();
    await writeFile(join(CARPETA, "ultimo.json"), JSON.stringify({ archivo: dump, subido }, null, 2));
    await log(`OK: subido respaldos/${dump} y su huella`);

    // Latido para la alarma externa (/api/salud/respaldos): solo la hora, en el
    // bucket público de descargas. Si esto falla el respaldo YA quedó; se
    // avisa pero no se marca como respaldo fallido.
    const rutaEstado = join(CARPETA, "estado.json");
    await writeFile(rutaEstado, JSON.stringify({ subido }));
    try {
      await subirAR2(`${process.env.R2_BUCKET_DESCARGAS || "ensoulve-brasa-descargas"}/estado/respaldo.json`, rutaEstado, [
        "--content-type",
        "application/json",
        "--cache-control",
        "no-store",
      ]);
    } catch (e) {
      await log(`AVISO: el respaldo quedó, pero no pude actualizar estado/respaldo.json: ${e.message}`);
    }
  } finally {
    await rm(rutaDump, { force: true });
    await rm(rutaPermisos, { force: true });
  }
}

main().catch(async (e) => {
  await mkdir(CARPETA, { recursive: true }).catch(() => {});
  await log(`ERROR: ${e.message}`);
  avisar("Brasa: falló el respaldo de la base", `${e.message} (bitácora: .respaldos\\respaldo.log)`);
  process.exit(1);
});
