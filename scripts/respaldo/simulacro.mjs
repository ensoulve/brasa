#!/usr/bin/env node
// ============================================================================
// ENSOULVE Brasa — Simulacro de restauración sin Docker (sustituye a
// .github/workflows/simulacro-respaldo.yml desde el 18-dic-2026).
//
// Un respaldo que nunca se ha restaurado es una esperanza, no un respaldo.
// Corre cada semana en la PC de Abraham (tarea de instalar-tarea.ps1):
//   1. baja de R2 el respaldo más reciente que subió esta PC (y su huella de
//      permisos) con wrangler;
//   2. levanta un Postgres 17 desechable con los binarios de PG_BIN (initdb +
//      pg_ctl, en una carpeta temporal y un puerto libre; NUNCA el piloto);
//   3. le crea los roles de Supabase (roles-supabase.sql: pg_dump no guarda
//      roles y sin ellos los GRANT del candado truenan);
//   4. corre scripts/restore-drill.sh (el mismo de siempre): cierra los
//      privilegios por defecto, restaura, compara la huella del candado línea
//      por línea y exige las mismas filas en public, migraciones y usuarios;
//   5. apaga y borra la base.
//
// Comprobado el 18-dic-2026 con un dump de Supabase (imagen supabase/postgres
// 17) restaurado en un Postgres 17 simple: huella idéntica; y sin los roles,
// la huella sale distinta y el simulacro falla (control negativo).
//
// Requiere: PG_BIN con initdb, pg_ctl, psql (el zip de binarios de EDB los
// trae), R2_BUCKET_NAME, wrangler con sesión, y bash con gunzip/awk/diff (en
// Windows, el de Git for Windows; BASH_EXE si está en otro lado).
//
// Uso:  node --env-file=.env.local scripts/respaldo/simulacro.mjs [brasa_prod_<fecha>.sql.gz]
// Bitácora: .respaldos/simulacro.log
// ============================================================================
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, rmSync, readFileSync } from "node:fs";
import { appendFile, mkdir } from "node:fs/promises";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { avisar } from "./avisar.mjs";

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const CARPETA = join(RAIZ, ".respaldos");
const BITACORA = join(CARPETA, "simulacro.log");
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

// Corre un comando mostrando su salida y guardándola en la bitácora.
// `sinSalida`: para `pg_ctl start`. En Windows el postgres que arranca hereda
// las tuberías de pg_ctl y las deja abiertas, así que 'close' nunca llega y el
// simulacro se queda colgado (pasó en la primera corrida en la PC, 18-dic).
// Su bitácora va a -l de todos modos; se espera 'exit' (pg_ctl -w ya esperó a
// que el servidor acepte conexiones).
function correr(cmd, args, { env, shell = false, sinSalida = false } = {}) {
  return new Promise((ok, mal) => {
    const hijo = spawn(cmd, args, {
      env: env ?? process.env,
      shell,
      windowsHide: true,
      stdio: sinSalida ? "ignore" : "pipe",
    });
    const copiar = (d) => {
      process.stdout.write(d);
      appendFile(BITACORA, d).catch(() => {});
    };
    hijo.stdout?.on("data", copiar);
    hijo.stderr?.on("data", copiar);
    hijo.on("error", mal);
    hijo.on(sinSalida ? "exit" : "close", (codigo) =>
      codigo === 0 ? ok() : mal(new Error(`${cmd.split(/[\\/]/).pop().replace(/"/g, "")} salió con código ${codigo}`)),
    );
  });
}

function puertoLibre() {
  return new Promise((ok, mal) => {
    const s = createServer();
    s.unref();
    s.on("error", mal);
    s.listen(0, "127.0.0.1", () => {
      const { port } = s.address();
      s.close(() => ok(port));
    });
  });
}

