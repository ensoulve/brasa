-- ============================================================================
-- ENSOULVE Brasa — Idempotencia de abrir_turno()/cerrar_turno() (Sprint 20 · Parte A3)
--
-- El ciclo de turno pasa a ser encolable offline (mismo patrón que crear_venta,
-- ver 20260701000001_venta_idempotencia.sql): el cliente genera una clave la
-- primera vez que intenta abrir/cerrar, y la reenvía tal cual en cada
-- reintento. Sin esto, un reintento de "abrir turno" tras una reconexión a
-- medias chocaría con su PROPIO turno recién creado (el chequeo "ya hay un
-- turno abierto" lo rechazaría con un error de negocio, no un éxito
-- idempotente) — y un reintento de "cerrar turno" volvería a recalcular y
-- congelar el corte, o chocaría con "este turno ya está cerrado".
--
-- Dos columnas de idempotencia, no una: abrir y cerrar son dos EVENTOS
-- distintos sobre la MISMA fila de turno (a diferencia de venta, donde todo
-- el ciclo de vida es una sola inserción). Cada una con su propio índice único
-- parcial (mismo patrón que movimiento_caja.idempotencia).
--
-- También se agrega _creado_en/_cerrado_en (mismo motivo que crear_venta):
-- un turno abierto/cerrado offline debe conservar la hora REAL en que el
-- cajero lo hizo, no la hora en que el navegador logró reconectar y
-- sincronizar — si no, "apertura"/"cierre" saldrían con horas de horas (o
-- días) después de lo que realmente pasó en la tienda.
-- ============================================================================

alter table public.turno
  add column if not exists idempotencia         uuid,
  add column if not exists idempotencia_cierre   uuid;

create unique index if not exists idx_turno_tenant_idempotencia
  on public.turno (tenant_id, idempotencia) where idempotencia is not null;
create unique index if not exists idx_turno_tenant_idempotencia_cierre
  on public.turno (tenant_id, idempotencia_cierre) where idempotencia_cierre is not null;

-- La identidad de la función cambia (se agrega un parámetro) — igual que
-- crear_venta en su momento, hay que tirar la firma vieja primero para que
-- PostgREST no vea dos sobrecargas ambiguas. Se tiran TODAS las firmas
-- previas que hayan podido existir (la de 2 parámetros incluida, por si esta
-- migración ya corrió una vez con una firma intermedia).
drop function if exists public.abrir_turno(integer);
drop function if exists public.abrir_turno(integer, uuid);
drop function if exists public.cerrar_turno(uuid, integer);
drop function if exists public.cerrar_turno(uuid, integer, uuid);

-- --------------------------------------------------------------------------
-- abrir_turno() — idéntica a la versión vigente (20260707000001_abrir_turno_rol.sql:
-- gate de rol + captura de unique_violation por concurrencia) + el chequeo de
-- reintento idempotente, que va ANTES que cualquier otra validación: si esta
-- apertura ya se procesó (misma clave), se regresa tal cual, sin volver a
-- chocar contra "ya hay un turno abierto" (que sería justo el turno que ESTA
-- misma llamada creó la vez anterior).
-- --------------------------------------------------------------------------
create or replace function public.abrir_turno(
  _fondo_inicial integer,
  _idempotencia  uuid default null,
  _creado_en     timestamptz default null
)
returns public.turno
language plpgsql
security definer
set search_path = public
as $$
declare
  v_tenant_id uuid := public.current_tenant_id();
  v_existente record;
  v_turno     public.turno;
begin
  if v_tenant_id is null then
    raise exception 'Sin tenant en la sesión.';
  end if;

  if not (public.has_rol('cajero') or public.has_rol('dueno_admin')) then
    raise exception using errcode = 'insufficient_privilege';
  end if;

  if _idempotencia is not null then
    select * into v_turno from public.turno
     where tenant_id = v_tenant_id and idempotencia = _idempotencia;
    if found then
      return v_turno;
    end if;
  end if;

  if _fondo_inicial is null or _fondo_inicial < 0 then
    raise exception 'El fondo inicial no puede ser negativo.';
  end if;

  select t.id, p.nombre into v_existente
    from public.turno t
    left join public.perfil p on p.id = t.cajero_id
   where t.tenant_id = v_tenant_id and t.estado = 'abierto';

  if found then
    raise exception 'Ya hay un turno abierto (cajero: %). Ciérralo antes de abrir uno nuevo.', coalesce(v_existente.nombre, 'desconocido');
  end if;

  insert into public.turno (tenant_id, cajero_id, fondo_inicial, idempotencia, apertura)
  values (v_tenant_id, auth.uid(), _fondo_inicial, _idempotencia, coalesce(_creado_en, now()))
  returning * into v_turno;

  return v_turno;
