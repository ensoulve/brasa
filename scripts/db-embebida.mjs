// db:test sin Docker ni Postgres instalado: levanta un Postgres 17 desechable
// con los binarios del paquete npm `embedded-postgres` (versión fija en
// package.json, la misma mayor que Supabase) y corre ahí scripts/db-local.mjs,
// la misma prueba de siempre (migraciones desde cero + candado del dinero).
//
// Existe porque desde el 18-dic-2026 la verificación corre en Cloudflare
// Workers Builds (ver scripts/ci/verificar.sh), donde no hay servicios de
// contenedores como en GitHub Actions. Sirve igual en una PC:
//   npm run db:test:embebida
//
// Postgres se niega a correr como root: en un contenedor como root, usa
// db:test con LOCAL_DB_URL apuntando a otro Postgres.
import EmbeddedPostgres from "embedded-postgres";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";
import { createServer } from "node:net";

const raiz = join(dirname(fileURLToPath(import.meta.url)), "..");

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

const carpeta = mkdtempSync(join(tmpdir(), "brasa-pg-"));
const puerto = await puertoLibre();
const servidor = new EmbeddedPostgres({
  databaseDir: join(carpeta, "datos"),
  user: "postgres",
  password: "postgres",
  port: puerto,
  persistent: false,
  onLog: () => {},
  onError: (e) => console.error(String(e)),
});

let codigo = 1;
try {
  await servidor.initialise();
  await servidor.start();
  const r = spawnSync(process.execPath, [join(raiz, "scripts", "db-local.mjs"), ...process.argv.slice(2)], {
    stdio: "inherit",
    env: { ...process.env, LOCAL_DB_URL: `postgresql://postgres:postgres@127.0.0.1:${puerto}/postgres` },
  });
  codigo = r.status ?? 1;
} catch (e) {
  console.error(`No pude levantar el Postgres desechable: ${e?.message ?? e}`);
} finally {
  await servidor.stop().catch(() => {});
  rmSync(carpeta, { recursive: true, force: true });
}
process.exitCode = codigo;
