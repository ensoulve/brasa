-- ============================================================================
-- ENSOULVE Brasa — Huella de permisos ("el candado") del schema public.
--
-- Saca, en texto ordenado y estable, todo lo que forma el candado del dinero:
--   * privilegios por tabla/vista/secuencia y POR COLUMNA (producto.existencia
--     va candada por columna), para cada rol;
--   * EXECUTE de cada función, SECURITY DEFINER y su search_path;
--   * RLS activado/forzado y cada política (comando, roles, using, with check);
--   * privilegios del schema y privilegios por defecto del rol que restaura.
--
-- Se usa dos veces:
--   1) respaldo.yml la corre contra producción y la sube JUNTO al dump
--      (brasa_prod_<fecha>.permisos.txt).
--   2) restore-drill.sh la corre contra la base restaurada y compara: si hay
--      UNA línea distinta, el candado no sobrevivió y el drill falla.
--
--   psql "$URL" -X -q -t -A -v ON_ERROR_STOP=1 -f scripts/respaldo/permisos.sql
--
-- Los nombres de dueño/grantor se omiten a propósito: el dump va con
-- --no-owner, así que en la base restaurada el dueño es quien restaura.
-- ============================================================================
with
rel as (
  select c.oid, c.relname, c.relkind, c.relowner, c.relacl,
         c.relrowsecurity, c.relforcerowsecurity
  from pg_class c
  join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and c.relkind in ('r', 'p', 'v', 'm', 'S', 'f')
),
lineas as (
  -- Privilegios por relación (las que no tienen ACL explícita usan el default).
  select format('tabla|%s|%s|%s', r.relname,
                case a.grantee when 0 then 'PUBLIC' else pg_get_userbyid(a.grantee) end,
                string_agg(a.privilege_type || case when a.is_grantable then '*' else '' end, ',' order by a.privilege_type)) as l
  from rel r,
       lateral aclexplode(coalesce(r.relacl,
         acldefault(case when r.relkind = 'S' then 's'::"char" else 'r'::"char" end, r.relowner))) a
  where a.grantee <> r.relowner
  group by r.relname, a.grantee

  union all
  -- Privilegios por columna.
  select format('columna|%s.%s|%s|%s', r.relname, att.attname,
                case a.grantee when 0 then 'PUBLIC' else pg_get_userbyid(a.grantee) end,
                string_agg(a.privilege_type, ',' order by a.privilege_type))
  from rel r
  join pg_attribute att on att.attrelid = r.oid and att.attnum > 0 and not att.attisdropped
                         and att.attacl is not null,
       lateral aclexplode(att.attacl) a
  group by r.relname, att.attname, a.grantee

  union all
  -- RLS por tabla.
  select format('rls|%s|enable=%s|force=%s', r.relname, r.relrowsecurity, r.relforcerowsecurity)
  from rel r where r.relkind in ('r', 'p')

  union all
  -- Políticas.
  select format('politica|%s|%s|%s|%s|%s|using=%s|check=%s', p.tablename, p.policyname,
                p.permissive, p.cmd, array_to_string(p.roles, ','),
                coalesce(p.qual, '-'), coalesce(p.with_check, '-'))
  from pg_policies p where p.schemaname = 'public'

  union all
  -- Funciones: quién puede ejecutarlas.
  select format('funcion|%s|%s|%s', f.oid::regprocedure,
                case a.grantee when 0 then 'PUBLIC' else pg_get_userbyid(a.grantee) end,
                string_agg(a.privilege_type, ',' order by a.privilege_type))
  from pg_proc f
  join pg_namespace n on n.oid = f.pronamespace and n.nspname = 'public',
       lateral aclexplode(coalesce(f.proacl, acldefault('f', f.proowner))) a
  where a.grantee <> f.proowner
  group by f.oid, a.grantee

  union all
  -- Funciones: SECURITY DEFINER y search_path fijo.
  select format('funcion_def|%s|secdef=%s|config=%s', f.oid::regprocedure, f.prosecdef,
                coalesce(array_to_string(f.proconfig, ';'), '-'))
  from pg_proc f
  join pg_namespace n on n.oid = f.pronamespace and n.nspname = 'public'

  union all
  -- Schemas.
  select format('schema|%s|%s|%s', n.nspname,
                case a.grantee when 0 then 'PUBLIC' else pg_get_userbyid(a.grantee) end,
                string_agg(a.privilege_type, ',' order by a.privilege_type))
  from pg_namespace n,
       lateral aclexplode(coalesce(n.nspacl, acldefault('n', n.nspowner))) a
  where n.nspname in ('public', 'brasa_migraciones') and a.grantee <> n.nspowner
  group by n.nspname, a.grantee

  union all
  -- Privilegios por defecto del rol que crea las tablas (el que restaura).
  -- Las tablas nuevas nacen con esto; ver 20260703000003_default_acl_lock.sql.
  select format('default|%s|%s|%s', d.defaclobjtype,
                case a.grantee when 0 then 'PUBLIC' else pg_get_userbyid(a.grantee) end,
                string_agg(a.privilege_type, ',' order by a.privilege_type))
  from pg_default_acl d
  join pg_namespace n on n.oid = d.defaclnamespace and n.nspname = 'public',
       lateral aclexplode(d.defaclacl) a
  where d.defaclrole = (select oid from pg_roles where rolname = current_user)
  group by d.defaclobjtype, a.grantee
)
select l from lineas order by l collate "C";
