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
| CI/CD | Cloudflare Workers Builds, plan gratis (`scripts/ci/cloudflare-build.sh`); hasta el 18-dic-2026, GitHub Actions |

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
├─ open-next.config.ts · wrangler.jsonc · scripts/ci/cloudflare-build.sh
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
npm run db:push -- --estado   # muestra aplicadas/pendientes, sin escribir nada
npm run db:push               # aplica SOLO las migraciones pendientes
npm run db:test               # candado RLS en una base desechable (NO toca la real)
npm run db:test:remoto        # el mismo candado contra la base de .env.local
npm run db:seed               # crea los usuarios del piloto en Supabase Auth
```

**`db:push` lleva registro (desde el 9-dic-2026).** Cada migración aplicada queda en `brasa_migraciones.aplicada` con la huella sha256 del archivo. `db:push` corre solo lo pendiente, en una transacción con candado de concurrencia, y **truena** si una migración ya aplicada cambió en disco (el cambio va en una migración nueva, nunca editando una aplicada) o si una pendiente queda antes de la última aplicada (`--permitir-desorden` para confirmarlo). Una base con esquema pero sin registro se marca una sola vez con `npm run db:push -- --marcar-hasta <última aplicada>.sql`. El piloto ya tiene su registro.

**`db:test` usa una base desechable.** `scripts/db-local.mjs` crea `brasa_prueba` en un Postgres local (`LOCAL_DB_URL`; se niega si apunta a Supabase), le pone un shim con los roles, `auth.uid()`/`auth.jwt()` y los privilegios por defecto de Supabase, aplica todas las migraciones con el mismo `db-push.mjs` y corre `supabase/tests/rls_isolation.sql`. Usa `db:test:remoto` solo para confirmar el candado después de aplicar una migración en la base real.

**CI (desde el 18-dic-2026):** Cloudflare Workers Builds corre `scripts/ci/cloudflare-build.sh` en cada push a cualquier rama (y lo publica como check en el PR de GitHub): lint sin advertencias, `tsc`, `test:unit`, `go vet` + `go test` del agente, `db:test:embebida` (el mismo `db:test`, con un Postgres 17 desechable del paquete npm `embedded-postgres`, porque ahí no hay contenedores de servicio) y el build. Si algo truena no hay deploy. Los avisos de seguridad de dependencias llegan por **Dependabot alerts** de GitHub (gratis, no usa Actions) en vez de `dependencias.yml`. Hasta el 18-dic-2026 todo esto eran los workflows `ci.yml`, `deploy.yml` y `dependencias.yml` de GitHub Actions, que se borraron cuando GitHub dejó de correrlos por un cobro y Abraham decidió no pagar nada por ahora.

**Diseño RLS (resumen):** cada tabla lleva `tenant_id`; el `tenant_id` del usuario viaja en el JWT (`app_metadata.tenant_id`) y se lee con `public.current_tenant_id()`. Las policies filtran `using (tenant_id = current_tenant_id())`; la escritura sensible exige rol vía `public.has_rol('dueno_admin')`. La prueba `rls_isolation.sql` crea 2 tenants y verifica que uno **no** ve datos del otro (hace `ROLLBACK`, no deja basura).

**Conexión:** la conexión **directa** (`db.<ref>.supabase.co:5432`) requiere IPv6; si no tienes, usa el **Session pooler** (IPv4, 5432) del dashboard.

**Alta de tiendas y empleados (9-dic-2026):** nadie se crea a mano. ENSOULVE genera un código de tienda con `node --env-file-if-exists=.env.local scripts/codigo-alta.mjs --nota "para quién"` (`--listar` muestra el estado de los códigos). Con ese código, el dueño crea su cuenta y su tienda en `/registro`. Después él genera los códigos de sus empleados en Configuración → Equipo. Cada código sirve una vez; los de tienda vencen en 14 días y los de empleado en 7. Detalle en `AGENTS.md`.

**Usuarios demo (cámbialos):**

| Email | Contraseña | Rol |
|---|---|---|
| `dueno@ensoulve.local` | `BrasaPiloto#2026` | dueño-admin (ve Cobro + Configuración) |
| `cajero@ensoulve.local` | `BrasaPiloto#2026` | cajero (solo Cobro) |

---

## 5. Despliegue

**Automático (lo normal):** `git push` a `main` → Cloudflare Workers Builds (plan gratis: 3,000 minutos de build al mes, un build a la vez) corre `bash scripts/ci/cloudflare-build.sh` (verificaciones + binarios del agente + build OpenNext) y, si pasa, `npx opennextjs-cloudflare deploy`. En las otras ramas corre lo mismo y sube una versión de vista previa (`npx opennextjs-cloudflare upload`), sin tocar producción. Los cambios que solo tocan documentos no disparan build (rutas excluidas en la configuración).

