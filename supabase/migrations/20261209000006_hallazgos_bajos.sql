-- ============================================================================
-- Hallazgos bajos de la auditoría del 9-dic-2026: B1, B2 y B5, más TRUNCATE.
--
-- B1 · Las funciones de public conservaban EXECUTE para PUBLIC y anon (el
--      default de Postgres y el de Supabase). Hoy fallan sin tenant, pero un
--      usuario sin sesión no tiene por qué poder llamarlas. Se le quita a
--      PUBLIC y a anon en todas, y quien era `authenticated` conserva
--      exactamente lo que tenía (las funciones internas que ya le estaban
--      negadas, como los triggers o valor_en(), siguen negadas). Las futuras
--      nacen sin EXECUTE para PUBLIC ni anon.
-- B2 · current_tenant_id() aceptaba un tenant_id en la raíz del JWT además de
--      app_metadata. Solo app_metadata lo pone el servidor; la raíz no es de
--      confianza.
-- B5 · venta, venta_linea, pago y demás tablas de dinero/inventario aún tenían
--      INSERT/UPDATE/DELETE de antes del candado de privilegios por defecto.
--      RLS sin política ya lo bloqueaba; ahora también el GRANT (dos capas).
-- Además · TRUNCATE (y REFERENCES/TRIGGER) venían del "grant all" de Supabase
--      para anon y authenticated en casi todas las tablas. TRUNCATE no pasa por
--      RLS: borraría la tabla de TODAS las tiendas. PostgREST no lo expone,
--      pero no hay razón para tenerlo. anon tampoco escribe en ninguna tabla.
-- ============================================================================

-- ---- B2 ---------------------------------------------------------------------
create or replace function public.current_tenant_id()
returns uuid
language sql
stable
as $$
  select nullif(current_setting('request.jwt.claims', true)::jsonb -> 'app_metadata' ->> 'tenant_id', '')::uuid
$$;

-- ---- B5 y TRUNCATE ------------------------------------------------------------
do $$
declare
  t text;
  dinero constant text[] := array[
    'venta', 'venta_linea', 'pago', 'folio_contador', 'turno',
    'movimiento_inventario', 'movimiento_cuenta', 'movimiento_caja',
    'devolucion', 'devolucion_linea', 'compra', 'compra_linea',
    'cambio_precio', 'resolucion_offline'
  ];
begin
  -- Ninguna tabla de public: TRUNCATE/REFERENCES/TRIGGER para anon o
  -- authenticated, ni escritura para anon.
  for t in
    select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
     where n.nspname = 'public' and c.relkind in ('r', 'p', 'v', 'm', 'f')
  loop
    execute format('revoke truncate, references, trigger on public.%I from anon, authenticated', t);
    execute format('revoke insert, update, delete on public.%I from anon', t);
  end loop;

  -- Tablas de dinero/inventario: solo se escriben por sus RPC.
  foreach t in array dinero loop
    if to_regclass('public.' || t) is not null then
      execute format('revoke insert, update, delete on public.%I from anon, authenticated', t);
    end if;
  end loop;
end $$;

-- Tablas futuras: sin TRUNCATE/REFERENCES/TRIGGER (insert/update/delete ya
-- estaban cerrados por 20260703000003_default_acl_lock.sql).
alter default privileges in schema public
  revoke truncate, references, trigger on tables from authenticated, anon;

-- ---- B1 ---------------------------------------------------------------------
do $$
declare
  f record;
begin
  for f in
    select p.oid, p.oid::regprocedure as firma,
           has_function_privilege('authenticated', p.oid, 'execute') as tenia_authenticated
      from pg_proc p
      join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public'
       and pg_get_userbyid(p.proowner) = current_user
       -- las de una extensión son de la extensión
       and not exists (select 1 from pg_depend d
                        where d.classid = 'pg_proc'::regclass and d.objid = p.oid and d.deptype = 'e')
  loop
    execute format('revoke execute on function %s from public, anon', f.firma);
    -- Si authenticated la tenía solo por PUBLIC, se le devuelve explícita:
    -- este cambio no le quita nada a quien ya tenía sesión.
    if f.tenia_authenticated and not has_function_privilege('authenticated', f.oid, 'execute') then
      execute format('grant execute on function %s to authenticated', f.firma);
    end if;
  end loop;
end $$;

-- Funciones futuras: sin EXECUTE para PUBLIC (default de Postgres, global) ni
-- para anon (default de Supabase en public). authenticated y service_role lo
-- siguen recibiendo por el default de Supabase.
alter default privileges revoke execute on functions from public;
alter default privileges in schema public revoke execute on functions from anon;
