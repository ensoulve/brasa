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

// Todas las migraciones se aplican dentro de UNA sola transacción: si alguna
// falla, se revierte TODO y la base queda como estaba. Sin esto, un push
// interrumpido a media lista puede dejar un estado a medias — p. ej. entre la
// migración que otorga permisos de escritura y la que los revoca, dejando las
// tablas de venta abiertas. (Todas las migraciones son compatibles con
// transacción — no hay CREATE INDEX CONCURRENTLY ni similares.)
const client = new pg.Client({ connectionString: url });
try {
  await client.connect();
  await client.query("begin");
  try {
    for (const file of files) {
      const sql = readFileSync(join(migrationsDir, file), "utf8");
      process.stdout.write(`→ ${file} ... `);
      await client.query(sql);
      console.log("ok");
    }
    await client.query("commit");
    console.log(`\n✓ ${files.length} migración(es) aplicada(s).`);
  } catch (e) {
    await client.query("rollback").catch(() => {});
    throw e;
  }
} catch (e) {
  console.error(`\n✗ Falló la migración (se revirtió todo): ${e.message}`);
  process.exit(1);
} finally {
  await client.end().catch(() => {});
}
