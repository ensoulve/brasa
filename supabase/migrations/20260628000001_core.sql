-- ============================================================================
-- ENSOULVE Brasa — Núcleo multi-tenant (Sprint 1 · E0)
-- Modelo_de_Datos §0-1 y §12. Todo lleva tenant_id; el aislamiento por RLS va
-- en 20260628000002_rls.sql. Idempotente (se puede re-aplicar sin daño).
-- ============================================================================

-- Familias de negocio (los verticales de la plataforma).
do $$ begin
  create type public.familia_negocio as enum ('restaurante', 'comercio', 'servicios');
exception when duplicate_object then null; end $$;

-- updated_at automático.
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- --------------------------------------------------------------------------
-- tenant (el negocio: tienda, restaurante, ...)
-- --------------------------------------------------------------------------
create table if not exists public.tenant (
  id                 uuid primary key default gen_random_uuid(),
  nombre             text not null,
  rfc                text,
  tipo_negocio       text not null,                       -- giro: 'abarrotes', 'forrajes', ...
  familia            public.familia_negocio not null,     -- vertical
  modulos_activos    jsonb not null default '{}'::jsonb,  -- flags de módulos por giro
  plan               text not null default 'basico',
  estado_suscripcion text not null default 'piloto',
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);
create or replace trigger trg_tenant_updated before update on public.tenant
  for each row execute function public.set_updated_at();

-- --------------------------------------------------------------------------
-- sucursal
-- --------------------------------------------------------------------------
create table if not exists public.sucursal (
  id           uuid primary key default gen_random_uuid(),
  tenant_id    uuid not null references public.tenant(id) on delete cascade,
  nombre       text not null,
  direccion    text,
  telefono     text,
  zona_horaria text not null default 'America/Mazatlan',
  activo       boolean not null default true,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index if not exists idx_sucursal_tenant on public.sucursal (tenant_id);
create or replace trigger trg_sucursal_updated before update on public.sucursal
  for each row execute function public.set_updated_at();

-- --------------------------------------------------------------------------
-- rol (por tenant) — cajero, dueño-admin. Matriz rol×permiso: futuro (Modelo §2).
-- --------------------------------------------------------------------------
create table if not exists public.rol (
  id         uuid primary key default gen_random_uuid(),
  tenant_id  uuid not null references public.tenant(id) on delete cascade,
  clave      text not null,    -- 'cajero' | 'dueno_admin'
  nombre     text not null,
  created_at timestamptz not null default now(),
  unique (tenant_id, clave)
);
create index if not exists idx_rol_tenant on public.rol (tenant_id);

-- --------------------------------------------------------------------------
-- perfil — 1:1 con auth.users; liga al usuario con su tenant.
-- --------------------------------------------------------------------------
create table if not exists public.perfil (
  id         uuid primary key references auth.users (id) on delete cascade,
  tenant_id  uuid not null references public.tenant (id) on delete cascade,
  nombre     text not null,
  activo     boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_perfil_tenant on public.perfil (tenant_id);
create or replace trigger trg_perfil_updated before update on public.perfil
  for each row execute function public.set_updated_at();

-- --------------------------------------------------------------------------
-- usuario_rol — N:N perfil×rol (dentro del tenant).
-- --------------------------------------------------------------------------
create table if not exists public.usuario_rol (
  id         uuid primary key default gen_random_uuid(),
  tenant_id  uuid not null references public.tenant (id) on delete cascade,
  perfil_id  uuid not null references public.perfil (id) on delete cascade,
  rol_id     uuid not null references public.rol (id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (perfil_id, rol_id)
);
create index if not exists idx_usuario_rol_tenant on public.usuario_rol (tenant_id);
create index if not exists idx_usuario_rol_perfil on public.usuario_rol (perfil_id);