exception
  when unique_violation then
    raise exception 'Ya hay un turno abierto en esta tienda. Ciérralo antes de abrir uno nuevo.';
end;
$$;

grant execute on function public.abrir_turno(integer, uuid, timestamptz) to authenticated;

-- --------------------------------------------------------------------------
-- cerrar_turno() — idéntica a la versión vigente (20260715000001_movimientos_caja.sql:
-- efectivo/abonos/devoluciones/movimientos de caja) + el mismo chequeo de
-- reintento idempotente al inicio, sobre idempotencia_cierre.
-- --------------------------------------------------------------------------
create or replace function public.cerrar_turno(
  _turno_id        uuid,
  _conteo_efectivo integer,
  _idempotencia    uuid default null,
  _cerrado_en      timestamptz default null
)
returns public.turno
language plpgsql
security definer
set search_path = public
as $$
declare
  v_tenant_id         uuid := public.current_tenant_id();
  v_turno             public.turno;
  v_totales           jsonb;
  v_abonos            jsonb;
  v_efectivo_ventas   integer;
  v_efectivo_abonos   integer;
  v_devoluciones      integer;
  v_entradas_caja     integer;
  v_salidas_caja      integer;
  v_efectivo_esperado integer;
begin
  if v_tenant_id is null then
    raise exception 'Sin tenant en la sesión.';
  end if;

  if _idempotencia is not null then
    select * into v_turno from public.turno
     where id = _turno_id and tenant_id = v_tenant_id and idempotencia_cierre = _idempotencia;
    if found then
      return v_turno;
    end if;
  end if;

  if _conteo_efectivo is null or _conteo_efectivo < 0 then
    raise exception 'El conteo de efectivo no puede ser negativo.';
  end if;

  select * into v_turno from public.turno
   where id = _turno_id and tenant_id = v_tenant_id;
  if not found then
    raise exception 'Turno no encontrado.';
  end if;
  if v_turno.estado <> 'abierto' then
    raise exception 'Este turno ya está cerrado.';
  end if;
  if v_turno.cajero_id is distinct from auth.uid() and not public.has_rol('dueno_admin') then
    raise exception 'Solo el cajero que abrió el turno o un dueño-admin puede cerrarlo.';
  end if;

  select coalesce(jsonb_object_agg(forma, total), '{}'::jsonb) into v_totales
    from (
      select p.forma, sum(p.monto) as total
        from public.pago p
        join public.venta v on v.id = p.venta_id
       where v.turno_id = _turno_id and v.estado = 'cobrada'
       group by p.forma
    ) t;

  select coalesce(jsonb_object_agg(forma, total), '{}'::jsonb) into v_abonos
    from (
      select mc.forma, sum(case when mc.tipo = 'abono' then mc.monto else -mc.monto end) as total
        from public.movimiento_cuenta mc
       where mc.turno_id = _turno_id and mc.tipo in ('abono', 'reverso_abono')
       group by mc.forma
    ) t;

  select coalesce(sum(p.monto), 0) into v_efectivo_ventas
    from public.pago p
    join public.venta v on v.id = p.venta_id
   where v.turno_id = _turno_id and p.forma = 'efectivo';

  select coalesce(sum(d.total), 0) into v_devoluciones
    from public.devolucion d
   where d.turno_id = _turno_id and d.a_cuenta = false;

  select
    coalesce(sum(case when tipo = 'entrada' then monto
                      when tipo = 'reverso_entrada' then -monto else 0 end), 0),
    coalesce(sum(case when tipo = 'salida' then monto
                      when tipo = 'reverso_salida' then -monto else 0 end), 0)
    into v_entradas_caja, v_salidas_caja
    from public.movimiento_caja
   where turno_id = _turno_id;

  v_efectivo_abonos := coalesce((v_abonos ->> 'efectivo')::integer, 0);
  v_efectivo_esperado := v_turno.fondo_inicial
                       + v_efectivo_ventas
                       + v_efectivo_abonos
                       - v_devoluciones
                       + v_entradas_caja
                       - v_salidas_caja;

  update public.turno
     set estado              = 'cerrado',
         cierre              = coalesce(_cerrado_en, now()),
         conteo_efectivo     = _conteo_efectivo,
         efectivo_esperado   = v_efectivo_esperado,
         diferencia          = _conteo_efectivo - v_efectivo_esperado,
         totales_forma_pago  = v_totales,
         total_abonos        = v_abonos,
         total_devoluciones  = v_devoluciones,
         total_entradas_caja = v_entradas_caja,
         total_salidas_caja  = v_salidas_caja,
         idempotencia_cierre = _idempotencia
   where id = _turno_id
  returning * into v_turno;

  return v_turno;
