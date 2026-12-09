# Setup y Despliegue — la app (estado real construido)

*Runbook técnico del **Sprint 1 (Cimientos)**. Fecha: 29 de junio de 2026.*
**Para qué:** documentar **qué se construyó y cómo se opera** el POS, para que cualquiera (Cowork, Code o Abraham) lo levante, despliegue y mantenga sin reconstruir el contexto. La app **es la raíz del repo**; esta doc vive en `docs/`.

> En vivo: **https://brasa.ensoulve.com** (dominio propio en Cloudflare Workers; también accesible en `https://ensoulve-brasa.ensoulve.workers.dev`) · Repo: **github.com/ensoulve/brasa** · Estado: [../_meta/ESTADO_DEL_PROYECTO.md](../_meta/ESTADO_DEL_PROYECTO.md).

---

## 1. Stack y estructura

| Capa | Qué se usó |
|---|---|
| Framework | Next.js 16 (App Router) · React 19 · TypeScript |
| UI | Tailwind v4 + shadcn/ui (Base UI) · tokens "brasa" claro/oscuro · iconos Lucide |
| Tema | `next-themes` — claro por defecto, por dispositivo, sin FOUC |
| Datos | Supabase (Postgres + Auth + RLS) — plan **Free** en el piloto |
| Hosting | Cloudflare Workers vía **OpenNext** (`@opennextjs/cloudflare`) |
| CI/CD | GitHub Actions (`.github/workflows/deploy.yml`) |

```
raíz/
├─ src/
│  ├─ app/                 # rutas: /login, (app)/cobro, (app)/configuracion
│  ├─ components/          # app-shell, theme-provider, theme-toggle, ui/ (shadcn)
│  ├─ lib/supabase/        # client.ts, server.ts, middleware.ts
│  ├─ lib/auth/            # dal.ts (sesión+tenant+roles), actions.ts (logout)
│  └─ middleware.ts        # guardia de rutas + refresh de sesión (Edge)
├─ supabase/
│  ├─ migrations/          # 0001_core, 0002_rls, 0003_seed_comercio
│  └─ tests/rls_isolation.sql
├─ scripts/                # db-push.mjs, run-rls-test.mjs, seed-users.mjs
├─ open-next.config.ts · wrangler.jsonc · .github/workflows/deploy.yml
└─ docs/                   # toda la documentación
```

---

## 2. Variables de entorno

Copia `.env.example` → `.env.local` (gitignored). Valores en Supabase → *Project Settings*.

| Variable | Para qué | Dónde |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | URL del proyecto | API (público) |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | llave cliente (`sb_publishable_…`) | API Keys (público por diseño) |
| `SUPABASE_SECRET_KEY` | seed de usuarios (`sb_secret_…`) | API Keys → Secret (**secreto**) |
| `SUPABASE_DB_URL` | `db:push` / `db:test` (conexión Postgres) | Database → Connection string (**secreto**) |

> **Llaves nuevas de Supabase:** usamos `publishable`/`secret` (no las legacy `anon`/`service_role`). El seed acepta `SUPABASE_SERVICE_ROLE_KEY` como alias.

---

## 3. Desarrollo local

```bash
npm install
npm run dev        # http://localhost:3001  (lee .env.local) — ver nota de puerto abajo
npm run lint
npm run build      # build de Next
npm run preview    # build OpenNext + wrangler dev (preview de Cloudflare, puerto 8787)
```

**Dev server desde Claude Code (`.claude/launch.json`):** el repo incluye `.claude/launch.json` con la configuración de los servidores de desarrollo. Claude Code puede arrancarlos automáticamente con `preview_start`. Puerto configurado en **3001** (3000 suele estar ocupado en entornos con múltiples sesiones de Claude).

```json
{
  "configurations": [
    { "name": "Next.js dev",            "runtimeExecutable": "npm", "runtimeArgs": ["run","dev"], "port": 3001, "autoPort": false },
    { "name": "Cloudflare preview",     "runtimeExecutable": "npm", "runtimeArgs": ["run","preview"], "port": 8787 }
  ]
}
```

---

## 4. Base de datos (migraciones · prueba RLS · seed)

Con `.env.local` lleno (los scripts lo cargan con `--env-file-if-exists`):

