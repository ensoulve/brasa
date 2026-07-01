// ============================================================================
// ENSOULVE Brasa — Generador del catálogo semilla (vertical Comercio)
//
// Jala productos REALES (con código de barras real) desde Open Food Facts,
// filtrados a los de mayor rotación en México, y escribe un CSV listo para
// importar en el Sprint 2. NO inventa códigos: todo sale de la base abierta
// (ODbL) de Open Food Facts, que se mantiene actualizada por la comunidad.
//
// Uso:   node scripts/build-catalog-seed.mjs [cantidad]
//        node scripts/build-catalog-seed.mjs 200
//
// Salida: supabase/seeds/catalogo_comercio.csv
//
// Nota: los precios NO existen en los códigos de barras (los pone la tienda).
// Por eso 'precio_sugerido' sale vacío: se edita en el alta o se fija al vender.
// Ver docs/02-producto/PRD_Vertical_Comercio.md (estrategia de catálogo).
// ============================================================================
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const OBJETIVO = Number(process.argv[2] || 200);
const __dirname = dirname(fileURLToPath(import.meta.url));
const OUT = join(__dirname, "..", "supabase", "seeds", "catalogo_comercio.csv");

// Open Food Facts pide un User-Agent identificable.
const UA = "ENSOULVE-Brasa-Piloto/0.1 (catalogo abarrotes MX; piloto Comercio)";
const PAGE_SIZE = 100;
const MAX_PAGES = 8;

// Heurística simple de categoría a partir del nombre (suficiente para el piloto).
function categoria(nombre) {
  const n = nombre.toLowerCase();
  if (/(agua|refresco|coca|pepsi|jugo|leche|cerveza|gatorade|boing|jumex|té|cafe|café)/.test(n)) return "bebidas";
  if (/(sabrita|papas|botana|fritura|cacahuate|churro|doritos|cheetos|takis|ruffles)/.test(n)) return "botanas";
  if (/(galleta|chocolate|dulce|chicle|caramelo|paleta|gomita|mazapan|bombon)/.test(n)) return "dulces";
  if (/(pan|bimbo|tortilla|harina|maseca|pasta|arroz|frijol|azucar|azúcar|aceite|sal|sopa)/.test(n)) return "abarrote";
  if (/(yogur|queso|crema|mantequilla|huevo)/.test(n)) return "lacteos";
  if (/(jabon|jabón|cloro|detergente|shampoo|papel|servilleta|pañal|pasta dental|desodorante)/.test(n)) return "limpieza_higiene";
  return "abarrote";
}

function limpiar(s) {
  return String(s || "").replace(/\s+/g, " ").replace(/"/g, "'").trim();
}

// CSV seguro (envuelve en comillas si hace falta).
function csv(v) {
  const s = String(v ?? "");
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

async function traerPagina(page) {
  const url =
    "https://world.openfoodfacts.org/api/v2/search" +
    "?countries_tags_en=mexico" +
    "&sort_by=unique_scans_n" +
    "&fields=code,product_name,product_name_es,brands,quantity" +
    `&page_size=${PAGE_SIZE}&page=${page}`;
  const res = await fetch(url, { headers: { "User-Agent": UA } });
  if (!res.ok) throw new Error(`OFF respondió ${res.status} en page ${page}`);
  const data = await res.json();
  return data.products ?? [];
}

const vistos = new Set();
const filas = [];

for (let page = 1; page <= MAX_PAGES && filas.length < OBJETIVO; page++) {
  let productos;
  try {
    productos = await traerPagina(page);
  } catch (e) {
    console.error(`✗ ${e.message}`);
    break;
  }
  if (productos.length === 0) break;

  for (const p of productos) {
    const code = String(p.code || "").trim();
    // Código de barras válido (EAN-8/12/13/14). Descarta basura/test.
    if (!/^\d{8,14}$/.test(code) || vistos.has(code)) continue;

    const nombre = limpiar(p.product_name_es || p.product_name);
    if (!nombre || nombre.length < 2 || nombre.length > 80) continue;

    const marca = limpiar((p.brands || "").split(",")[0]);
    const presentacion = limpiar(p.quantity);

    vistos.add(code);
    filas.push({
      codigo_barras: code,
      nombre,
      marca,
      presentacion,
      categoria: categoria(nombre),
      unidad_venta: "pieza",
      precio_sugerido: "", // lo fija la tienda (no viene en el código de barras)
    });
    if (filas.length >= OBJETIVO) break;
  }
  // Cortesía con la API pública.
  await new Promise((r) => setTimeout(r, 400));
}

if (filas.length === 0) {
  console.error("✗ No se obtuvieron productos. ¿Hay internet? ¿OFF disponible?");
  process.exit(1);
}

const header = "codigo_barras,nombre,marca,presentacion,categoria,unidad_venta,precio_sugerido";
const cuerpo = filas.map((f) => Object.values(f).map(csv).join(",")).join("\n");

await mkdir(dirname(OUT), { recursive: true });
await writeFile(OUT, header + "\n" + cuerpo + "\n", "utf8");

console.log(`✓ ${filas.length} productos reales escritos en supabase/seeds/catalogo_comercio.csv`);
console.log("  Fuente: Open Food Facts (ODbL). Precios vacíos: los fija la tienda.");
