// Crea los usuarios del piloto (cajero y dueño-admin) en Supabase Auth, les
// pone tenant_id en app_metadata (para el RLS) y los liga a perfil + usuario_rol.
// Requiere: NEXT_PUBLIC_SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY (clave secreta).
//   node scripts/seed-users.mjs
// El service_role salta RLS; este script NUNCA corre en el cliente.
import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
// Clave secreta (sb_secret_...). Acepta el nombre legacy service_role.
const secretKey = process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY;
const TENANT_ID = "11111111-1111-1111-1111-111111111111"; // tenant piloto (ver migración seed)

if (!url || !secretKey) {
  console.error("Faltan NEXT_PUBLIC_SUPABASE_URL o SUPABASE_SECRET_KEY.");
  process.exit(2);
}

if (url.includes(".supabase.co") && process.env.I_KNOW_THIS_IS_PROD !== "true") {
  console.error("⚠️  ¡Peligro! El URL apunta a la nube.");
  console.error("Para sobreescribir usuarios en producción, corre el comando con: I_KNOW_THIS_IS_PROD=true");
  process.exit(1);
}

const seedPassword = process.env.SEED_ADMIN_PASSWORD;
if (!seedPassword) {
  console.error("Falta la variable SEED_ADMIN_PASSWORD. Defínela para establecer la contraseña de los usuarios de prueba.");
  process.exit(2);
}

const admin = createClient(url, secretKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});

// Usuarios demo del piloto.
const USERS = [
  { email: "dueno@ensoulve.local",  password: seedPassword, nombre: "Dueño Piloto",  rol: "dueno_admin" },
  { email: "cajero@ensoulve.local", password: seedPassword, nombre: "Cajero Piloto", rol: "cajero" },
];

async function findUserByEmail(email) {
  // Pagina hasta encontrar el correo (suficiente para el piloto).
  for (let page = 1; page <= 20; page++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw error;
    const found = data.users.find((u) => u.email === email);
    if (found) return found;
    if (data.users.length < 200) break;
  }
  return null;
}

let ok = 0;
for (const u of USERS) {
  const appMeta = { tenant_id: TENANT_ID, rol: u.rol };
  let userId;

  const { data: created, error } = await admin.auth.admin.createUser({
    email: u.email,
    password: u.password,
    email_confirm: true,
    app_metadata: appMeta,
  });

  if (error) {
    const existing = await findUserByEmail(u.email);
    if (!existing) {
      console.error(`✗ ${u.email}: ${error.message}`);
      continue;
    }
    userId = existing.id;
    await admin.auth.admin.updateUserById(userId, {
      password: u.password,
      email_confirm: true,
      app_metadata: appMeta,
    });
  } else {
    userId = created.user.id;
  }

  // perfil (1:1 con auth.users)
  const { error: ePerfil } = await admin
    .from("perfil")
    .upsert({ id: userId, tenant_id: TENANT_ID, nombre: u.nombre }, { onConflict: "id" });
  if (ePerfil) { console.error(`✗ perfil ${u.email}: ${ePerfil.message}`); continue; }

  // rol -> usuario_rol
  const { data: rol, error: eRol } = await admin
    .from("rol").select("id").eq("tenant_id", TENANT_ID).eq("clave", u.rol).single();
  if (eRol || !rol) { console.error(`✗ rol '${u.rol}' no encontrado (¿aplicaste el seed?)`); continue; }

  const { error: eUR } = await admin
    .from("usuario_rol")
    .upsert({ tenant_id: TENANT_ID, perfil_id: userId, rol_id: rol.id }, { onConflict: "perfil_id,rol_id" });
  if (eUR) { console.error(`✗ usuario_rol ${u.email}: ${eUR.message}`); continue; }

  console.log(`✓ ${u.email}  (${u.rol})`);
  ok++;
}

console.log(`\nListo: ${ok}/${USERS.length} usuario(s) sembrado(s).`);
process.exit(ok === USERS.length ? 0 : 1);
