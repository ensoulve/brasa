-- ============================================================================
-- ENSOULVE Brasa — Latido de cada caja: qué tiene sin subir y cuándo habló
-- por última vez (plan de lanzamiento, Fase 1: observabilidad; 9-dic-2026).
--
-- Por qué: con el modo offline, una venta puede quedarse en la caja (cola
-- local) horas o días sin que nadie lo note. El dueño solo lo veía si estaba
-- frente a esa computadora. Ahora cada caja con sesión reporta, cada pocos
-- minutos y al terminar de sincronizar, un resumen de su cola: cuántas
-- operaciones tiene pendientes, cuántas con error, cuántas esperando a otra
-- persona y desde cuándo. El panel del dueño lo muestra, y una caja que dejó
-- de reportar también es una señal (sin internet o apagada).
--
-- Solo es un resumen: no viajan ventas ni montos. Lo escribe una sola RPC
-- (`registrar_latido_caja`), que fija tienda, usuario y hora del lado del
-- servidor; solo el dueño lo lee. Tope de 20 cajas por tienda: un dispositivo
-- nuevo por encima de eso reemplaza al que lleva más tiempo sin reportar.
-- ============================================================================

create table if not exists public.latido_caja (
  tenant_id      uuid not null references public.tenant(id) on delete cascade,
  dispositivo_id uuid not null,  -- lo genera el navegador y lo guarda en localStorage
  usuario_id     uuid references public.perfil(id) on delete set null,
  descripcion    text check (descripcion is null or char_length(descripcion) <= 80),
  pendientes     integer not null default 0 check (pendientes >= 0),
  con_error      integer not null default 0 check (con_error >= 0),
  en_espera      integer not null default 0 check (en_espera >= 0),
  mas_viejo_en   timestamptz,    -- la operación sin subir más antigua
  version_app    text check (version_app is null or char_length(version_app) <= 40),
  ultimo_latido  timestamptz not null default now(),
  primary key (tenant_id, dispositivo_id)
);

alter table public.latido_caja enable row level security;
revoke all on public.latido_caja from anon, authenticated;
grant select on public.latido_caja to authenticated;
drop policy if exists latido_caja_select on public.latido_caja;
create policy latido_caja_select on public.latido_caja for select to authenticated
  using (tenant_id = public.current_tenant_id() and public.has_rol('dueno_admin'));
drop policy if exists usuario_activo on public.latido_caja;
create policy usuario_activo on public.latido_caja as restrictive for all to authenticated
  using ((select public.usuario_activo())) with check ((select public.usuario_activo()));
drop trigger if exists trg_exigir_usuario_activo on public.latido_caja;
create trigger trg_exigir_usuario_activo
  before insert or update or delete on public.latido_caja
  for each statement execute function public.exigir_usuario_activo();

create or replace function public.registrar_latido_caja(
  _dispositivo_id uuid,
  _pendientes     integer,
  _con_error      integer,
  _en_espera      integer,
  _mas_viejo_en   timestamptz default null,
  _descripcion    text default null,
  _version_app    text default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_tenant uuid := public.current_tenant_id();
  v_ya     boolean;
begin
  if v_tenant is null or auth.uid() is null then
    raise exception 'Sin sesión.' using errcode = 'insufficient_privilege';
  end if;
  if _dispositivo_id is null then
    raise exception 'Falta el identificador de la caja.';
  end if;

  select exists (select 1 from public.latido_caja
                  where tenant_id = v_tenant and dispositivo_id = _dispositivo_id)
    into v_ya;
  if not v_ya and (select count(*) from public.latido_caja where tenant_id = v_tenant) >= 20 then
    delete from public.latido_caja
     where (tenant_id, dispositivo_id) = (
       select tenant_id, dispositivo_id from public.latido_caja
        where tenant_id = v_tenant
        order by ultimo_latido asc
        limit 1);
  end if;

  insert into public.latido_caja
    (tenant_id, dispositivo_id, usuario_id, descripcion, pendientes, con_error, en_espera,
     mas_viejo_en, version_app, ultimo_latido)
  values
    (v_tenant, _dispositivo_id, auth.uid(), left(nullif(btrim(_descripcion), ''), 80),
     greatest(coalesce(_pendientes, 0), 0), greatest(coalesce(_con_error, 0), 0),
     greatest(coalesce(_en_espera, 0), 0), least(_mas_viejo_en, clock_timestamp()),
     left(nullif(btrim(_version_app), ''), 40), clock_timestamp())
  -- clock_timestamp(), no now(): la hora real de ESTE latido, aunque varios
  -- caigan en la misma transacción (el tope saca al de hora más vieja).
  on conflict (tenant_id, dispositivo_id) do update
     set usuario_id    = excluded.usuario_id,
         descripcion   = excluded.descripcion,
         pendientes    = excluded.pendientes,
         con_error     = excluded.con_error,
         en_espera     = excluded.en_espera,
         mas_viejo_en  = excluded.mas_viejo_en,
         version_app   = excluded.version_app,
         ultimo_latido = excluded.ultimo_latido;
end;
$$;
revoke execute on function public.registrar_latido_caja(uuid, integer, integer, integer, timestamptz, text, text) from public, anon;
grant execute on function public.registrar_latido_caja(uuid, integer, integer, integer, timestamptz, text, text) to authenticated;
