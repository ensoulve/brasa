-- ============================================================================
-- ENSOULVE Brasa — Lo mínimo de Supabase sobre un Postgres vacío (local o CI).
--
-- Lo usa scripts/db-local.mjs (npm run db:test) para armar una base de PRUEBAS
-- desechable: este archivo, luego TODAS las migraciones con el mismo db:push
-- de producción, luego supabase/tests/rls_isolation.sql. NUNCA se aplica a
-- Supabase (allá todo esto ya existe y lo administra la plataforma).
--
-- Reproduce, a propósito, lo que hace peligrosa una base de Supabase:
--   * los roles de la API (anon, authenticated, service_role);
--   * auth.uid()/auth.role()/auth.email()/auth.jwt() leyendo el JWT de
--     `request.jwt.claims`, igual que PostgREST (y como los simula la prueba);
--   * los PRIVILEGIOS POR DEFECTO de Supabase: toda tabla, secuencia y función
--     nueva de `public` nace con TODOS los permisos para anon/authenticated/
--     service_role. Por eso un candado que olvida su `revoke` explícito truena
--     aquí igual que en producción (lección de los Sprints 3 y 5, AGENTS.md).
-- Definiciones copiadas de supabase/postgres (init-scripts del schema auth).
-- ============================================================================

-- Roles de la API (son del clúster: pueden existir de una corrida anterior).
do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then
    create role anon nologin noinherit;
  end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then
    create role authenticated nologin noinherit;
  end if;
  if not exists (select 1 from pg_roles where rolname = 'service_role') then
    create role service_role nologin noinherit bypassrls;
  end if;
end $$;

-- Schema auth con lo que usan las migraciones y la prueba -------------------
create schema if not exists auth;

create table if not exists auth.users (
  id                 uuid primary key,
  email              text,
  -- Como en supabase/auth: nullables y sin default (un INSERT sin metadatos
  -- los deja en NULL, no en '{}').
  raw_app_meta_data  jsonb,
  raw_user_meta_data jsonb,
  banned_until       timestamptz,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);

-- Igual que supabase/auth (migración de identities): la identidad de cada
-- proveedor, con una copia de los metadatos del registro en identity_data.
create table if not exists auth.identities (
  provider_id     text not null,
  user_id         uuid not null references auth.users (id) on delete cascade,
  identity_data   jsonb not null,
  provider        text not null,
  last_sign_in_at timestamptz,
  created_at      timestamptz,
  updated_at      timestamptz,
  email           text generated always as (lower(identity_data ->> 'email')) stored,
  id              uuid not null default gen_random_uuid() primary key,
  constraint identities_provider_id_provider_unique unique (provider_id, provider)
);

create or replace function auth.uid() returns uuid
language sql stable as $$
  select coalesce(
    nullif(current_setting('request.jwt.claim.sub', true), ''),
    (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub')
  )::uuid
$$;

create or replace function auth.role() returns text
language sql stable as $$
  select coalesce(
    nullif(current_setting('request.jwt.claim.role', true), ''),
    (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role')
  )::text
$$;

create or replace function auth.email() returns text
language sql stable as $$
  select coalesce(
    nullif(current_setting('request.jwt.claim.email', true), ''),
    (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'email')
  )::text
$$;

create or replace function auth.jwt() returns jsonb
language sql stable as $$
  select coalesce(
    nullif(current_setting('request.jwt.claim', true), ''),
    nullif(current_setting('request.jwt.claims', true), '')
  )::jsonb
$$;

grant usage on schema auth to anon, authenticated, service_role;
grant execute on all functions in schema auth to anon, authenticated, service_role;

-- Schema public como lo deja Supabase -----------------------------------------
grant usage on schema public to anon, authenticated, service_role;

-- Los privilegios por defecto de Supabase para el rol que crea las tablas
-- (`postgres`, el mismo con el que corre db:push). La migración
-- 20260703000003_default_acl_lock.sql cierra después la escritura de tablas
-- para anon/authenticated; la prueba lo comprueba con una tabla nueva.
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
