-- ============================================================================
-- ENSOULVE Brasa — DEVOLUCIONES / cancelación de ventas PAGADAS (Sprint 10A)
--
-- Desde "Ventas del día" el dueño puede devolver un artículo (parcial) o
-- cancelar una venta (total): la mercancía vuelve al inventario y el reembolso
-- SALE DEL EFECTIVO del turno actual (para que el corte cuadre). Todo queda
-- como historia inmutable + evento compensatorio, mismo patrón que el
-- reverso_abono del crédito (Sprint 7) y el marcar_compra_pendiente de compras
-- (Sprint 9). Plan: docs/06-entrega/Sprint_10_Devoluciones.md (§2–§4, §7).
--
-- Piezas (leer antes de tocar):
--
--   * devolucion            — CABECERA inmutable de una devolución (total
--                             reembolsado, turno al que pega, motivo libre).
--   * devolucion_linea       — QUÉ se regresó, con precio_unitario COPIADO del
--                             venta_linea (el realmente cobrado, incl. nivel de
--                             mayoreo 9A). Ancla el "cuánto queda por devolver".
--   * movimiento_inventario  — gana el tipo 'devolucion' (cantidad POSITIVA,
--                             entra al inventario; contraparte del 'venta' que
--                             dejó crear_venta con cantidad negativa).
--   * registrar_devolucion() — ÚNICA puerta de escritura. SECURITY DEFINER, solo
--                             dueño-admin. El cliente manda venta_linea_id +
--                             cantidad, JAMÁS un monto: el servidor valida
--                             0 < cantidad ≤ pendiente (anti-sobre-devolución) y
--                             recalcula el reembolso del precio congelado.
--   * cerrar_turno()         — el corte pasa a FLUJO DE EFECTIVO FÍSICO: el
--                             efectivo esperado cuenta el efectivo que
--                             físicamente entró por ventas (SIN filtrar estado)
--                             más abonos, MENOS las devoluciones del turno. Se
--                             congela turno.total_devoluciones.
--
-- DECISIÓN DE CORTE (la más delicada del sprint — §4 del plan):
--   Marcar la venta 'cancelada' NO basta para el corte, y peor: doble-cuenta.
--   El efectivo esperado se calcula por FLUJO FÍSICO, no por filtro de estado:
--     esperado = fondo
--              + Σ(pagos efectivo de las ventas del turno)   -- lo que ENTRÓ (sin filtrar estado)
--              + Σ(abonos efectivo del turno, neto de reversos)
--              − Σ(devoluciones del turno)                    -- reembolsos, siempre en efectivo
--   Por eso se RETIRA el filtro `v.estado='cobrada'` del cálculo de EFECTIVO
--   que agregó 20260703000002_corte_solo_cobradas.sql: con el reembolso
--   explícito, filtrar Y restar la devolución descuenta dos veces una venta
--   efectivo cancelada. El DESGLOSE de ventas (totales_forma_pago / Reportes) SÍ
--   sigue filtrando 'cancelada' — son dos preguntas distintas: cuánto efectivo
--   hay (flujo) vs cuánto vendí (neto). Validado con la doc oficial de Eleventa
--   (§12 del plan): "las devoluciones en efectivo se descuentan de los ingresos
--   de contado". El espejo en vivo vive en src/lib/turno/actions.ts
--   (resumenTurno) y resta las devoluciones igual.
--
--   Ventas a CRÉDITO: bloqueadas con aviso en 10A (una venta con cargo en
--   movimiento_cuenta se difiere a 10B, donde la devolución baja el saldo del
--   cliente en vez de dar efectivo).
-- ============================================================================