```bash
npm run db:push    # aplica supabase/migrations/*.sql en orden (idempotente)
npm run db:test    # prueba de aislamiento RLS multi-tenant (debe salir en verde)
npm run db:seed    # crea los usuarios del piloto en Supabase Auth
```

**Diseño RLS (resumen):** cada tabla lleva `tenant_id`; el `tenant_id` del usuario viaja en el JWT (`app_metadata.tenant_id`) y se lee con `public.current_tenant_id()`. Las policies filtran `using (tenant_id = current_tenant_id())`; la escritura sensible exige rol vía `public.has_rol('dueno_admin')`. La prueba `rls_isolation.sql` crea 2 tenants y verifica que uno **no** ve datos del otro (hace `ROLLBACK`, no deja basura).

**Conexión:** la conexión **directa** (`db.<ref>.supabase.co:5432`) requiere IPv6; si no tienes, usa el **Session pooler** (IPv4, 5432) del dashboard.

**Alta de una tienda nueva** (`scripts/crear-tienda.mjs`, 9-dic-2026): crea tenant + sucursal + roles + usuarios en un tenant limpio, copiando los módulos de la tienda piloto. Sin `--aplicar` solo muestra el plan; con `--aplicar --credenciales <archivo fuera del repo>` crea lo que falte y anota ahí las contraseñas iniciales (nunca las imprime). Se puede correr dos veces sin pisar nada. Ver el encabezado del script para el formato de `tienda.json` (no se commitea).

**Usuarios demo (cámbialos):**

| Email | Contraseña | Rol |
|---|---|---|
| `dueno@ensoulve.local` | `BrasaPiloto#2026` | dueño-admin (ve Cobro + Configuración) |
| `cajero@ensoulve.local` | `BrasaPiloto#2026` | cajero (solo Cobro) |

---

## 5. Despliegue

**Automático (lo normal):** `git push` a `main` → GitHub Actions corre `npm run deploy` (build OpenNext + `wrangler deploy`).

**Manual (desde local):**
```bash
CLOUDFLARE_API_TOKEN=… CLOUDFLARE_ACCOUNT_ID=… npm run deploy
```

**Secrets requeridos en GitHub** (*Settings → Secrets and variables → Actions*):
`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`.

- Cuenta Cloudflare del piloto: **ensoulve@gmail.com** · Worker: `ensoulve-brasa`.
- Proyecto Supabase del piloto: ref `nznwthlsiemerdrmwfxg` (Free).

---

## 6. Decisiones técnicas (no revertir)

- **Middleware = `middleware.ts` (Edge), NO `proxy.ts`.** Next 16 renombró el middleware a `proxy.ts` (runtime Node), pero **OpenNext/Cloudflare solo soporta middleware Edge**. La advertencia de deprecación de `middleware` es **esperada e intencional**. Ver `AGENTS.md`.
- **Llaves Supabase `publishable`/`secret`** (no `anon`/`service_role` legacy).
- **`cookies()` es async** en Next 16 (se usa `await cookies()`).
- **`@opennextjs/cloudflare` soporta Next 16.2.9** (no hubo conflicto de versión).
- **Tailwind v4 + shadcn (Base UI):** los triggers usan `render`/`className`, no `asChild`.

---

## 7. Seguridad y mantenimiento

- **Rotar secretos** que pasaron por chat al provisionar (API token de Cloudflare, contraseña de la BD, secret key de Supabase). La publishable key no es secreta.
- **Respaldo offsite** (`pg_dump` horario a R2) y observabilidad: **Sprint 7** (Respaldos operativos; ver [Respaldos_y_Restauracion.md](Respaldos_y_Restauracion.md)).
- **Subir a Supabase Pro + PITR** al 2º cliente de paga o al prometer RPO ≤ 5 min (ver [Decision_Tecnica_Base_de_Datos.md](Decision_Tecnica_Base_de_Datos.md)).

---

## Documentos relacionados
[Arquitectura_Tecnica.md](Arquitectura_Tecnica.md) · [Modelo_de_Datos.md](Modelo_de_Datos.md) · [Decision_Tecnica_Base_de_Datos.md](Decision_Tecnica_Base_de_Datos.md) · [../06-entrega/Backlog_Piloto_Comercio.md](../06-entrega/Backlog_Piloto_Comercio.md) · [../_meta/ESTADO_DEL_PROYECTO.md](../_meta/ESTADO_DEL_PROYECTO.md)
