-- ============================================================================
-- ENSOULVE Brasa — Precios y costos: candado de datos, quién los cambia,
-- bitácora y costos solo para el dueño (auditoría 9-dic-2026, A6 y M1).
--
-- Antes:
--   * producto.precio / costo aceptaban negativos o cero. crear_venta cobra lo
--     que diga el catálogo, así que un precio negativo era un descuento
--     arbitrario sobre el resto del ticket, y un costo negativo inflaba la
--     ganancia.
--   * Cualquier usuario de la tienda (también la cajera) podía cambiar
--     precios y costos directo por PostgREST, sin dejar rastro.
--   * La cajera podía leer costos y ganancias: producto.costo,
--     venta_linea.costo_unitario, compras de proveedor.
--
-- Reglas (decisión del plan de lanzamiento, 9-dic-2026):
--   1. precio > 0 y costo >= 0 (o vacíos: un producto recién dado de alta
--      puede no tener precio todavía; crear_venta ya se niega a venderlo).
--   2. Solo el dueño cambia precio o costo de un producto existente, y solo
--      el dueño pone costo. La cajera puede dar de alta un producto con su
--      precio (para poder venderlo ya; el riesgo no es mayor que el del
--      producto común, que ya cobra un precio libre), y queda en bitácora.
--   3. Niveles de precio (mayoreo): solo el dueño los crea, cambia o borra.
--   4. Bitácora `cambio_precio`: todo cambio de precio, costo o precio de
--      nivel, con quién (null = script/sistema), cuándo, antes y después. La
--      escribe un trigger; nadie la puede escribir ni borrar a mano. Solo el
--      dueño la lee.
--   5. Costos solo para el dueño:
--        * producto.costo y venta_linea.costo_unitario dejan de ser legibles
--          para `authenticated` (privilegio por columna). Como el dueño y la
--          cajera son el mismo rol de base, el dueño los lee por
--          costos_productos() (RPC, solo dueño).
--        * compra / compra_linea (costos de proveedor) y por lo tanto
--          saldo_proveedor: solo el dueño las ve. Recibir mercancía ya era
--          solo del dueño (registrar_compra exige dueno_admin).
--        * reporte_periodo() pasa a SECURITY DEFINER (lee costos) y filtra
--          por tienda explícitamente en cada tabla.
-- ============================================================================

-- ---- 1. Candado de datos ---------------------------------------------------
-- Si la base ya trae un valor inválido, la migración truena aquí (a
-- propósito): se corrige el dato y se vuelve a correr, no se esconde.
alter table public.producto
  add constraint producto_precio_positivo check (precio is null or precio > 0),
  add constraint producto_costo_no_negativo check (costo is null or costo >= 0);

-- ---- 4. Bitácora -----------------------------------------------------------
create table if not exists public.cambio_precio (
  id              uuid primary key default gen_random_uuid(),
  tenant_id       uuid not null references public.tenant(id) on delete cascade,
  producto_id     uuid not null references public.producto(id),
  precio_nivel_id uuid,  -- sin FK: el nivel puede borrarse y su historia se queda
  campo           text not null check (campo in ('precio', 'costo', 'nivel')),
  nivel_nombre    text,  -- solo campo = 'nivel'
  antes           integer, -- centavos; null = no tenía (alta)
  despues         integer, -- centavos; null = se quitó (o se borró el nivel)
  usuario_id      uuid references public.perfil(id), -- null = script / sistema
  created_at      timestamptz not null default now()
);
create index if not exists idx_cambio_precio_producto
  on public.cambio_precio (tenant_id, producto_id, created_at desc);

alter table public.cambio_precio enable row level security;
revoke all on public.cambio_precio from anon, authenticated;
grant select on public.cambio_precio to authenticated;
create policy cambio_precio_select on public.cambio_precio for select to authenticated
  using (tenant_id = public.current_tenant_id() and public.has_rol('dueno_admin'));
-- Mismo candado de bajas que toda tabla con RLS (20261209000002).
create policy usuario_activo on public.cambio_precio as restrictive for all to authenticated
  using ((select public.usuario_activo())) with check ((select public.usuario_activo()));
create trigger trg_exigir_usuario_activo
  before insert or update or delete on public.cambio_precio
  for each statement execute function public.exigir_usuario_activo();