-- --------------------------------------------------------------------------
-- 1. devolucion — CABECERA inmutable (candado de dinero como venta/turno).
-- --------------------------------------------------------------------------
create table if not exists public.devolucion (
  id           uuid primary key default gen_random_uuid(),
  tenant_id    uuid not null references public.tenant(id) on delete cascade,
  venta_id     uuid not null references public.venta(id),   -- la venta original
  turno_id     uuid references public.turno(id),            -- turno ABIERTO al devolver (mejor esfuerzo, como venta)
  total        integer not null,                            -- centavos reembolsados (recalculado en el servidor)
  motivo       text,                                        -- libre, opcional
  usuario_id   uuid references public.perfil(id),
  idempotencia uuid,                                        -- doble clic / reintento no duplica (mismo mecanismo que venta/compra)
  created_at   timestamptz not null default now()
);
create index if not exists idx_devolucion_tenant on public.devolucion (tenant_id, created_at desc);
create index if not exists idx_devolucion_venta  on public.devolucion (venta_id);
create index if not exists idx_devolucion_turno  on public.devolucion (turno_id) where turno_id is not null;
create unique index if not exists idx_devolucion_idempotencia
  on public.devolucion (tenant_id, idempotencia) where idempotencia is not null;

alter table public.devolucion enable row level security;
grant select on public.devolucion to authenticated;
-- CANDADO de dinero: escritura SOLO por registrar_devolucion() (SECURITY
-- DEFINER). Revoke explícito (cinturón y tirantes con el default ACL ya
-- endurecido) — la prueba negativa lo verifica.
revoke insert, update, delete on public.devolucion from authenticated;
drop policy if exists devolucion_select on public.devolucion;
create policy devolucion_select on public.devolucion
  for select to authenticated
  using (tenant_id = public.current_tenant_id());

-- --------------------------------------------------------------------------
-- 2. devolucion_linea — QUÉ se regresó, con precio congelado del venta_linea.
-- --------------------------------------------------------------------------
create table if not exists public.devolucion_linea (
  id              uuid primary key default gen_random_uuid(),
  devolucion_id   uuid not null references public.devolucion(id) on delete cascade,
  tenant_id       uuid not null references public.tenant(id) on delete cascade,
  venta_linea_id  uuid not null references public.venta_linea(id), -- ancla el "cuánto queda por devolver"
  producto_id     uuid references public.producto(id),
  nombre          text not null,                    -- snapshot
  precio_unitario integer not null,                 -- copiado de venta_linea (el realmente cobrado, incl. nivel)
  cantidad        numeric(12,3) not null check (cantidad > 0), -- lo que se devuelve (positivo)
  importe         integer not null,                 -- round(precio_unitario * cantidad)
  created_at      timestamptz not null default now()
);
create index if not exists idx_devolucion_linea_dev on public.devolucion_linea (devolucion_id);
create index if not exists idx_devolucion_linea_vl  on public.devolucion_linea (venta_linea_id);

alter table public.devolucion_linea enable row level security;
grant select on public.devolucion_linea to authenticated;
revoke insert, update, delete on public.devolucion_linea from authenticated;
drop policy if exists devolucion_linea_select on public.devolucion_linea;
create policy devolucion_linea_select on public.devolucion_linea
  for select to authenticated
  using (tenant_id = public.current_tenant_id());

-- --------------------------------------------------------------------------
-- 3. movimiento_inventario — nuevo tipo 'devolucion' (cantidad POSITIVA).
-- El check inline nace como movimiento_inventario_tipo_check (tablename_col_check).
-- --------------------------------------------------------------------------
alter table public.movimiento_inventario
  drop constraint if exists movimiento_inventario_tipo_check;
alter table public.movimiento_inventario
  add constraint movimiento_inventario_tipo_check
  check (tipo in ('venta', 'entrada', 'merma', 'ajuste', 'devolucion'));

-- --------------------------------------------------------------------------
-- 4. turno.total_devoluciones — snapshot congelado al cerrar: total reembolsado
-- por devoluciones dentro del turno (centavos). Separado de totales_forma_pago
-- (ventas) y total_abonos (crédito): el corte los muestra por aparte.
-- --------------------------------------------------------------------------
alter table public.turno add column if not exists total_devoluciones integer;

