-- ============================================================================
-- ENSOULVE Brasa — Correr en la base DESTINO justo ANTES de cargar un respaldo.
--
-- Por qué: en Supabase, toda tabla nueva de `public` nace con INSERT/UPDATE/
-- DELETE para anon/authenticated (privilegios por defecto, ver
-- 20260703000003_default_acl_lock.sql). pg_dump guarda los permisos como
-- "GRANT lo que sí tiene", sin un REVOKE de lo que el destino regala al crear
-- la tabla. Resultado comprobado (9-dic-2026): aun con un dump que trae los
-- permisos, al restaurarlo sobre un proyecto Supabase nuevo `venta`, `pago`,
-- `turno`, `producto.existencia`… quedan ABIERTOS a escritura directa.
--
-- Este paso cierra esos privilegios por defecto para el rol que restaura, así
-- las tablas nacen cerradas y los GRANT del dump dejan el candado idéntico al
-- original. Al final del dump vienen los ALTER DEFAULT PRIVILEGES de la base
-- de origen, que restablecen los privilegios por defecto tal como estaban.
-- ============================================================================
do $$
declare r text;
begin
  foreach r in array array['anon', 'authenticated', 'service_role'] loop
    if exists (select 1 from pg_roles where rolname = r) then
      execute format('alter default privileges in schema public revoke all on tables from %I', r);
      execute format('alter default privileges in schema public revoke all on sequences from %I', r);
      execute format('alter default privileges in schema public revoke all on functions from %I', r);
    end if;
  end loop;
end $$;
