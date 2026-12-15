// ============================================================================
// ENSOULVE Brasa — Código de alta para una TIENDA nueva (9-dic-2026)
//
// Genera un código de un solo uso con el que alguien crea su cuenta y su
// tienda en https://brasa.ensoulve.com/registro y queda como dueño (ver
// supabase/migrations/20261209000010_alta_con_codigo.sql). Los códigos de
// EMPLEADO no salen de aquí: los genera el dueño en Configuración.
//
// Uso:
//   node --env-file-if-exists=.env.local scripts/codigo-alta.mjs --nota "Para quién" [--dias 14]
//   node --env-file-if-exists=.env.local scripts/codigo-alta.mjs --listar
//
// El código se imprime UNA vez (la base solo guarda su huella): entrégalo a
// quien va a crear la tienda. Requiere SUPABASE_DB_URL.
// ============================================================================
import pg from "pg";

function argumento(nombre) {
  const i = process.argv.indexOf(nombre);
  return i === -1 ? null : process.argv[i + 1] ?? null;
}

const url = process.env.SUPABASE_DB_URL || process.env.DATABASE_URL;
if (!url) {
  console.error("Falta SUPABASE_DB_URL.");
  process.exit(2);
}

const client = new pg.Client({ connectionString: url });
await client.connect();
try {
  if (process.argv.includes("--listar")) {
    const { rows } = await client.query(`
      select c.rol, c.nota, c.creado_en, c.expira_en, c.usado_en, t.nombre as tienda
        from brasa_alta.codigo c
        left join public.tenant t on t.id = coalesce(c.tenant_id, c.tenant_creado)
       order by c.creado_en desc limit 50`);
    for (const r of rows) {
      const estado = r.usado_en ? `usado ${r.usado_en.toISOString()}` : r.expira_en < new Date() ? "vencido" : `vigente hasta ${r.expira_en.toISOString()}`;
      console.log(`${r.rol === "dueno_admin" ? "TIENDA  " : "EMPLEADO"}  ${r.nota ?? "—"}  ·  ${r.tienda ?? "—"}  ·  ${estado}`);
    }
  } else {
    const nota = argumento("--nota");
    const dias = Number(argumento("--dias") ?? 14);
    if (!nota || !nota.trim()) {
      console.error('Falta --nota "para quién es el código".');
      process.exit(2);
    }
    const { rows } = await client.query("select brasa_alta.crear_codigo_tienda($1, $2) as codigo", [nota, dias]);
    console.log(`Código de tienda (sirve una vez, vence en ${dias} días):\n\n  ${rows[0].codigo}\n`);
    console.log("Se usa en https://brasa.ensoulve.com/registro");
  }
} finally {
  await client.end();
}