-- --------------------------------------------------------------------------
-- 5. registrar_devolucion() — ÚNICA puerta de escritura de una devolución.
-- El cliente manda { venta_linea_id, cantidad }; JAMÁS un monto. El servidor
-- valida el rol (solo dueño-admin), la venta ('cobrada', del tenant, no a
-- crédito en 10A), recalcula el reembolso del precio congelado, sube existencia
-- + movimiento_inventario 'devolucion', y si toda la venta quedó devuelta la
-- marca 'cancelada'. Un venta_linea_id ajeno o cantidad > pendiente TRUENA.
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
begin
  if v_tenant_id is null then
    raise exception 'Sin tenant en la sesión.';
  end if;

  -- Rol: SOLO dueño-admin (decisión de Abraham, 11-jul). Regresar efectivo del
  -- cajón es acción financiera, no de mostrador — mismo gate que
  -- ajustar_inventario/marcar_compra_pagada/revertir_abono.
  if not public.has_rol('dueno_admin') then
    raise exception 'Solo el dueño-admin puede registrar devoluciones.'
      using errcode = 'insufficient_privilege';
  end if;

  -- Reintento idempotente ANTES de cualquier escritura: un doble clic o un
  -- reintento con la misma clave regresa la devolución ya creada, no una nueva.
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

  -- La venta debe ser del tenant y estar 'cobrada'. FOR UPDATE serializa
  -- devoluciones concurrentes de la MISMA venta: el cálculo de "pendiente" de
  -- abajo debe ver las devoluciones ya confirmadas (sin el lock, dos hilos
  -- podrían leer el mismo pendiente y sobre-devolver).
  select * into v_venta from public.venta
   where id = _venta_id and tenant_id = v_tenant_id
   for update;
  if not found then
    raise exception 'Venta no encontrada.';
  end if;
  if v_venta.estado <> 'cobrada' then
    raise exception 'Esta venta ya está cancelada; no se puede devolver.';
  end if;

  -- 10A solo maneja ventas PAGADAS. Una venta con cargo a crédito (fiado) se
  -- difiere a 10B (ahí la devolución baja el saldo del cliente, no da efectivo).
  if exists (
    select 1 from public.movimiento_cuenta
     where venta_id = _venta_id and tenant_id = v_tenant_id and tipo = 'cargo'
  ) then
    raise exception 'Las devoluciones de ventas a crédito aún no están disponibles.';
  end if;

  -- Turno abierto actual del cajero (mejor esfuerzo): el reembolso pega en el
  -- turno de AHORA, no en el de la venta original (un corte cerrado no se
  -- reescribe). turno_id null no bloquea el RPC; la UI exige turno abierto.
  select id into v_turno_id
    from public.turno
   where tenant_id = v_tenant_id
     and cajero_id is not distinct from auth.uid()
     and estado = 'abierto'
   order by apertura desc
   limit 1;

  insert into public.devolucion
    (id, tenant_id, venta_id, turno_id, total, motivo, usuario_id, idempotencia)
  values
    (v_dev_id, v_tenant_id, _venta_id, v_turno_id, 0, _motivo, auth.uid(), _idempotencia)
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

    -- Redondeo/validación por tipo (mismo criterio que crear_venta): peso a 3
    -- decimales; unidad exige entero.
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

    -- Pendiente = cantidad vendida − ya devuelto de ESTA línea. El sum incluye
    -- lo insertado en iteraciones previas de este mismo llamado, así una línea
    -- repetida en el payload no puede sobre-devolver.
    select coalesce(sum(cantidad), 0) into v_ya_devuelto
      from public.devolucion_linea
     where venta_linea_id = v_vl.id and tenant_id = v_tenant_id;
    v_pendiente := v_vl.cantidad - v_ya_devuelto;
    if v_cantidad > v_pendiente then
      raise exception 'No se puede devolver % de "%": solo quedan % por devolver.',
        v_cantidad, v_vl.nombre, v_pendiente;
    end if;

    -- Reembolso SIEMPRE del precio congelado en venta_linea (el realmente
    -- cobrado, incl. nivel de mayoreo) — no del catálogo actual.
    v_importe := round(v_vl.precio_unitario * v_cantidad);
    v_total := v_total + v_importe;

    insert into public.devolucion_linea
      (devolucion_id, tenant_id, venta_linea_id, producto_id, nombre, precio_unitario, cantidad, importe)
    values
      (v_dev_id, v_tenant_id, v_vl.id, v_vl.producto_id, v_vl.nombre, v_vl.precio_unitario, v_cantidad, v_importe);

    -- Inventario: la mercancía vuelve (cantidad POSITIVA) + rastro inmutable.
    update public.producto
       set existencia = existencia + v_cantidad
     where id = v_vl.producto_id and tenant_id = v_tenant_id;

    insert into public.movimiento_inventario
      (tenant_id, producto_id, venta_id, tipo, cantidad, usuario_id)
    values
      (v_tenant_id, v_vl.producto_id, _venta_id, 'devolucion', v_cantidad, auth.uid());
  end loop;

  update public.devolucion set total = v_total where id = v_dev_id returning * into v_dev;

  -- Si TODA la venta quedó devuelta (lo devuelto ≥ lo vendido en cada línea, es
  -- decir en el total) → cancelar. Semántica de reportes (la venta ya no cuenta
  -- como venta), NO gobierna el corte de efectivo (§4).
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
-- 6. cerrar_turno() — corte por FLUJO DE EFECTIVO FÍSICO (§4). Misma firma
-- (CREATE OR REPLACE en su lugar). Cambios vs. 20260707000002_credito.sql:
--   * v_efectivo_ventas ya NO sale de totales_forma_pago (que filtra
--     'cobrada'), sino de TODOS los pagos efectivo del turno SIN filtrar estado
--     — una venta cancelada igual metió efectivo al cajón; su reembolso se
--     resta aparte como devolución (filtrar Y restar sería doble-conteo).
--   * se resta Σ(devoluciones del turno) y se congela total_devoluciones.
-- totales_forma_pago (desglose de VENTAS) SIGUE filtrando 'cobrada': es "cuánto
-- vendí", una pregunta distinta de "cuánto efectivo hay".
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

  -- DESGLOSE de ventas por forma: solo COBRADAS (las canceladas no cuentan como
  -- venta). Es "cuánto vendí" — para Reportes / la etiqueta del corte.
  select coalesce(jsonb_object_agg(forma, total), '{}'::jsonb) into v_totales
    from (
      select p.forma, sum(p.monto) as total
        from public.pago p
        join public.venta v on v.id = p.venta_id
       where v.turno_id = _turno_id and v.estado = 'cobrada'
       group by p.forma
    ) t;

  -- Abonos por forma NETOS de reversos (atribuidos por movimiento_cuenta.turno_id).
  select coalesce(jsonb_object_agg(forma, total), '{}'::jsonb) into v_abonos
    from (
      select mc.forma, sum(case when mc.tipo = 'abono' then mc.monto else -mc.monto end) as total
        from public.movimiento_cuenta mc
       where mc.turno_id = _turno_id and mc.tipo in ('abono', 'reverso_abono')
       group by mc.forma
    ) t;

  -- EFECTIVO FÍSICO que entró por ventas: TODOS los pagos efectivo del turno,
  -- SIN filtrar estado (una venta cancelada igual metió su efectivo; su
  -- reembolso se resta abajo como devolución).
  select coalesce(sum(p.monto), 0) into v_efectivo_ventas
    from public.pago p
    join public.venta v on v.id = p.venta_id
   where v.turno_id = _turno_id and p.forma = 'efectivo';

  -- Devoluciones del turno: el reembolso SIEMPRE sale en efectivo del cajón.
  select coalesce(sum(d.total), 0) into v_devoluciones
    from public.devolucion d
   where d.turno_id = _turno_id;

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
