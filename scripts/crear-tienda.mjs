// ============================================================================
// ENSOULVE Brasa — Alta de una tienda nueva (tenant limpio) con sus usuarios
//
// Plan de lanzamiento, Fase 1 (9-dic-2026): la tienda real va en un tenant
// NUEVO; el "Tienda Piloto (Comercio)" se queda de pruebas. Este script crea
// tenant + sucursal + roles + usuarios (Auth, perfil, rol) sin tocar ninguna
// otra tienda.
//
// Uso:
//   node --env-file-if-exists=.env.local scripts/crear-tienda.mjs --config tienda.json
//       → SOLO muestra el plan y revisa que se pueda (no escribe nada).
//   node --env-file-if-exists=.env.local scripts/crear-tienda.mjs --config tienda.json \
//       --aplicar --credenciales <ruta fuera del repo>
//       → crea lo que falte y guarda las contraseñas iniciales en ese archivo
//         (nunca las imprime). Se niega si el archivo ya existe.
//
// tienda.json (NO se commitea: trae correos reales):
//   {
//     "nombre": "Forrajes y Abarrotes …",      // sale en el ticket
//     "tipo_negocio": "abarrotes",             // opcional
//     "zona_horaria": "America/Mazatlan",      // opcional
//     "usuarios": [
//       { "correo": "…", "nombre": "…", "rol": "dueno_admin" },
//       { "correo": "…", "nombre": "…", "rol": "cajero" }
//     ]
//   }
//
// Se puede correr dos veces: la tienda se busca por nombre exacto y lo que ya
// existe se deja como está (regla de AGENTS.md: un script que se corre contra
// la base real no pisa datos). Un correo que ya pertenece a OTRA tienda truena.
// Los módulos activos se copian de la tienda piloto (la configuración probada).
//
// Requiere NEXT_PUBLIC_SUPABASE_URL y SUPABASE_SECRET_KEY (salta RLS; este
// script nunca corre en el navegador).
// ============================================================================
import { createClient } from "@supabase/supabase-js";
import { randomBytes } from "node:crypto";
import { appendFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const TENANT_PILOTO = "11111111-1111-1111-1111-111111111111";
const ROLES = [
  { clave: "cajero", nombre: "Cajero" },
  { clave: "dueno_admin", nombre: "Dueño / Administrador" },
];
const CORREO = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
// Sin 0/O, 1/l/I: la contraseña inicial se dicta o se copia de un papel.
const ALFABETO = "abcdefghjkmnpqrstuvwxyz23456789";

// 12 caracteres al azar en tres grupos (≈ 59 bits): "k7mq-x3vd-hp9t".
function contrasenaInicial() {
  const bytes = randomBytes(64);
  const letras = [];
  for (const b of bytes) {
    if (b < 248) letras.push(ALFABETO[b % ALFABETO.length]); // 248 = 8·31, sin sesgo
    if (letras.length === 12) break;
  }
  if (letras.length < 12) return contrasenaInicial();
  return `${letras.slice(0, 4).join("")}-${letras.slice(4, 8).join("")}-${letras.slice(8).join("")}`;
}

function argumento(nombre) {
  const i = process.argv.indexOf(nombre);
  return i === -1 ? null : process.argv[i + 1] ?? null;
}
const aplicar = process.argv.includes("--aplicar");
const rutaConfig = argumento("--config");
const rutaCredenciales = argumento("--credenciales");

function fallar(mensaje) {
  console.error(`ERROR ${mensaje}`);
  process.exit(1);
}

// ---- Validar la configuración (antes de hablar con la base) ----------------
if (!rutaConfig) fallar("falta --config tienda.json");
const config = JSON.parse(readFileSync(rutaConfig, "utf8"));
const nombre = typeof config.nombre === "string" ? config.nombre.trim() : "";
if (nombre.length < 3 || nombre.length > 80) fallar("nombre de la tienda: entre 3 y 80 caracteres");
const zonaHoraria = config.zona_horaria ?? "America/Mazatlan";
try {
  new Intl.DateTimeFormat("es-MX", { timeZone: zonaHoraria });
} catch {
  fallar(`zona horaria desconocida: ${zonaHoraria}`);
}
const usuarios = Array.isArray(config.usuarios) ? config.usuarios : [];
if (usuarios.length === 0) fallar("la tienda necesita al menos un usuario");
const vistos = new Set();
for (const u of usuarios) {
  u.correo = String(u.correo ?? "").trim().toLowerCase();
  u.nombre = String(u.nombre ?? "").trim();
  if (!CORREO.test(u.correo)) fallar(`correo inválido: "${u.correo}"`);
  if (vistos.has(u.correo)) fallar(`correo repetido: ${u.correo}`);
  vistos.add(u.correo);
  if (!u.nombre) fallar(`falta el nombre de ${u.correo}`);
  if (!ROLES.some((r) => r.clave === u.rol)) fallar(`rol inválido para ${u.correo}: ${u.rol}`);
}
if (!usuarios.some((u) => u.rol === "dueno_admin")) fallar("la tienda necesita al menos un dueno_admin");

if (aplicar) {
  if (!rutaCredenciales) fallar("con --aplicar hace falta --credenciales <archivo fuera del repo>");
  const absoluta = resolve(rutaCredenciales);
  if (absoluta.startsWith(resolve(".") + "/") || absoluta.startsWith(resolve(".") + "\\")) {
    fallar("el archivo de credenciales debe quedar FUERA del repositorio");
  }
  if (existsSync(absoluta)) fallar(`${absoluta} ya existe; no lo sobreescribo`);
}

// ---- Base ------------------------------------------------------------------
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const secretKey = process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !secretKey) fallar("faltan NEXT_PUBLIC_SUPABASE_URL o SUPABASE_SECRET_KEY");
const admin = createClient(url, secretKey, { auth: { autoRefreshToken: false, persistSession: false } });

