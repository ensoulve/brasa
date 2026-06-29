-- ============================================================================
-- ENSOULVE Brasa — RLS multi-tenant (Sprint 1 · E0)
-- Cada usuario solo ve datos de SU tenant. El tenant_id viaja en el JWT
-- (app_metadata.tenant_id) y se lee con current_tenant_id().
-- Prueba de aislamiento: supabase/tests/rls_isolation.sql  (npm run db:test)
-- ============================================================================

-- tenant_id del usuario autenticado, desde el claim del JWT.
create or replace function public.current_tenant_id()
returns uuid
language sql
stable
as $$
  select nullif(
    coalesce(
      current_setting('request.jwt.claims', true)::jsonb -> 'app_metadata' ->> 'tenant_id',
      current_setting('request.jwt.claims', true)::jsonb ->> 'tenant_id'
    ),
    ''
  )::uuid
$$;

-- ¿el usuario autenticado tiene cierto rol (clave) en su tenant?
create or replace function public.has_rol(_clave text)
returns boolean
language sql
stable
as $$
  select exists (
    select 1
    from public.usuario_rol ur
    join public.rol r on r.id = ur.rol_id
    where ur.perfil_id = auth.uid()
      and ur.tenant_id = public.current_tenant_id()
      and r.clave = _clave
  )
$$;

-- Permisos base para los roles de Supabase. RLS hace el filtrado fino por fila.
grant usage on schema public to anon, authenticated;
grant select on public.tenant, public.sucursal, public.rol, public.perfil, public.usuario_rol to authenticated;
grant insert, update, delete on public.sucursal, public.perfil, public.usuario_rol to authenticated;

-- Habilitar RLS en todo el núcleo.
alter table public.tenant      enable row level security;
alter table public.sucursal    enable row level security;
alter table public.rol         enable row level security;
alter table public.perfil      enable row level security;
alter table public.usuario_rol enable row level security;

-- tenant: el usuario ve solo SU tenant; el dueño-admin lo actualiza.
drop policy if exists tenant_select on public.tenant;
create policy tenant_select on public.tenant
  for select to authenticated
  using (id = public.current_tenant_id());

drop policy if exists tenant_update on public.tenant;
create policy tenant_update on public.tenant
  for update to authenticated
  using (id = public.current_tenant_id() and public.has_rol('dueno_admin'))
  with check (id = public.current_tenant_id());

-- sucursal: lectura para todo el tenant; escritura solo dueño-admin.
drop policy if exists sucursal_select on public.sucursal;
create policy sucursal_select on public.sucursal
  for select to authenticated
  using (tenant_id = public.current_tenant_id());

drop policy if exists sucursal_write on public.sucursal;
create policy sucursal_write on public.sucursal
  for all to authenticated
  using (tenant_id = public.current_tenant_id() and public.has_rol('dueno_admin'))
  with check (tenant_id = public.current_tenant_id() and public.has_rol('dueno_admin'));

-- rol: lectura del catálogo de roles del tenant.
drop policy if exists rol_select on public.rol;
create policy rol_select on public.rol
  for select to authenticated
  using (tenant_id = public.current_tenant_id());

-- perfil: ver a la gente del tenant; cada quien edita su propio perfil.
drop policy if exists perfil_select on public.perfil;
create policy perfil_select on public.perfil
  for select to authenticated
  using (tenant_id = public.current_tenant_id());

drop policy if exists perfil_update_own on public.perfil;
create policy perfil_update_own on public.perfil
  for update to authenticated
  using (id = auth.uid())
  with check (id = auth.uid() and tenant_id = public.current_tenant_id());

-- usuario_rol: lectura dentro del tenant.
drop policy if exists usuario_rol_select on public.usuario_rol;
create policy usuario_rol_select on public.usuario_rol
  for select to authenticated
  using (tenant_id = public.current_tenant_id());
