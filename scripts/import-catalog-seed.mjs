// ============================================================================
// ENSOULVE Brasa — Importador del catálogo semilla al tenant piloto (Sprint 2)
//
// Lee supabase/seeds/catalogo_comercio.csv (generado por build-catalog-seed.mjs)
// y lo sube al tenant piloto usando el service_role key (salta RLS).
// Los precios se dejan en NULL (los fija la tienda).
//
// Uso:
//   node --env-file-if-exists=.env.local scripts/import-catalog-seed.mjs
//
// También disponible como:
//   npm run db:catalog
// ============================================================================
import { createClient } from "@supabase/supabase-js";
import { createReadStream } from "node:fs";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const __dirname = dirname(fileURLToPath(import.meta.url));
const CSV_PATH = join(__dirname, "..", "supabase", "seeds", "catalogo_comercio.csv");
const TENANT_ID = "11111111-1111-1111-1111-111111111111"; // tenant piloto
const BATCH_SIZE = 50;

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const secretKey = process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!url || !secretKey) {
  console.error("Faltan NEXT_PUBLIC_SUPABASE_URL o SUPABASE_SECRET_KEY.");
  process.exit(2);
}

const admin = createClient(url, secretKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});

// Parsea una línea CSV respetando campos entre comillas.
function parseCsvLine(line) {
  const result = [];
  let current = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') { current += '"'; i++; }
      else inQuotes = !inQuotes;
    } else if (ch === "," && !inQuotes) {
      result.push(current); current = "";
    } else {
      current += ch;
    }
  }
  result.push(current);
  return result;
}

async function leerCSV() {
  const rl = createInterface({ input: createReadStream(CSV_PATH, "utf8"), crlfDelay: Infinity });
  const filas = [];
  let header = null;
  for await (const line of rl) {
    if (!line.trim()) continue;
    if (!header) { header = parseCsvLine(line); continue; }
    const vals = parseCsvLine(line);
    const obj = {};
    header.forEach((h, i) => { obj[h] = vals[i] ?? ""; });
    filas.push(obj);
  }
  return filas;
}

const filas = await leerCSV();
console.log(`Leyendo ${filas.length} productos del CSV…`);

let insertados = 0; // filas nuevas (las que ya existían no cuentan)
let omitidos   = 0;

for (let i = 0; i < filas.length; i += BATCH_SIZE) {
  const lote = filas.slice(i, i + BATCH_SIZE).map((f) => ({
    tenant_id:     TENANT_ID,
    codigo_barras: f.codigo_barras || null,
    nombre:        f.nombre,
    marca:         f.marca || null,
    presentacion:  f.presentacion || null,
    categoria:     f.categoria || null,
    unidad_venta:  f.unidad_venta || "pieza",
    precio:        null, // lo fija la tienda
    costo:         null,
    activo:        true,
  }));

  // Solo agrega los códigos que la tienda todavía no tiene. Si el código ya
  // existe NO se toca nada: el nombre, la marca, la categoría o el "activo"
  // que la tienda haya editado mandan sobre la semilla (antes este upsert los
  // regresaba a los del CSV — mismo problema que tenía db:push con el nombre
  // de la tienda, auditoría 9-dic-2026).
  const { error, count } = await admin
    .from("producto")
    .upsert(lote, {
      onConflict:       "tenant_id,codigo_barras",
      ignoreDuplicates: true, // ON CONFLICT DO NOTHING
      count:            "exact",
    });

  if (error) {
    console.error(`✗ Lote ${i}–${i + lote.length}: ${error.message}`);
    omitidos += lote.length;
  } else {
    insertados += count ?? 0;
    process.stdout.write(`  ${insertados} producto(s) nuevo(s)…\r`);
  }
}

console.log(
  `\n✓ ${insertados} producto(s) nuevo(s) en el tenant piloto; los que ya existían no se tocaron.` +
    (omitidos ? ` ${omitidos} fallaron (ver arriba).` : ""),
);
if (omitidos) process.exit(1);
if (omitidos > 0) console.warn(`  ⚠ ${omitidos} producto(s) con error (revisar arriba).`);
process.exit(omitidos > 0 ? 1 : 0);
