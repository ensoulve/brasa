-- ============================================================================
-- ENSOULVE Brasa — Sesión ligada al JWT y bajas de empleados que sí bloquean
-- (auditoría 9-dic-2026, hallazgos A7 y M3).
--
-- A7: la app sacaba el id del usuario de un header (x-user-id) que solo el
-- middleware limpia; si el middleware no corría, un cajero con sesión podía
-- mandar el id del dueño y pasar los candados de la app. Ahora la app pide su
-- sesión a mi_sesion(), que toma la identidad de auth.uid(): el JWT que
-- PostgREST ya verificó con las llaves del proyecto. No hay header que
-- falsificar ni un viaje de red extra (sustituye a la consulta de perfil que
-- ya se hacía).
--
-- M3: perfil.activo no se revisaba en ningún lado y cada usuario podía
-- editarlo en su propia fila (reactivarse solo). Ahora un usuario dado de
-- baja (activo = false):
--   * no tiene roles (has_rol -> false): ninguna RPC con candado de rol pasa;
--   * no lee ni escribe NINGUNA tabla de public por PostgREST (policy
--     RESTRICTIVA usuario_activo en cada tabla con RLS);
--   * no escribe nada ni a través de las RPC sin candado de rol (crear_venta,
--     registrar_abono, registrar_compra…): trigger por sentencia en cada tabla;
--   * no puede volver a activarse: su propia fila solo deja editar `nombre`.
-- Solo el dueño-admin da de baja o reactiva, con cambiar_activo_usuario(),
-- que además revoca el PIN local de quien se da de baja.
-- ============================================================================

-- ¿El usuario de este JWT es un miembro ACTIVO de la tienda de este JWT?
-- SECURITY DEFINER: lee perfil sin pasar por sus políticas (si no, la policy
-- restrictiva de perfil se llamaría a sí misma). Sin usuario en el JWT
-- (service_role, scripts) o sin perfil en esa tienda -> false.
create or replace function public.usuario_activo()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.perfil p
    where p.id = auth.uid()
      and p.tenant_id = public.current_tenant_id()
      and p.activo
  )
$$;

revoke execute on function public.usuario_activo() from public, anon;
grant execute on function public.usuario_activo() to authenticated;

-- has_rol: un usuario dado de baja no tiene ningún rol.
create or replace function public.has_rol(_clave text)
returns boolean
language sql
stable
as $$
  select public.usuario_activo() and exists (
    select 1
    from public.usuario_rol ur
    join public.rol r on r.id = ur.rol_id
    where ur.perfil_id = auth.uid()
      and ur.tenant_id = public.current_tenant_id()
      and r.clave = _clave
  )
$$;

-- Trigger por sentencia: escribir cualquier tabla de public exige usuario
-- activo cuando la escritura viene de un usuario de la app (auth.uid() no
-- nulo). Cubre también las RPC SECURITY DEFINER, que saltan RLS. Las
-- migraciones, scripts y service_role (sin usuario en el JWT) no se ven
-- afectados.
create or replace function public.exigir_usuario_activo()
returns trigger
language plpgsql
as $$
begin
  if auth.uid() is not null and not public.usuario_activo() then
    raise exception 'Tu usuario está dado de baja en esta tienda.'
      using errcode = 'insufficient_privilege';
  end if;
  return null;
end;
$$;

revoke execute on function public.exigir_usuario_activo() from public, anon, authenticated;

-- En TODA tabla de public con RLS: policy restrictiva (se suma con AND a las
-- permisivas; con `(select …)` se evalúa una vez por consulta, no por fila) y
-- el trigger de escritura. db:test verifica que ninguna tabla se quede sin
-- ellos, así que una tabla nueva debe llevar los dos.
do $$
declare t text;
begin
  for t in
    select c.relname
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind = 'r' and c.relrowsecurity
  loop
    execute format('drop policy if exists usuario_activo on public.%I', t);
    execute format(
      'create policy usuario_activo on public.%I as restrictive for all to authenticated '
      'using ((select public.usuario_activo())) with check ((select public.usuario_activo()))',
      t);
    execute format('drop trigger if exists trg_exigir_usuario_activo on public.%I', t);
    execute format(
      'create trigger trg_exigir_usuario_activo before insert or update or delete on public.%I '
      'for each statement execute function public.exigir_usuario_activo()',
      t);
  end loop;
