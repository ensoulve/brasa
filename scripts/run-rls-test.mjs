// Corre la prueba de aislamiento RLS contra SUPABASE_DB_URL.
// El SQL lanza EXCEPTION si el aislamiento se rompe y hace ROLLBACK siempre.
//   SUPABASE_DB_URL=postgres://... node scripts/run-rls-test.mjs
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import pg from "pg";

const __dirname = dirname(fileURLToPath(import.meta.url));
const testFile = join(__dirname, "..", "supabase", "tests", "rls_isolation.sql");

const url = process.env.SUPABASE_DB_URL || process.env.DATABASE_URL;
if (!url) {
  console.error("Falta SUPABASE_DB_URL (cadena de conexión directa a Postgres).");
  process.exit(2);
}

const sql = readFileSync(testFile, "utf8");
const client = new pg.Client({ connectionString: url });
try {
  await client.connect();
  await client.query(sql);
  console.log("✓ RLS multi-tenant: aislamiento verificado (un tenant no lee datos de otro).");
  process.exit(0);
} catch (e) {
  console.error(`✗ Prueba RLS FALLÓ: ${e.message}`);
  process.exit(1);
} finally {
  await client.end().catch(() => {});
}
