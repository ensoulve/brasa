-- ============================================================================
-- ENSOULVE Brasa — DEVOLUCIONES de ventas a CRÉDITO (Sprint 10B)
--
-- Extiende 10A (20260712000001_devoluciones.sql). Una devolución de una venta
-- que tiene componente a crédito (un `cargo` en movimiento_cuenta) NO da
-- efectivo: genera una NOTA DE CRÉDITO que baja el saldo del cliente por el
-- importe devuelto (patrón Sprint 7, libro de cuenta inmutable). Plan:
-- docs/06-entrega/Sprint_10_Devoluciones.md §6.5 (actualizado) y §10 historia 5.
--
-- DECISIÓN DE JESÚS (11-jul), leer antes de tocar — modelo SIMPLE, sin caso
-- "parte en efectivo":
--   * Cualquier venta con `cargo` → TODA la devolución es a la cuenta (nota de
--     crédito), NUNCA efectivo, incluida una venta de PAGO MIXTO (efectivo +
--     crédito). No se abre el cajón.
--   * La nota puede dejar el saldo en NEGATIVO = saldo a favor (crédito para su
--     próxima compra) — mismo concepto que ya permite el abono (Sprint 7). Si el
--     cliente ya había pagado, ese dinero queda a su favor, no se le devuelve en
--     efectivo.
--   * El único TOPE es la anti-sobre-devolución por línea de 10A (nunca se
--     devuelve más de lo que la venta tuvo) — por eso la nota jamás excede el
--     valor de la venta.
--   * Ventas SIN cargo (pagadas) siguen el camino de EFECTIVO de 10A, intacto.
--
-- CORTE INTACTO: la nota de crédito no es efectivo → NO se resta del corte. Se
-- marca la devolución `a_cuenta=true`; cerrar_turno y resumenTurno restan solo
-- las devoluciones EN EFECTIVO (a_cuenta=false). Las de 10A nacen false → su
-- comportamiento no cambia. Y la nota_credito no entra en el desglose de abonos
-- del corte (ese filtra tipo in ('abono','reverso_abono')).
--
-- SALDO: `nota_credito` RESTA del saldo igual que un abono. Se ajusta en los dos
-- lugares que derivan el saldo con la convención "abono resta": la vista
-- saldo_cliente y el chequeo de saldo-a-favor de registrar_abono. (crear_venta,
-- que estima el saldo para el límite con la convención inversa "cargo suma, el
-- resto resta", ya trata nota_credito como −monto sin cambio.) El espejo del
-- cliente vive en src/lib/cliente/actions.ts (signoMovimiento).
-- ============================================================================

-- --------------------------------------------------------------------------
-- 1. devolucion.a_cuenta — ¿la devolución fue a la cuenta del cliente (nota de
-- crédito) en vez de efectivo? Las de 10A (efectivo) quedan false.
-- --------------------------------------------------------------------------
alter table public.devolucion
  add column if not exists a_cuenta boolean not null default false;

-- --------------------------------------------------------------------------
-- 2. movimiento_cuenta — nuevo tipo 'nota_credito'. No lleva forma (no es un
-- pago, como el 'cargo'); no lleva revierte_a. Se ajustan los CHECK.
-- --------------------------------------------------------------------------
alter table public.movimiento_cuenta
  drop constraint if exists movimiento_cuenta_tipo_check;
alter table public.movimiento_cuenta
  add constraint movimiento_cuenta_tipo_check
  check (tipo in ('cargo', 'abono', 'reverso_abono', 'nota_credito'));

alter table public.movimiento_cuenta
  drop constraint if exists movimiento_cuenta_forma_por_tipo;
alter table public.movimiento_cuenta
  add constraint movimiento_cuenta_forma_por_tipo check (
    (tipo in ('cargo', 'nota_credito') and forma is null) or
    (tipo in ('abono', 'reverso_abono') and forma in ('efectivo', 'tarjeta', 'transferencia'))
  );
-- (movimiento_cuenta_revierte_a_por_tipo no cambia: 'nota_credito' cae en
-- "tipo <> 'reverso_abono' and revierte_a is null", que ya es correcto.)

-- --------------------------------------------------------------------------
-- 3. saldo_cliente — la nota de crédito RESTA igual que un abono.
-- CREATE OR REPLACE con las MISMAS columnas (solo cambia la expresión del saldo).
-- --------------------------------------------------------------------------
create or replace view public.saldo_cliente
with (security_invoker = on) as
  select
    c.id             as cliente_id,
    c.tenant_id      as tenant_id,
    c.nombre         as nombre,
    c.telefono       as telefono,
    c.limite_credito as limite_credito,
    c.activo         as activo,
    -- cargo (+) y reverso_abono (+, deshace el abono) suman; abono y
    -- nota_credito (−) restan (bajan la deuda del cliente).
    coalesce(sum(case when mc.tipo in ('abono', 'nota_credito') then -mc.monto else mc.monto end), 0)::integer as saldo
  from public.cliente c
  left join public.movimiento_cuenta mc
    on mc.cliente_id = c.id and mc.tenant_id = c.tenant_id
  group by c.id;
grant select on public.saldo_cliente to authenticated;

-- --------------------------------------------------------------------------
-- 4. registrar_abono() — el chequeo de saldo-a-favor debe contar la nota de
-- crédito como reductora del saldo (igual que un abono). Misma firma (6 args) →
-- CREATE OR REPLACE en su lugar. El ÚNICO cambio vs. 20260707000002_credito.sql
-- es el `tipo in ('abono','nota_credito')` de la suma del saldo.
-- --------------------------------------------------------------------------
create or replace function public.registrar_abono(
  _cliente_id             uuid,
  _monto                  integer,
  _forma                  text,
  _creado_en              timestamptz default null,
  _idempotencia           uuid default null,
  _permitir_saldo_a_favor boolean default false
)
returns public.movimiento_cuenta
language plpgsql
security definer
set search_path = public
as $$
declare
  v_tenant_id    uuid := public.current_tenant_id();
  v_creado_en    timestamptz := coalesce(_creado_en, now());
  v_turno_id     uuid;
  v_cliente      public.cliente%rowtype;
  v_saldo_actual integer;
  v_a_favor      integer;
  v_mov          public.movimiento_cuenta;
begin
  if v_tenant_id is null then
    raise exception 'Sin tenant en la sesión.';
  end if;
  if _monto is null or _monto <= 0 then
    raise exception 'El abono debe ser mayor a cero.';
  end if;
  if _forma not in ('efectivo', 'tarjeta', 'transferencia') then
    raise exception 'Forma de abono inválida: %', _forma;
  end if;

  if _idempotencia is not null then
    select * into v_mov from public.movimiento_cuenta
     where tenant_id = v_tenant_id and idempotencia = _idempotencia;
    if found then
      return v_mov;
    end if;
  end if;

  select * into v_cliente from public.cliente
   where id = _cliente_id and tenant_id = v_tenant_id and activo = true
   for update;
  if not found then
    raise exception 'Cliente no encontrado o inactivo.';
  end if;

  -- Saldo pendiente: abono y nota_credito RESTAN; cargo y reverso_abono suman.
  select coalesce(sum(case when tipo in ('abono', 'nota_credito') then -monto else monto end), 0)
    into v_saldo_actual
    from public.movimiento_cuenta
   where tenant_id = v_tenant_id and cliente_id = _cliente_id;

  if _monto > v_saldo_actual and not _permitir_saldo_a_favor then
    v_a_favor := _monto - v_saldo_actual;
    raise exception 'Este abono deja $% a favor del cliente "%" (abono $% mayor al saldo pendiente $%).',
      to_char(v_a_favor / 100.0, 'FM999999990.00'), v_cliente.nombre,
      to_char(_monto / 100.0, 'FM999999990.00'), to_char(v_saldo_actual / 100.0, 'FM999999990.00');
  end if;

  select id into v_turno_id
    from public.turno
   where tenant_id = v_tenant_id
     and cajero_id is not distinct from auth.uid()
     and v_creado_en >= apertura
     and (cierre is null or v_creado_en <= cierre)
   order by (cierre is null) desc, apertura desc
   limit 1;

  insert into public.movimiento_cuenta
    (tenant_id, cliente_id, turno_id, tipo, monto, forma, cajero_id, idempotencia, created_at)
  values
    (v_tenant_id, _cliente_id, v_turno_id, 'abono', _monto, _forma, auth.uid(),
     coalesce(_idempotencia, gen_random_uuid()), v_creado_en)
  returning * into v_mov;

  return v_mov;
end;
$$;

grant execute on function public.registrar_abono(uuid, integer, text, timestamptz, uuid, boolean) to authenticated;

-- --------------------------------------------------------------------------
-- 5. registrar_devolucion() — extiende 10A. Misma firma (CREATE OR REPLACE en
-- su lugar). Cambios vs. 20260712000001_devoluciones.sql:
--   * Se QUITA el bloqueo de ventas a crédito.
--   * v_es_credito = ¿la venta tiene un `cargo`? Si sí, la devolución es "a
--     cuenta" (a_cuenta=true) y, tras recalcular el importe, se inserta UNA
--     nota_credito que baja el saldo del cliente por ese importe (nunca
--     efectivo, incluso en pago mixto). El inventario (existencia + movimiento)
--     y la anti-sobre-devolución NO cambian — la mercancía vuelve igual.
-- --------------------------------------------------------------------------
create or replace function public.registrar_devolucion(
  _venta_id     uuid,
  _lineas       jsonb,   -- [{ "venta_linea_id": uuid, "cantidad": numeric }]
  _motivo       text default null,
  _idempotencia uuid default null
)
returns public.devolucion
language plpgsql
security definer
set search_path = public
as $$
declare
  v_tenant_id      uuid := public.current_tenant_id();
  v_venta          public.venta%rowtype;
  v_turno_id       uuid;
  v_dev            public.devolucion%rowtype;
  v_dev_id         uuid := gen_random_uuid();
  v_total          integer := 0;
  v_linea          jsonb;
  v_vl             public.venta_linea%rowtype;
  v_vendido_por    text;
  v_cantidad       numeric;
  v_ya_devuelto    numeric;
  v_pendiente      numeric;
  v_importe        integer;
  v_vendido_total  numeric;
  v_devuelto_total numeric;
  v_es_credito     boolean;   -- 10B: la venta tiene componente a crédito (un cargo)
begin
  if v_tenant_id is null then
    raise exception 'Sin tenant en la sesión.';
  end if;

  if not public.has_rol('dueno_admin') then
    raise exception 'Solo el dueño-admin puede registrar devoluciones.'
      using errcode = 'insufficient_privilege';
  end if;

  if _idempotencia is not null then
    select * into v_dev from public.devolucion
     where tenant_id = v_tenant_id and idempotencia = _idempotencia;
    if found then
      return v_dev;
    end if;
  end if;

  if _lineas is null or jsonb_array_length(_lineas) = 0 then
    raise exception 'No hay líneas para devolver.';
  end if;

  select * into v_venta from public.venta
   where id = _venta_id and tenant_id = v_tenant_id
   for update;
  if not found then
    raise exception 'Venta no encontrada.';
  end if;
  if v_venta.estado <> 'cobrada' then
    raise exception 'Esta venta ya está cancelada; no se puede devolver.';
  end if;

  -- 10B: ¿la venta tiene componente a crédito? (un `cargo` en el libro). Si sí,
  -- TODA la devolución va a la cuenta del cliente (nota de crédito), nunca
  -- efectivo — ni siquiera en pago mixto. Si no, es el camino de efectivo (10A).
  v_es_credito := exists (
    select 1 from public.movimiento_cuenta
     where venta_id = _venta_id and tenant_id = v_tenant_id and tipo = 'cargo'
  );

  -- Turno abierto actual del cajero (mejor esfuerzo). Para una nota de crédito
  -- no cambia el corte (a_cuenta la excluye), pero se atribuye igual por traza.
  select id into v_turno_id
    from public.turno
   where tenant_id = v_tenant_id
     and cajero_id is not distinct from auth.uid()
     and estado = 'abierto'
   order by apertura desc
   limit 1;

  insert into public.devolucion
    (id, tenant_id, venta_id, turno_id, total, motivo, usuario_id, idempotencia, a_cuenta)
  values
    (v_dev_id, v_tenant_id, _venta_id, v_turno_id, 0, _motivo, auth.uid(), _idempotencia, v_es_credito)
  returning * into v_dev;

  for v_linea in select * from jsonb_array_elements(_lineas)
  loop
    select * into v_vl from public.venta_linea
     where id = (v_linea ->> 'venta_linea_id')::uuid
       and venta_id = _venta_id
       and tenant_id = v_tenant_id;
    if not found then
      raise exception 'La línea indicada no pertenece a esta venta.';
    end if;

    v_cantidad := (v_linea ->> 'cantidad')::numeric;
    if v_cantidad is null or v_cantidad <= 0 then
      raise exception 'Cantidad a devolver inválida.';
    end if;

    select vendido_por into v_vendido_por from public.producto where id = v_vl.producto_id;
    if v_vendido_por = 'peso' then
      v_cantidad := round(v_cantidad, 3);
      if v_cantidad <= 0 then
        raise exception 'Cantidad a devolver inválida para "%" (redondea a 0).', v_vl.nombre;
      end if;
    else
      if v_cantidad <> trunc(v_cantidad) then
        raise exception 'La línea "%" se vende por unidad (no acepta decimales).', v_vl.nombre;
      end if;
    end if;

    select coalesce(sum(cantidad), 0) into v_ya_devuelto
      from public.devolucion_linea
     where venta_linea_id = v_vl.id and tenant_id = v_tenant_id;
    v_pendiente := v_vl.cantidad - v_ya_devuelto;
    if v_cantidad > v_pendiente then
      raise exception 'No se puede devolver % de "%": solo quedan % por devolver.',
        v_cantidad, v_vl.nombre, v_pendiente;
    end if;

    v_importe := round(v_vl.precio_unitario * v_cantidad);
    v_total := v_total + v_importe;

    insert into public.devolucion_linea
      (devolucion_id, tenant_id, venta_linea_id, producto_id, nombre, precio_unitario, cantidad, importe)
    values
      (v_dev_id, v_tenant_id, v_vl.id, v_vl.producto_id, v_vl.nombre, v_vl.precio_unitario, v_cantidad, v_importe);

    update public.producto
       set existencia = existencia + v_cantidad
     where id = v_vl.producto_id and tenant_id = v_tenant_id;

    insert into public.movimiento_inventario
      (tenant_id, producto_id, venta_id, tipo, cantidad, usuario_id)
    values
      (v_tenant_id, v_vl.producto_id, _venta_id, 'devolucion', v_cantidad, auth.uid());
  end loop;

  update public.devolucion set total = v_total where id = v_dev_id returning * into v_dev;

  -- 10B: venta a crédito → NOTA DE CRÉDITO. Un solo movimiento que BAJA el saldo
  -- del cliente por el importe devuelto (puede dejarlo en saldo a favor). No
  -- mueve efectivo (forma null) → el corte la excluye por a_cuenta. El tope es la
  -- anti-sobre-devolución por línea de arriba: v_total nunca excede la venta.
  if v_es_credito then
    insert into public.movimiento_cuenta
      (tenant_id, cliente_id, venta_id, turno_id, tipo, monto, forma, cajero_id, created_at)
    values
      (v_tenant_id, v_venta.cliente_id, _venta_id, v_turno_id, 'nota_credito', v_total, null, auth.uid(), now());
  end if;

  -- Cancelación al devolver TODO lo pendiente (igual que 10A, cash o crédito).
  select coalesce(sum(vl.cantidad), 0) into v_vendido_total
    from public.venta_linea vl where vl.venta_id = _venta_id;
  select coalesce(sum(dl.cantidad), 0) into v_devuelto_total
    from public.devolucion_linea dl
    join public.venta_linea vl on vl.id = dl.venta_linea_id
   where vl.venta_id = _venta_id and dl.tenant_id = v_tenant_id;

  if v_devuelto_total >= v_vendido_total then
    update public.venta set estado = 'cancelada' where id = _venta_id;
  end if;

  return v_dev;
end;
$$;

grant execute on function public.registrar_devolucion(uuid, jsonb, text, uuid) to authenticated;

-- --------------------------------------------------------------------------
-- 6. cerrar_turno() — el corte resta solo las devoluciones EN EFECTIVO
-- (a_cuenta=false). Las notas de crédito (a_cuenta=true) no tocan el cajón.
-- Misma firma (CREATE OR REPLACE); el ÚNICO cambio vs. 20260712000001 es el
-- `and d.a_cuenta = false` en la suma de devoluciones. El espejo en vivo vive en
-- src/lib/turno/actions.ts (resumenTurno).
-- --------------------------------------------------------------------------
create or replace function public.cerrar_turno(_turno_id uuid, _conteo_efectivo integer)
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
  v_efectivo_esperado integer;
begin
  if v_tenant_id is null then
    raise exception 'Sin tenant en la sesión.';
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

  -- Devoluciones que salieron EN EFECTIVO del cajón (a_cuenta=false). Las notas
  -- de crédito (a_cuenta=true) bajan el saldo del cliente, no tocan el efectivo.
  select coalesce(sum(d.total), 0) into v_devoluciones
    from public.devolucion d
   where d.turno_id = _turno_id and d.a_cuenta = false;

  v_efectivo_abonos := coalesce((v_abonos ->> 'efectivo')::integer, 0);
  v_efectivo_esperado := v_turno.fondo_inicial + v_efectivo_ventas + v_efectivo_abonos - v_devoluciones;

  update public.turno
     set estado             = 'cerrado',
         cierre             = now(),
         conteo_efectivo    = _conteo_efectivo,
         efectivo_esperado  = v_efectivo_esperado,
         diferencia         = _conteo_efectivo - v_efectivo_esperado,
         totales_forma_pago = v_totales,
         total_abonos       = v_abonos,
         total_devoluciones = v_devoluciones
   where id = _turno_id
  returning * into v_turno;

  return v_turno;
end;
$$;

grant execute on function public.cerrar_turno(uuid, integer) to authenticated;