**Configuración en Cloudflare** (Workers & Pages → `ensoulve-brasa` → Settings → Build), conectado al repo `ensoulve/brasa` con la app de GitHub de Cloudflare:

| Campo | Valor |
|---|---|
| Rama de producción | `main` |
| Build command | `bash scripts/ci/cloudflare-build.sh` |
| Deploy command | `npx opennextjs-cloudflare deploy` |
| Non-production branch deploy command | `npx opennextjs-cloudflare upload` |
| Build watch paths, excluir | `docs/*`, `*.md` |

Las variables `NEXT_PUBLIC_SUPABASE_URL` y `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` del build vienen de `.env.production` (en git: son públicas por diseño, van dentro del JS que baja cualquier navegador). Node: `.nvmrc` (22). Los `.exe` del agente los baja `scripts/agente/bajar-descargas.mjs` del bucket público de R2 `ensoulve-brasa-descargas` y `verificar-descargas.mjs` comprueba su sha256 (ver [Release_del_Agente.md](Release_del_Agente.md)).

**Migraciones:** el deploy NO aplica migraciones. Si un PR trae una, se aplica a la base real **antes** de mergear (`npm run db:push`, luego `npm run db:test:remoto`), siempre que la migración sea compatible con el código que está en producción; si no lo es, el PR lo dice y se coordina el orden.

**Manual (desde local):**
```bash
CLOUDFLARE_API_TOKEN=… CLOUDFLARE_ACCOUNT_ID=… npm run deploy
```

Ya no hay secrets de deploy en GitHub: Workers Builds usa su propio token de la cuenta. Los secrets viejos de Actions (`CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`, `NEXT_PUBLIC_*`, `SUPABASE_DB_URL`, `R2_*`) ya no los usa nada.

- Cuenta Cloudflare del piloto: **ensoulve@gmail.com** · Worker: `ensoulve-brasa`.
- Proyecto Supabase del piloto: ref `nznwthlsiemerdrmwfxg` (Free).

---

## 6. Decisiones técnicas (no revertir)

- **Middleware = `middleware.ts` (Edge), NO `proxy.ts`.** Next 16 renombró el middleware a `proxy.ts` (runtime Node), pero **OpenNext/Cloudflare solo soporta middleware Edge**. La advertencia de deprecación de `middleware` es **esperada e intencional**. Ver `AGENTS.md`.
- **Llaves Supabase `publishable`/`secret`** (no `anon`/`service_role` legacy).
- **`cookies()` es async** en Next 16 (se usa `await cookies()`).
- **Versiones vigentes: Next 16.5.1 + `@opennextjs/cloudflare` 1.20.20 + wrangler 4.172** (subidas el 9-dic-2026 por avisos de seguridad publicados). OpenNext 1.20.x exige `next >=16.4.5` y `wrangler ^4.148`: se suben juntos. Ver `AGENTS.md`.
- **Tailwind v4 + shadcn (Base UI):** los triggers usan `render`/`className`, no `asChild`.

---

## 7. Seguridad y mantenimiento

- **Rotar secretos** que pasaron por chat al provisionar (API token de Cloudflare, contraseña de la BD, secret key de Supabase). La publishable key no es secreta.
- **Respaldo offsite** (`pg_dump` cada 4 horas a R2, con permisos y huella del candado, más un simulacro de restauración mensual): ver [Respaldos_y_Restauracion.md](Respaldos_y_Restauracion.md).
- **Observabilidad** (9-dic-2026): Workers Logs del Worker (7 días; panel de Cloudflare → Workers → ensoulve-brasa → Logs), errores del navegador por `/api/errores`, latido de cada caja en el panel del dueño ("Cajas") y monitor externo de `/api/salud` en UptimeRobot (cada 5 min, alertas al correo de ENSOULVE).
- **Subir a Supabase Pro + PITR** al 2º cliente de paga o al prometer RPO ≤ 5 min (ver [Decision_Tecnica_Base_de_Datos.md](Decision_Tecnica_Base_de_Datos.md)).

---

## Documentos relacionados
[Arquitectura_Tecnica.md](Arquitectura_Tecnica.md) · [Modelo_de_Datos.md](Modelo_de_Datos.md) · [Decision_Tecnica_Base_de_Datos.md](Decision_Tecnica_Base_de_Datos.md) · [../06-entrega/Backlog_Piloto_Comercio.md](../06-entrega/Backlog_Piloto_Comercio.md) · [../_meta/ESTADO_DEL_PROYECTO.md](../_meta/ESTADO_DEL_PROYECTO.md)