end;
$$;

grant execute on function public.cerrar_turno(uuid, integer, uuid, timestamptz) to authenticated;

-- --------------------------------------------------------------------------
-- registrar_movimiento_caja() — agrega _creado_en (mismo motivo de arriba: un
-- movimiento de caja registrado offline debe conservar la hora real). Ya
-- tenía _idempotencia desde 20260715000001_movimientos_caja.sql — sin cambios
-- ahí. Cuerpo idéntico salvo el parámetro nuevo y el insert.
-- --------------------------------------------------------------------------
drop function if exists public.registrar_movimiento_caja(uuid, text, integer, text, uuid);

create or replace function public.registrar_movimiento_caja(
  _turno_id     uuid,
  _tipo         text,
  _monto        integer,
  _motivo       text default null,
  _idempotencia uuid default null,
  _creado_en    timestamptz default null
)
returns public.movimiento_caja
language plpgsql
security definer
set search_path = public
as $$
declare
  v_tenant_id uuid := public.current_tenant_id();
  v_turno     public.turno%rowtype;
  v_mov       public.movimiento_caja%rowtype;
begin
  if v_tenant_id is null then
    raise exception 'Sin tenant en la sesión.';
  end if;

  if not (public.has_rol('cajero') or public.has_rol('dueno_admin')) then
    raise exception 'No tienes permiso para registrar movimientos de caja.'
      using errcode = 'insufficient_privilege';
  end if;

  if _tipo not in ('entrada', 'salida') then
    raise exception 'Tipo de movimiento inválido: % (usa entrada o salida).', _tipo;
  end if;
  if _monto is null or _monto <= 0 then
    raise exception 'El monto del movimiento debe ser mayor a cero.';
  end if;

  if _tipo = 'salida' and (_motivo is null or trim(_motivo) = '') then
    raise exception 'Indica el motivo de la salida de efectivo.';
  end if;

  if _idempotencia is not null then
    select * into v_mov from public.movimiento_caja
     where tenant_id = v_tenant_id and idempotencia = _idempotencia;
    if found then
      return v_mov;
    end if;
  end if;

  select * into v_turno from public.turno
   where id = _turno_id and tenant_id = v_tenant_id;
  if not found then
    raise exception 'Turno no encontrado.';
  end if;
  if v_turno.estado <> 'abierto' then
    raise exception 'El turno ya está cerrado; no se pueden registrar movimientos.';
  end if;
  if v_turno.cajero_id is distinct from auth.uid() and not public.has_rol('dueno_admin') then
    raise exception 'Solo el cajero que abrió el turno o un dueño-admin puede registrar movimientos en él.'
      using errcode = 'insufficient_privilege';
  end if;

  insert into public.movimiento_caja
    (tenant_id, turno_id, tipo, monto, motivo, usuario_id, idempotencia, created_at)
  values
    (v_tenant_id, _turno_id, _tipo, _monto, nullif(trim(coalesce(_motivo, '')), ''), auth.uid(), _idempotencia, coalesce(_creado_en, now()))
  returning * into v_mov;

  return v_mov;
end;
$$;

grant execute on function public.registrar_movimiento_caja(uuid, text, integer, text, uuid, timestamptz) to authenticated;
