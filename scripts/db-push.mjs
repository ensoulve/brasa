// Aplica las migraciones de supabase/migrations en orden contra SUPABASE_DB_URL.
// Las migraciones son idempotentes (create ... if not exists / or replace /
// on conflict), así que correr esto varias veces es seguro.
//   SUPABASE_DB_URL=postgres://... node scripts/db-push.mjs
import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import pg from "pg";

const __dirname = dirname(fileURLToPath(import.meta.url));
const migrationsDir = join(__dirname, "..", "supabase", "migrations");

const url = process.env.SUPABASE_DB_URL || process.env.DATABASE_URL;
if (!url) {
  console.error("Falta SUPABASE_DB_URL (cadena de conexión directa a Postgres).");
  process.exit(2);
}

const files = readdirSync(migrationsDir).filter((f) => f.endsWith(".sql")).sort();
if (files.length === 0) {
  console.error("No hay migraciones en supabase/migrations.");
  process.exit(2);
}

const client = new pg.Client({ connectionString: url });
try {
  await client.connect();
  for (const file of files) {
    const sql = readFileSync(join(migrationsDir, file), "utf8");
    process.stdout.write(`→ ${file} ... `);
    await client.query(sql);
    console.log("ok");
  }
  console.log(`\n✓ ${files.length} migración(es) aplicada(s).`);
} catch (e) {
  console.error(`\n✗ Falló la migración: ${e.message}`);
  process.exit(1);
} finally {
  await client.end().catch(() => {});
}