async function todosLosUsuariosAuth() {
  const todos = [];
  for (let page = 1; ; page++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) throw error;
    todos.push(...data.users);
    if (data.users.length < 1000) return todos;
  }
}

const { data: piloto, error: ePiloto } = await admin
  .from("tenant").select("modulos_activos, tipo_negocio, familia").eq("id", TENANT_PILOTO).maybeSingle();
if (ePiloto) throw ePiloto;
if (!piloto) fallar("no encontré la tienda piloto para copiar sus módulos");

const { data: mismas, error: eMismas } = await admin.from("tenant").select("id, nombre").eq("nombre", nombre);
if (eMismas) throw eMismas;
if (mismas.length > 1) fallar(`hay ${mismas.length} tiendas llamadas "${nombre}"; revisa a mano`);
let tenantId = mismas[0]?.id ?? null;
if (tenantId === TENANT_PILOTO) fallar("ese es el nombre de la tienda piloto");

const authPorCorreo = new Map((await todosLosUsuariosAuth()).map((u) => [u.email?.toLowerCase(), u]));
const plan = [];
for (const u of usuarios) {
  const existente = authPorCorreo.get(u.correo);
  const suTienda = existente?.app_metadata?.tenant_id ?? null;
  if (existente && suTienda && suTienda !== tenantId) {
    fallar(`${u.correo} ya es usuario de otra tienda (${suTienda}); no lo muevo`);
  }
  u.existente = existente ?? null;
  plan.push(`${existente ? "ya existe " : "crear     "} ${u.rol.padEnd(11)} ${u.nombre} <${u.correo}>`);
}

console.log(`Tienda: "${nombre}" ${tenantId ? `(ya existe: ${tenantId})` : "(nueva)"}`);
console.log(`Zona horaria: ${zonaHoraria} · módulos copiados del piloto: ${Object.entries(piloto.modulos_activos).filter(([, v]) => v).map(([k]) => k).join(", ")}`);
for (const linea of plan) console.log(`  ${linea}`);
if (!aplicar) {
  console.log("\nSolo revisión. Para crear: --aplicar --credenciales <archivo fuera del repo>.");
  process.exit(0);
}

