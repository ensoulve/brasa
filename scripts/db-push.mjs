// Aplica SOLO las migraciones de supabase/migrations que todavía no se han
// aplicado a la base de SUPABASE_DB_URL, y lleva el registro en la propia base.
//
//   npm run db:push                         aplica las pendientes
//   npm run db:push -- --estado             solo muestra aplicadas / pendientes (no escribe nada)
//   npm run db:push -- --marcar-hasta <archivo.sql>
//                                           registra como YA aplicadas todas las migraciones
//                                           hasta <archivo.sql> (inclusive) SIN correrlas, y
//                                           luego aplica las que sigan. Se usa UNA vez en una
//                                           base que ya tenía migraciones aplicadas a mano
//                                           (psql / Remote Control) antes de que existiera el registro.
//   npm run db:push -- --permitir-desorden  aplica una pendiente aunque su nombre quede antes
//                                           de otra ya aplicada (p. ej. rama vieja mergeada tarde)
//
// Por qué existe el registro (auditoría 9-dic-2026): antes este script corría
// TODAS las migraciones en cada push. Eso volvía a ejecutar la semilla
// (20260628000003_seed_comercio.sql), que regresaba el nombre de la tienda a
// "Tienda Piloto (Comercio)" y sus módulos a los de fábrica — y ese nombre sale
// impreso en el ticket. Además re-ejecutaba versiones viejas de funciones de
// dinero antes de reemplazarlas. Ahora cada migración corre una sola vez.
//
// El registro vive en el schema `brasa_migraciones` (fuera de `public`, así que
// PostgREST no lo expone) y se le quitan los permisos a anon/authenticated.
import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { createHash } from "node:crypto";
import pg from "pg";

// Error de uso / estado de la base: se explica y se sale sin aplicar nada.
class ErrorDeUso extends Error {}

const __dirname = dirname(fileURLToPath(import.meta.url));
const migrationsDir = join(__dirname, "..", "supabase", "migrations");

// ---- argumentos -----------------------------------------------------------
const args = process.argv.slice(2);
const soloEstado = args.includes("--estado");
const permitirDesorden = args.includes("--permitir-desorden");
let marcarHasta = null;
for (let i = 0; i < args.length; i++) {
  const a = args[i];
  if (a === "--marcar-hasta") {
    marcarHasta = args[i + 1] ?? null;
    i++;
  } else if (a.startsWith("--marcar-hasta=")) {
    marcarHasta = a.slice("--marcar-hasta=".length);
  } else if (!["--estado", "--permitir-desorden"].includes(a)) {
    console.error(`Argumento desconocido: ${a}`);
    process.exit(2);
  }
}
if (args.includes("--marcar-hasta") && !marcarHasta) {
  console.error("--marcar-hasta necesita el nombre de un archivo de supabase/migrations.");
  process.exit(2);
}
if (soloEstado && marcarHasta) {
  console.error("--estado no escribe nada; no se combina con --marcar-hasta.");
  process.exit(2);
}

const url = process.env.SUPABASE_DB_URL || process.env.DATABASE_URL;
if (!url) {
  console.error("Falta SUPABASE_DB_URL (cadena de conexión directa a Postgres).");
  process.exit(2);
}

// ---- migraciones en disco ---------------------------------------------------
// Huella del contenido con saltos de línea normalizados: en Windows git puede
// sacar los archivos con CRLF, y eso no debe contar como "migración modificada".
const huella = (texto) => createHash("sha256").update(texto.replace(/\r\n/g, "\n")).digest("hex");

const archivos = readdirSync(migrationsDir).filter((f) => f.endsWith(".sql")).sort();
if (archivos.length === 0) {
  console.error("No hay migraciones en supabase/migrations.");
  process.exit(2);
}
const enDisco = new Map(
  archivos.map((f) => {
    const sql = readFileSync(join(migrationsDir, f), "utf8");
    return [f, { sql, sha: huella(sql) }];
  }),
);
if (marcarHasta && !enDisco.has(marcarHasta)) {
  console.error(`--marcar-hasta: no existe supabase/migrations/${marcarHasta}`);
  process.exit(2);
}

