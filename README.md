# ENSOULVE Brasa

Plataforma de **punto de venta en la nube** multi-giro. Este repositorio **es la
app** (el POS). El primer vertical en construcción es **Comercio** (piloto: la
tienda de abarrotes del papá de Abraham).

> Documentación completa en **[`docs/`](docs/)** — empieza por
> [`docs/_meta/ESTADO_DEL_PROYECTO.md`](docs/_meta/ESTADO_DEL_PROYECTO.md).

## Stack
- **Next.js 16** (App Router) · **React 19** · **TypeScript**
- **Tailwind v4 + shadcn/ui** sobre tokens "brasa" (tema claro/oscuro, WCAG AA)
- **Supabase** (Postgres + Auth + RLS) — multi-tenant
- **Cloudflare Workers** vía **OpenNext** (`@opennextjs/cloudflare`)

## Desarrollo
```bash
cp .env.example .env.local   # rellena con tu proyecto Supabase
npm install
npm run dev                  # http://localhost:3000
```

## Comandos
| Comando | Qué hace |
|---|---|
| `npm run dev` | Servidor de desarrollo |
| `npm run build` | Build de Next.js |
| `npm run preview` | Build OpenNext + `wrangler dev` (preview local de Cloudflare) |
| `npm run deploy` | Build OpenNext + deploy a Cloudflare Workers |
| `npm run db:push` | Aplica `supabase/migrations/*.sql` a `SUPABASE_DB_URL` |
| `npm run db:test` | Prueba de aislamiento RLS multi-tenant |
| `npm run db:seed` | Crea los usuarios del piloto (cajero / dueño-admin) |

## Base de datos
- Migraciones en [`supabase/migrations/`](supabase/migrations/) (núcleo → RLS → seed).
- Prueba de aislamiento RLS en [`supabase/tests/`](supabase/tests/).
- Multi-tenant: **todo lleva `tenant_id`**; el RLS lo aísla con
  `current_tenant_id()` (lee `app_metadata.tenant_id` del JWT).

## Despliegue (CI/CD)
Un push a `main` dispara [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml),
que construye con OpenNext y despliega a Cloudflare. Requiere estos **secrets** en
GitHub: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`,
`CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`.