// ---- Aplicar ---------------------------------------------------------------
if (!tenantId) {
  const { data, error } = await admin
    .from("tenant")
    .insert({
      nombre,
      tipo_negocio: config.tipo_negocio ?? piloto.tipo_negocio,
      familia: piloto.familia,
      modulos_activos: piloto.modulos_activos,
      plan: "piloto",
      estado_suscripcion: "piloto",
    })
    .select("id")
    .single();
  if (error) throw error;
  tenantId = data.id;
  console.log(`✓ tienda creada ${tenantId}`);
}

const { count: sucursales, error: eSuc } = await admin
  .from("sucursal").select("id", { count: "exact", head: true }).eq("tenant_id", tenantId);
if (eSuc) throw eSuc;
if (!sucursales) {
  const { error } = await admin.from("sucursal").insert({ tenant_id: tenantId, nombre: "Matriz", zona_horaria: zonaHoraria });
  if (error) throw error;
  console.log("✓ sucursal Matriz");
}

{
  const { error } = await admin
    .from("rol")
    .upsert(ROLES.map((r) => ({ tenant_id: tenantId, ...r })), { onConflict: "tenant_id,clave", ignoreDuplicates: true });
  if (error) throw error;
}
const { data: roles, error: eRoles } = await admin.from("rol").select("id, clave").eq("tenant_id", tenantId);
if (eRoles) throw eRoles;
const rolId = new Map(roles.map((r) => [r.clave, r.id]));

// El archivo se crea ANTES de dar de alta a nadie y cada contraseña se anota en
// cuanto existe el usuario: si algo truena a la mitad, no se pierde ninguna.
const archivoCredenciales = resolve(rutaCredenciales);
writeFileSync(
  archivoCredenciales,
  `# Contraseñas iniciales de "${nombre}" (${new Date().toISOString()}). Entrégalas en persona y bórralas.\n`,
  { mode: 0o600, flag: "wx" },
);
let nuevas = 0;
let fallas = 0;
for (const u of usuarios) {
  let id = u.existente?.id ?? null;
  if (!id) {
    const contrasena = contrasenaInicial();
    const { data, error } = await admin.auth.admin.createUser({
      email: u.correo,
      password: contrasena,
      email_confirm: true,
      app_metadata: { tenant_id: tenantId, rol: u.rol },
    });
    if (error) {
      console.error(`✗ ${u.correo}: ${error.message}`);
      fallas++;
      continue;
    }
    id = data.user.id;
    appendFileSync(archivoCredenciales, `${u.nombre}\t${u.correo}\t${contrasena}\n`);
    nuevas++;
  } else if (!u.existente.app_metadata?.tenant_id) {
    const { error } = await admin.auth.admin.updateUserById(id, {
      app_metadata: { ...u.existente.app_metadata, tenant_id: tenantId, rol: u.rol },
    });
    if (error) throw error;
  }

  const { error: ePerfil } = await admin
    .from("perfil")
    .upsert({ id, tenant_id: tenantId, nombre: u.nombre }, { onConflict: "id", ignoreDuplicates: true });
  if (ePerfil) throw ePerfil;
  const { error: eUR } = await admin
    .from("usuario_rol")
    .upsert({ tenant_id: tenantId, perfil_id: id, rol_id: rolId.get(u.rol) }, { onConflict: "perfil_id,rol_id", ignoreDuplicates: true });
  if (eUR) throw eUR;
  console.log(`✓ ${u.rol.padEnd(11)} ${u.correo}`);
}

console.log(`\nContraseñas iniciales de ${nuevas} usuario(s) nuevo(s) en ${archivoCredenciales}.`);
process.exit(fallas ? 1 : 0);