end $$;

-- Cada quien edita solo su nombre (antes también `activo`: se reactivaba solo).
revoke update on public.perfil from authenticated;
grant update (nombre) on public.perfil to authenticated;

-- Quien está dado de baja no puede reactivar su PIN local.
create or replace function public.limpiar_revocacion_pin_propio()
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'Sin sesión.';
  end if;
  if not public.usuario_activo() then
    raise exception 'Tu usuario está dado de baja en esta tienda.'
      using errcode = 'insufficient_privilege';
  end if;

  update public.perfil
     set pin_revocado_en = null
   where id = auth.uid();
end;
$$;

-- --------------------------------------------------------------------------
-- cambiar_activo_usuario() — SOLO dueño-admin, dentro de SU tenant. No se
-- puede dar de baja a sí mismo (dejaría la tienda sin quien la administre).
-- Dar de baja también revoca su PIN local (deja de abrir la caja offline en
-- cuanto ese dispositivo sincronice).
-- --------------------------------------------------------------------------
create or replace function public.cambiar_activo_usuario(_usuario_id uuid, _activo boolean)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_tenant_id uuid := public.current_tenant_id();
begin
  if v_tenant_id is null then
    raise exception 'Sin tenant en la sesión.';
  end if;
  if not public.has_rol('dueno_admin') then
    raise exception 'Solo el dueño-admin puede dar de baja o reactivar usuarios.'
      using errcode = 'insufficient_privilege';
  end if;
  if _activo is null then
    raise exception 'Falta indicar si el usuario queda activo.';
  end if;
  if _usuario_id = auth.uid() and not _activo then
    raise exception 'No puedes darte de baja a ti mismo.';
  end if;

  update public.perfil
     set activo = _activo,
         pin_revocado_en = case when _activo then pin_revocado_en else now() end
   where id = _usuario_id and tenant_id = v_tenant_id;

  if not found then
    raise exception 'Usuario no encontrado en esta tienda.';
  end if;
end;
$$;

revoke execute on function public.cambiar_activo_usuario(uuid, boolean) from public, anon;
grant execute on function public.cambiar_activo_usuario(uuid, boolean) to authenticated;

-- --------------------------------------------------------------------------
-- mi_sesion() — perfil + tienda + roles del usuario de ESTE JWT, en una sola
-- llamada. La identidad sale de auth.uid() (JWT verificado por PostgREST),
-- nunca de un parámetro. Regresa también a un usuario dado de baja (con
-- activo = false) para que la app le explique por qué no entra; sus roles
-- salen vacíos. null si no hay perfil en el tenant del JWT.
-- --------------------------------------------------------------------------
create or replace function public.mi_sesion()
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'id', p.id,
    'nombre', p.nombre,
    'activo', p.activo,
    'email', auth.jwt() ->> 'email',
    'tenant', jsonb_build_object(
      'id', t.id,
      'nombre', t.nombre,
      'tipo_negocio', t.tipo_negocio,
      'familia', t.familia,
      'modulos_activos', t.modulos_activos
    ),
    'roles', case when p.activo then coalesce((
      select jsonb_agg(r.clave order by r.clave)
      from public.usuario_rol ur
      join public.rol r on r.id = ur.rol_id
      where ur.perfil_id = p.id and ur.tenant_id = p.tenant_id
    ), '[]'::jsonb) else '[]'::jsonb end
  )
  from public.perfil p
  join public.tenant t on t.id = p.tenant_id
  where p.id = auth.uid()
    and p.tenant_id = public.current_tenant_id()
$$;

revoke execute on function public.mi_sesion() from public, anon;
grant execute on function public.mi_sesion() to authenticated;