-- ---- 2 y 4. Quién cambia precio/costo del producto + bitácora --------------
create or replace function public.vigilar_precio_producto()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_usuario uuid := auth.uid();
  v_dueno   boolean := v_usuario is null or public.has_rol('dueno_admin');
begin
  if tg_op = 'INSERT' then
    if new.costo is not null and not v_dueno then
      raise exception 'Solo el dueño puede capturar el costo de un producto.'
        using errcode = 'insufficient_privilege';
    end if;
    if new.precio is not null then
      insert into public.cambio_precio (tenant_id, producto_id, campo, antes, despues, usuario_id)
      values (new.tenant_id, new.id, 'precio', null, new.precio, v_usuario);
    end if;
    if new.costo is not null then
      insert into public.cambio_precio (tenant_id, producto_id, campo, antes, despues, usuario_id)
      values (new.tenant_id, new.id, 'costo', null, new.costo, v_usuario);
    end if;
    return new;
  end if;

  -- UPDATE
  if new.precio is distinct from old.precio then
    if not v_dueno then
      raise exception 'Solo el dueño puede cambiar el precio de un producto.'
        using errcode = 'insufficient_privilege';
    end if;
    insert into public.cambio_precio (tenant_id, producto_id, campo, antes, despues, usuario_id)
    values (new.tenant_id, new.id, 'precio', old.precio, new.precio, v_usuario);
  end if;
  if new.costo is distinct from old.costo then
    if not v_dueno then
      raise exception 'Solo el dueño puede cambiar el costo de un producto.'
        using errcode = 'insufficient_privilege';
    end if;
    insert into public.cambio_precio (tenant_id, producto_id, campo, antes, despues, usuario_id)
    values (new.tenant_id, new.id, 'costo', old.costo, new.costo, v_usuario);
  end if;
  return new;
end;
$$;
revoke execute on function public.vigilar_precio_producto() from public, anon, authenticated;

drop trigger if exists trg_vigilar_precio_producto on public.producto;
create trigger trg_vigilar_precio_producto
  after insert or update of precio, costo on public.producto
  for each row execute function public.vigilar_precio_producto();

-- ---- 3 y 4. Niveles de precio: solo el dueño, con bitácora -----------------
drop policy if exists precio_nivel_rw on public.precio_nivel;
create policy precio_nivel_select on public.precio_nivel for select to authenticated
  using (tenant_id = public.current_tenant_id());
create policy precio_nivel_write on public.precio_nivel for all to authenticated
  using (tenant_id = public.current_tenant_id() and public.has_rol('dueno_admin'))
  with check (tenant_id = public.current_tenant_id() and public.has_rol('dueno_admin'));

create or replace function public.vigilar_precio_nivel()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'DELETE' then
    insert into public.cambio_precio
      (tenant_id, producto_id, precio_nivel_id, campo, nivel_nombre, antes, despues, usuario_id)
    values (old.tenant_id, old.producto_id, old.id, 'nivel', old.nombre, old.precio, null, auth.uid());
    return old;
  end if;
  if tg_op = 'INSERT' or new.precio is distinct from old.precio then
    insert into public.cambio_precio
      (tenant_id, producto_id, precio_nivel_id, campo, nivel_nombre, antes, despues, usuario_id)
    values (new.tenant_id, new.producto_id, new.id, 'nivel', new.nombre,
            case when tg_op = 'INSERT' then null else old.precio end, new.precio, auth.uid());
  end if;
  return new;
end;
$$;
revoke execute on function public.vigilar_precio_nivel() from public, anon, authenticated;

drop trigger if exists trg_vigilar_precio_nivel on public.precio_nivel;
create trigger trg_vigilar_precio_nivel
  after insert or update of precio or delete on public.precio_nivel
  for each row execute function public.vigilar_precio_nivel();

-- ---- 5. Costos solo para el dueño ------------------------------------------
-- producto: se puede leer todo menos costo. (El INSERT/UPDATE por columna
-- de costo se queda: el dueño lo escribe y el trigger de arriba decide.)
revoke select on public.producto from authenticated;
grant select (id, tenant_id, codigo_barras, nombre, marca, presentacion, categoria,
              unidad_venta, precio, activo, created_at, updated_at, existencia,
              stock_minimo, vendido_por)
  on public.producto to authenticated;

