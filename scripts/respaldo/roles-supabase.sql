-- ============================================================================
-- Roles de Supabase sobre un Postgres 17 VACÍO, para el simulacro de
-- restauración sin Docker (scripts/respaldo/simulacro.mjs).
--
-- pg_dump no guarda roles (son del clúster), pero el dump de Supabase da
-- permisos a ellos: sin estos roles, cada GRANT a anon/authenticated/
-- service_role truena y la huella del candado sale distinta. Los atributos son
-- los de supabase/postgres (init-scripts/00-schema.sql y roles.sql). Ninguno
-- puede iniciar sesión: la base del simulacro es desechable y solo la usa
-- `postgres` (superusuario local).
-- ============================================================================
do $$
declare
  r record;
begin
  for r in
    select * from (values
      ('anon', 'nologin noinherit'),
      ('authenticated', 'nologin noinherit'),
      ('service_role', 'nologin noinherit bypassrls'),
      ('authenticator', 'nologin noinherit'),
      ('dashboard_user', 'nologin createdb createrole replication'),
      ('supabase_admin', 'nologin createdb createrole replication bypassrls'),
      ('supabase_auth_admin', 'nologin noinherit createrole'),
      ('supabase_storage_admin', 'nologin noinherit createrole'),
      ('supabase_functions_admin', 'nologin noinherit createrole'),
      ('supabase_realtime_admin', 'nologin noinherit'),
      ('supabase_replication_admin', 'nologin replication'),
      ('supabase_read_only_user', 'nologin bypassrls'),
      ('pgbouncer', 'nologin')
    ) as t(nombre, atributos)
  loop
    if not exists (select 1 from pg_roles where rolname = r.nombre) then
      execute format('create role %I %s', r.nombre, r.atributos);
    end if;
  end loop;
end $$;

grant anon, authenticated, service_role to authenticator;
grant anon, authenticated, service_role to postgres;