function bash() {
  if (process.env.BASH_EXE) return process.env.BASH_EXE;
  if (!ES_WINDOWS) return "bash";
  for (const c of ["C:\\Program Files\\Git\\bin\\bash.exe", "C:\\Program Files (x86)\\Git\\bin\\bash.exe"]) {
    if (existsSync(c)) return c;
  }
  throw new Error("No encontré bash (instala Git for Windows o pon su ruta en BASH_EXE).");
}

async function bajarDeR2(bucket, nombre, destino) {
  const wrangler = join(RAIZ, "node_modules", ".bin", ES_WINDOWS ? "wrangler.cmd" : "wrangler");
  const comillas = (s) => (ES_WINDOWS ? `"${s}"` : s);
  await correr(comillas(wrangler), ["r2", "object", "get", comillas(`${bucket}/respaldos/${nombre}`), "--file", comillas(destino), "--remote"], {
    shell: ES_WINDOWS,
  });
}

async function main() {
  await mkdir(CARPETA, { recursive: true });
  const bucket = process.env.R2_BUCKET_NAME;
  if (!bucket) throw new Error("Falta R2_BUCKET_NAME (va en .env.local).");

  let dump = process.argv[2];
  if (!dump) {
    const ultimo = join(CARPETA, "ultimo.json");
    if (!existsSync(ultimo)) throw new Error("No hay .respaldos/ultimo.json: esta PC aún no sube respaldos. Pasa el nombre del dump.");
    dump = JSON.parse(readFileSync(ultimo, "utf8")).archivo;
  }
  if (!/^brasa_prod_\d{8}_\d{6}\.sql\.gz$/.test(dump)) throw new Error(`Nombre de respaldo inesperado: ${dump}`);
  const permisos = dump.replace(/\.sql\.gz$/, ".permisos.txt");

  const trabajo = mkdtempSync(join(tmpdir(), "brasa-simulacro-"));
  const datos = join(trabajo, "datos");
  let encendida = false;
  try {
    await log(`Inicio del simulacro con ${dump}`);
    await bajarDeR2(bucket, dump, join(trabajo, dump));
    await bajarDeR2(bucket, permisos, join(trabajo, permisos));

    await correr(binario("initdb"), ["-D", datos, "-U", "postgres", "-A", "trust", "-E", "UTF8", "--no-locale"]);
    const puerto = await puertoLibre();
    await correr(binario("pg_ctl"), [
      "-D",
      datos,
      "-o",
      `-p ${puerto} -c listen_addresses=127.0.0.1`,
      "-l",
      join(trabajo, "postgres.log"),
      "-w",
      "start",
    ], { sinSalida: true });
    encendida = true;
    const url = `postgresql://postgres@127.0.0.1:${puerto}/postgres`;

    await correr(binario("psql"), [url, "-X", "-q", "-v", "ON_ERROR_STOP=1", "-f", join(RAIZ, "scripts", "respaldo", "roles-supabase.sql")]);

    const ruta = (p) => (ES_WINDOWS ? p.replace(/\\/g, "/") : p);
    const pgBin = process.env.PG_BIN;
    await correr(bash(), [ruta(join(RAIZ, "scripts", "restore-drill.sh"))], {
      env: {
        ...process.env,
        PATH: pgBin ? `${pgBin}${ES_WINDOWS ? ";" : ":"}${process.env.PATH}` : process.env.PATH,
        TARGET_DB_URL: url,
        DUMP_LOCAL: ruta(join(trabajo, dump)),
      },
    });
    await log(`OK: ${dump} se restauró completo y con el candado idéntico`);
  } finally {
    if (encendida) await correr(binario("pg_ctl"), ["-D", datos, "-m", "fast", "-w", "stop"], { sinSalida: true }).catch(() => {});
    rmSync(trabajo, { recursive: true, force: true });
  }
}

main().catch(async (e) => {
  await mkdir(CARPETA, { recursive: true }).catch(() => {});
  await log(`ERROR: ${e.message}`);
  avisar("Brasa: falló el simulacro de restauración", `${e.message} (bitácora: .respaldos\\simulacro.log)`);
  process.exit(1);
});