// ---- conexión ---------------------------------------------------------------
// Todo va en UNA transacción: si cualquier migración falla, se revierte TODO
// (también el registro) y la base queda como estaba. Sin esto, un push
// interrumpido a media lista puede dejar un estado a medias — p. ej. entre la
// migración que otorga permisos de escritura y la que los revoca.
const client = new pg.Client({ connectionString: url });
let codigo = 0;
try {
  await client.connect();
  await client.query("begin");
  try {
    // Un solo push a la vez sobre la misma base.
    await client.query("select pg_advisory_xact_lock(hashtext('brasa:db-push'))");

    const existeRegistro =
      (await client.query("select to_regclass('brasa_migraciones.aplicada') is not null as ok")).rows[0].ok;

    if (!existeRegistro && !soloEstado) {
      await client.query(`
        create schema if not exists brasa_migraciones;
        create table if not exists brasa_migraciones.aplicada (
          archivo     text primary key,
          sha256      text not null,
          modo        text not null check (modo in ('aplicada', 'marcada')),
          aplicada_en timestamptz not null default now()
        );
        revoke all on schema brasa_migraciones from public;
        revoke all on table brasa_migraciones.aplicada from public;
        do $$
        declare r text;
        begin
          foreach r in array array['anon', 'authenticated', 'service_role'] loop
            if exists (select 1 from pg_roles where rolname = r) then
              execute format('revoke all on schema brasa_migraciones from %I', r);
              execute format('revoke all on table brasa_migraciones.aplicada from %I', r);
            end if;
          end loop;
        end $$;
      `);
    }

    const registradas = new Map();
    if (existeRegistro) {
      const { rows } = await client.query(
        "select archivo, sha256, modo from brasa_migraciones.aplicada order by archivo",
      );
      for (const r of rows) registradas.set(r.archivo, r);
    }

    // Base que ya tiene el esquema pero ningún registro: las migraciones se
    // aplicaron a mano. NO se reejecutan a ciegas (eso es justo lo que
    // pisaba los datos de la tienda); hay que decir hasta dónde están aplicadas.
    const baseConEsquema =
      (await client.query("select to_regclass('public.tenant') is not null as ok")).rows[0].ok;
    if (registradas.size === 0 && baseConEsquema && !marcarHasta && !soloEstado) {
      throw new ErrorDeUso(
        [
          "Esta base ya tiene el esquema de Brasa pero no tiene registro de migraciones",
          "(se aplicaron a mano antes de que existiera). No se va a reejecutar nada.",
          "Confirma cuál es la última migración que ya está aplicada y corre una sola vez:",
          "",
          "  npm run db:push -- --marcar-hasta <archivo.sql>",
          "",
          `Archivos en disco: ${archivos[0]} … ${archivos[archivos.length - 1]}`,
        ].join("\n"),
      );
    }

    // Registro inicial (baseline).
    if (marcarHasta) {
      if (registradas.size > 0) {
        throw new ErrorDeUso(
          `--marcar-hasta solo se usa en una base sin registro; esta ya tiene ${registradas.size} migración(es) registrada(s).`,
        );
      }
      for (const f of archivos) {
        if (f > marcarHasta) break;
        await client.query(
          "insert into brasa_migraciones.aplicada (archivo, sha256, modo) values ($1, $2, 'marcada')",
          [f, enDisco.get(f).sha],
        );
        registradas.set(f, { archivo: f, sha256: enDisco.get(f).sha, modo: "marcada" });
      }
      console.log(`✓ ${registradas.size} migración(es) registradas como ya aplicadas (sin correrlas), hasta ${marcarHasta}.`);
    }

    // Una migración ya aplicada cuyo archivo cambió: la base NO tiene ese
    // cambio. No se reejecuta; el cambio va en una migración nueva.
    const modificadas = [...registradas.values()].filter(
      (r) => enDisco.has(r.archivo) && enDisco.get(r.archivo).sha !== r.sha256,
    );
    const faltantes = [...registradas.keys()].filter((f) => !enDisco.has(f));
    const pendientes = archivos.filter((f) => !registradas.has(f));
    const ultimaAplicada = [...registradas.keys()].sort().at(-1) ?? "";
    const desordenadas = pendientes.filter((f) => f < ultimaAplicada);

    if (soloEstado) {
      console.log(`Registro: ${existeRegistro ? "sí" : "NO existe todavía"}`);
      console.log(`Aplicadas: ${registradas.size}${ultimaAplicada ? ` (última: ${ultimaAplicada})` : ""}`);
      console.log(`Pendientes (${pendientes.length}):`);
      for (const f of pendientes) console.log(`  · ${f}${f < ultimaAplicada ? "  (fuera de orden)" : ""}`);
      if (modificadas.length) {
        console.log("Modificadas después de aplicarse:");
        for (const r of modificadas) console.log(`  · ${r.archivo}`);
      }
      if (faltantes.length) {
        console.log("Registradas pero ya no están en disco:");
        for (const f of faltantes) console.log(`  · ${f}`);
      }
      if (!existeRegistro && baseConEsquema) {
        console.log("\nEsta base necesita el registro inicial: npm run db:push -- --marcar-hasta <archivo.sql>");
      }
      await client.query("rollback");
    } else {
      if (modificadas.length) {
        throw new ErrorDeUso(
          [
            "Estas migraciones ya aplicadas cambiaron en disco (la base NO tiene esos cambios):",
            ...modificadas.map((r) => `  · ${r.archivo}`),
            "No se reejecutan. Regresa el archivo a como estaba y pon el cambio en una migración NUEVA.",
          ].join("\n"),
        );
      }
      if (faltantes.length) {
        console.warn(
          `⚠ Registradas pero ya no están en disco (no se hace nada con ellas): ${faltantes.join(", ")}`,
        );
      }
      if (desordenadas.length && !permitirDesorden) {
        throw new ErrorDeUso(
          [
            `Hay migraciones pendientes con nombre anterior a la última aplicada (${ultimaAplicada}):`,
            ...desordenadas.map((f) => `  · ${f}`),
            "Se aplicarían DESPUÉS de las más nuevas. Revisa que no dependan del orden y,",
            "si es correcto, corre: npm run db:push -- --permitir-desorden",
          ].join("\n"),
        );
      }

      for (const f of pendientes) {
        process.stdout.write(`→ ${f} ... `);
        await client.query(enDisco.get(f).sql);
        await client.query(
          "insert into brasa_migraciones.aplicada (archivo, sha256, modo) values ($1, $2, 'aplicada')",
          [f, enDisco.get(f).sha],
        );
        console.log("ok");
      }
      await client.query("commit");
      console.log(
        pendientes.length
          ? `\n✓ ${pendientes.length} migración(es) aplicada(s).`
          : "\n✓ La base ya estaba al día: no hay migraciones pendientes.",
      );
    }
  } catch (e) {
    await client.query("rollback").catch(() => {});
    throw e;
  }
} catch (e) {
  if (e instanceof ErrorDeUso) {
    console.error(`\n✗ ${e.message}\n(No se aplicó nada.)`);
    codigo = 2;
  } else {
    console.error(`\n✗ Falló la migración (se revirtió todo): ${e.message}`);
    codigo = 1;
  }
} finally {
  await client.end().catch(() => {});
}
process.exit(codigo);
