// Base de PRUEBAS desechable para db:test y migraciones (auditoría 9-dic-2026,
// hallazgo M6: antes las pruebas corrían contra la base del piloto, que es la
// misma donde vivirá la tienda real).
//
//   LOCAL_DB_URL=postgresql://postgres:postgres@localhost:5432/postgres npm run db:test
//   npm run db:test -- --conservar     deja la base de prueba para revisarla a mano
//
// Qué hace, en orden, contra un Postgres local o de CI (NUNCA Supabase):
//   1. crea desde cero la base `brasa_prueba` (si existía, la borra);
//   2. le pone lo mínimo de Supabase (scripts/db-local/shim-supabase.sql:
//      roles, auth.uid()/auth.jwt() y los privilegios por defecto peligrosos);
//   3. aplica TODAS las migraciones con el mismo scripts/db-push.mjs que se usa
//      en producción, y lo corre una segunda vez para confirmar que ya no
//      queda nada pendiente (el registro funciona);
//   4. corre supabase/tests/rls_isolation.sql (candado del dinero + aislamiento);
//   5. borra la base de prueba (salvo --conservar).
//
// LOCAL_DB_URL apunta a la base de administración del servidor (normalmente
// `postgres`) con un usuario que pueda crear bases. En GitHub Actions lo pone
// .github/workflows/ci.yml con un contenedor de Postgres.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { spawnSync } from "node:child_process";
import pg from "pg";

const __dirname = dirname(fileURLToPath(import.meta.url));
const raiz = join(__dirname, "..");
const BASE = "brasa_prueba";

const args = process.argv.slice(2);
const conservar = args.includes("--conservar");
for (const a of args) {
  if (a !== "--conservar") {
    console.error(`Argumento desconocido: ${a}`);
    process.exit(2);
  }
}

const adminUrl = process.env.LOCAL_DB_URL;
if (!adminUrl) {
  console.error(
    [
      "Falta LOCAL_DB_URL: la conexión a un Postgres LOCAL donde se pueda crear una base de prueba,",
      "por ejemplo postgresql://postgres:postgres@localhost:5432/postgres",
      "",
      "En cada pull request GitHub Actions ya corre esta prueba (ci.yml); no hace falta",
      "correrla a mano. Para probar la base real después de aplicar una migración usa",
      "npm run db:test:remoto (solo lectura: todo corre dentro de una transacción con rollback).",
    ].join("\n"),
  );
  process.exit(2);
}

let urlAdmin;
try {
  urlAdmin = new URL(adminUrl);
} catch {
  console.error("LOCAL_DB_URL no es una URL de Postgres válida.");
  process.exit(2);
}
// Salvaguarda: esta prueba BORRA y crea bases. Jamás contra Supabase.
if (/supabase\.(co|com)$/i.test(urlAdmin.hostname) || /nznwthlsiemerdrmwfxg/.test(adminUrl)) {
  console.error("ABORTADO: LOCAL_DB_URL apunta a Supabase. Esta prueba solo corre contra un Postgres local o de CI.");
  process.exit(2);
}

const urlPrueba = new URL(adminUrl);
urlPrueba.pathname = `/${BASE}`;

function correr(paso, script, extraArgs = []) {
  console.log(`\n== ${paso} ==`);
  const r = spawnSync(process.execPath, [join(raiz, "scripts", script), ...extraArgs], {
    stdio: "inherit",
    // Solo la base de prueba: aunque exista .env.local con la base real, los
    // scripts hijos no lo leen (se llaman sin --env-file) y esta variable manda.
    env: { ...process.env, SUPABASE_DB_URL: urlPrueba.toString(), DATABASE_URL: "" },
  });
  if (r.status !== 0) {
    throw new Error(`${paso}: terminó con código ${r.status ?? r.signal}`);
  }
}

async function conAdmin(fn) {
  const c = new pg.Client({ connectionString: adminUrl });
  await c.connect();
  try {
    return await fn(c);
  } finally {
    await c.end().catch(() => {});
  }
}

let codigo = 0;
try {
  console.log(`== 1/4 Base de prueba nueva: ${BASE} (${urlAdmin.hostname}) ==`);
  await conAdmin(async (c) => {
    const { rows } = await c.query("show server_version");
    console.log(`   Postgres ${rows[0].server_version}`);
    await c.query(`drop database if exists ${BASE} with (force)`);
    await c.query(`create database ${BASE}`);
  });

  console.log("\n== 2/4 Lo mínimo de Supabase (roles, auth, privilegios por defecto) ==");
  {
    const c = new pg.Client({ connectionString: urlPrueba.toString() });
    await c.connect();
    try {
      await c.query(readFileSync(join(__dirname, "db-local", "shim-supabase.sql"), "utf8"));
    } finally {
      await c.end().catch(() => {});
    }
    console.log("   ok");
  }

  correr("3/4 Migraciones (db:push sobre base vacía)", "db-push.mjs");
  correr("3/4 db:push otra vez: no debe quedar nada pendiente", "db-push.mjs");
  correr("4/4 Prueba de candado y aislamiento (rls_isolation.sql)", "run-rls-test.mjs");
  console.log("\n✓ Base de prueba: migraciones desde cero + candado del dinero en verde.");
} catch (e) {
  console.error(`\n✗ ${e.message}`);
  codigo = 1;
} finally {
  if (!conservar) {
    await conAdmin((c) => c.query(`drop database if exists ${BASE} with (force)`)).catch((e) =>
      console.error(`(no se pudo borrar la base de prueba: ${e.message})`),
    );
  } else {
    console.log(`\nBase conservada: ${urlPrueba.toString().replace(/:[^:@/]*@/, ":***@")}`);
  }
}
process.exit(codigo);