-- venta_linea: todo menos el costo congelado.
revoke select on public.venta_linea from authenticated;
grant select (id, venta_id, tenant_id, producto_id, nombre, precio_unitario, cantidad,
              importe, created_at, nivel_precio)
  on public.venta_linea to authenticated;

-- Compras de proveedor: solo el dueño.
drop policy if exists compra_select on public.compra;
create policy compra_select on public.compra for select to authenticated
  using (tenant_id = public.current_tenant_id() and public.has_rol('dueno_admin'));
drop policy if exists compra_linea_select on public.compra_linea;
create policy compra_linea_select on public.compra_linea for select to authenticated
  using (tenant_id = public.current_tenant_id() and public.has_rol('dueno_admin'));

-- Costos del catálogo para el dueño: un solo jsonb {producto_id: costo}
-- (un valor, no filas: no lo corta el max_rows de PostgREST). Con _ids, solo
-- esos productos (para refrescar uno después de editarlo).
create or replace function public.costos_productos(_ids uuid[] default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v jsonb;
begin
  if not public.has_rol('dueno_admin') then
    raise exception 'Solo el dueño puede ver los costos.' using errcode = 'insufficient_privilege';
  end if;
  select coalesce(jsonb_object_agg(p.id, p.costo), '{}'::jsonb) into v
  from public.producto p
  where p.tenant_id = public.current_tenant_id() and p.costo is not null
    and (_ids is null or p.id = any(_ids));
  return v;
end;
$$;
revoke execute on function public.costos_productos(uuid[]) from public, anon;
grant execute on function public.costos_productos(uuid[]) to authenticated;

-- ajustar_inventario() regresa la fila completa de producto (con costo): ya
-- es solo del dueño, así que no expone nada nuevo.

-- ---- reporte_periodo(): ahora SECURITY DEFINER -----------------------------
-- Lee producto.costo y venta_linea.costo_unitario, que `authenticated` ya no
-- puede leer. Como definer se salta RLS: CADA tabla filtra por la tienda del
-- JWT a mano (v_tenant), y el candado de rol (has_rol, que exige usuario
-- activo) va primero. Mismas reglas que 20261209000003.
create or replace function public.reporte_periodo(
  _inicio timestamptz,
  _fin    timestamptz,
  _top    integer default 10
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_tenant      uuid := public.current_tenant_id();
  v_ventas      jsonb;
  v_pagos       jsonb;
  v_abonos      jsonb;
  v_ganancia    jsonb;
  v_top         jsonb;
  v_inventario  jsonb;
  v_por_cobrar  bigint;
begin
  if v_tenant is null or not public.has_rol('dueno_admin') then
    raise exception 'Solo el dueño puede ver los reportes.'
      using errcode = 'insufficient_privilege';
  end if;
  if _inicio is null or _fin is null or _fin <= _inicio then
    raise exception 'Periodo inválido.' using errcode = 'invalid_parameter_value';
  end if;
  if _top is null or _top < 1 or _top > 100 then
    raise exception 'El tope de más vendidos debe estar entre 1 y 100.'
      using errcode = 'invalid_parameter_value';
  end if;

  with ventas as (
    select v.id, v.total
    from public.venta v
    where v.tenant_id = v_tenant and v.estado = 'cobrada'
      and v.created_at >= _inicio and v.created_at < _fin
  )
  select jsonb_build_object(
           'numTickets',      count(*),
           'ventasIngreso',   coalesce(sum(x.total), 0),
           'creditoOtorgado', coalesce(sum(greatest(0, x.total - x.pagado)), 0)
         )
    into v_ventas
  from (
    select ve.id, ve.total, coalesce(sum(p.monto), 0) as pagado
    from ventas ve
    left join public.pago p on p.venta_id = ve.id and p.tenant_id = v_tenant
    group by ve.id, ve.total
  ) x;

  with ventas as (
    select v.id
    from public.venta v
    where v.tenant_id = v_tenant and v.estado = 'cobrada'
      and v.created_at >= _inicio and v.created_at < _fin
  )
  select coalesce(jsonb_object_agg(forma, monto), '{}'::jsonb) into v_pagos
  from (
    select p.forma, sum(p.monto) as monto
    from public.pago p
    join ventas ve on ve.id = p.venta_id
    where p.tenant_id = v_tenant
    group by p.forma
  ) x;

  select coalesce(jsonb_object_agg(forma, monto), '{}'::jsonb) into v_abonos
  from (
    select mc.forma,
           sum(case when mc.tipo = 'abono' then mc.monto else -mc.monto end) as monto
    from public.movimiento_cuenta mc
    where mc.tenant_id = v_tenant
      and mc.tipo in ('abono', 'reverso_abono')
      and mc.created_at >= _inicio
      and mc.created_at <  _fin
    group by mc.forma
  ) x;

  with lineas as (
    select l.precio_unitario, l.cantidad, l.costo_unitario, pr.costo as costo_actual
    from public.venta v
    join public.venta_linea l on l.venta_id = v.id and l.tenant_id = v_tenant
    left join public.producto pr on pr.id = l.producto_id and pr.tenant_id = v_tenant
    where v.tenant_id = v_tenant and v.estado = 'cobrada'
      and v.created_at >= _inicio and v.created_at < _fin
  )
  select jsonb_build_object(
           'monto', coalesce(sum(
             floor((precio_unitario - coalesce(costo_unitario, costo_actual)) * cantidad + 0.5)
           ) filter (where coalesce(costo_unitario, costo_actual) is not null), 0)::bigint,
           'totalLineas',       count(*),
           'lineasAproximadas', count(*) filter (where costo_unitario is null and costo_actual is not null),
           'lineasSinCosto',    count(*) filter (where costo_unitario is null and costo_actual is null)
         )
    into v_ganancia
  from lineas;

  with lineas as (
    select l.producto_id, l.nombre, l.cantidad, l.importe, pr.vendido_por, v.created_at
    from public.venta v
    join public.venta_linea l on l.venta_id = v.id and l.tenant_id = v_tenant
    left join public.producto pr on pr.id = l.producto_id and pr.tenant_id = v_tenant
    where v.tenant_id = v_tenant and v.estado = 'cobrada'
      and v.created_at >= _inicio and v.created_at < _fin
  )
  select coalesce(jsonb_agg(jsonb_build_object(
           'productoId', producto_id,
           'nombre',     nombre,
           'vendidoPor', vendido_por,
           'cantidad',   cantidad,
           'importe',    importe
         ) order by importe desc, nombre), '[]'::jsonb)
    into v_top
  from (
    select producto_id,
           (array_agg(nombre order by created_at desc))[1] as nombre,
           max(vendido_por) as vendido_por,
           sum(cantidad) as cantidad,
           sum(importe) as importe
    from lineas
    group by producto_id, case when producto_id is null then nombre end
    order by sum(importe) desc, 2
    limit _top
  ) x;

  select jsonb_build_object(
           'valorTotal', coalesce(sum(floor(p.existencia * p.costo + 0.5))
                                  filter (where p.costo is not null), 0)::bigint,
           'productosSinCosto', count(*) filter (where p.costo is null and p.existencia > 0),
           'stockBajo', coalesce(
             jsonb_agg(jsonb_build_object(
               'id', p.id, 'nombre', p.nombre,
               'existencia', p.existencia, 'stockMinimo', p.stock_minimo
             ) order by p.existencia, p.nombre)
             filter (where p.activo and p.stock_minimo is not null and p.existencia <= p.stock_minimo),
             '[]'::jsonb)
         )
    into v_inventario
  from public.producto p
  where p.tenant_id = v_tenant;

  select coalesce(sum(s.saldo), 0) into v_por_cobrar
  from public.saldo_cliente s
  where s.tenant_id = v_tenant and s.saldo > 0;

  return v_ventas || jsonb_build_object(
    'desglosePagos',         v_pagos,
    'desgloseAbonos',        v_abonos,
    'ganancia',              v_ganancia,
    'masVendidos',           v_top,
    'inventario',            v_inventario,
    'cuentasPorCobrarTotal', v_por_cobrar
  );
end;
$$;
revoke execute on function public.reporte_periodo(timestamptz, timestamptz, integer) from public, anon;
grant execute on function public.reporte_periodo(timestamptz, timestamptz, integer) to authenticated;
