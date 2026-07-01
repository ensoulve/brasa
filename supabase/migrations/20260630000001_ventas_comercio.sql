-- ============================================================================
-- ENSOULVE Brasa — Cobro de mostrador, vertical Comercio (Sprint 3 · E2)
-- Modelo: venta (encabezado) -> venta_linea (1 fila por producto) -> pago (1+).
-- El carrito vive en el cliente (React); solo el cobro final toca la base,
-- vía la función crear_venta() que es la ÚNICA puerta de escritura: recalcula
-- precios desde public.producto (nunca confía en el total que manda el cliente)
-- y es atómica (folio, líneas y pago se confirman juntos o no se confirma nada).
-- Precios en centavos. IVA incluido (PRD §5.4) — el campo queda listo para
-- volverse configurable por tenant cuando haya más de un giro.
-- ============================================================================

-- --------------------------------------------------------------------------
-- folio_contador — un consecutivo por tenant. El folio es "C1-000123";
-- "C1" es la estación (hoy fija; Sprint 5/6 la hace dinámica con turnos).
-- --------------------------------------------------------------------------
create table if not exists public.folio_contador (
  tenant_id uuid primary key references public.tenant(id) on delete cascade,
  siguiente integer not null default 0
);

alter table public.folio_contador enable row level security;
grant select, insert, update on public.folio_contador to authenticated;

drop policy if exists folio_contador_rw on public.folio_contador;
create policy folio_contador_rw on public.folio_contador
  for all to authenticated
  using (tenant_id = public.current_tenant_id())
  with check (tenant_id = public.current_tenant_id());

-- --------------------------------------------------------------------------
-- venta — encabezado de la transacción de cobro.
-- --------------------------------------------------------------------------
create table if not exists public.venta (
  id          uuid primary key default gen_random_uuid(),
  tenant_id   uuid not null references public.tenant(id) on delete cascade,
  sucursal_id uuid references public.sucursal(id),
  cajero_id   uuid references public.perfil(id),
  folio       text not null,
  estado      text not null default 'cobrada' check (estado in ('cobrada', 'cancelada')),
  subtotal    integer not null default 0,  -- centavos, IVA incluido
  total       integer not null default 0,  -- centavos (= subtotal; sin descuentos en v1)
  created_at  timestamptz not null default now(),
  unique (tenant_id, folio)
);
create index if not exists idx_venta_tenant on public.venta (tenant_id, created_at desc);

-- --------------------------------------------------------------------------
-- venta_linea — snapshot del producto y precio al momento de vender
-- (si el precio del catálogo cambia después, el ticket histórico no se mueve).
-- --------------------------------------------------------------------------
create table if not exists public.venta_linea (
  id              uuid primary key default gen_random_uuid(),
  venta_id        uuid not null references public.venta(id) on delete cascade,
  tenant_id       uuid not null references public.tenant(id) on delete cascade,
  producto_id     uuid references public.producto(id),
  nombre          text not null,
  precio_unitario integer not null,        -- centavos
  cantidad        numeric(12,3) not null default 1,
  importe         integer not null,        -- centavos = round(precio_unitario * cantidad)
  created_at      timestamptz not null default now()
);
create index if not exists idx_venta_linea_venta on public.venta_linea (venta_id);

-- --------------------------------------------------------------------------
-- pago — forma de pago de la venta (un registro por forma; v1 = un pago por venta).
-- --------------------------------------------------------------------------
create table if not exists public.pago (
  id         uuid primary key default gen_random_uuid(),
  venta_id   uuid not null references public.venta(id) on delete cascade,
  tenant_id  uuid not null references public.tenant(id) on delete cascade,
  forma      text not null check (forma in ('efectivo', 'tarjeta', 'transferencia')),
  monto      integer not null,   -- centavos
  recibido   integer,            -- centavos; solo efectivo
  cambio     integer,            -- centavos; solo efectivo
  created_at timestamptz not null default now()
);
create index if not exists idx_pago_venta on public.pago (venta_id);

-- --------------------------------------------------------------------------
-- RLS — mismo patrón que el resto: aislamiento por tenant_id.
-- Sin DELETE ni UPDATE en venta_linea/pago (historial operativo inmutable,
-- Modelo_de_Datos §0). venta permite UPDATE aquí para que crear_venta()
-- cierre el total — pero ver 20260630000002_venta_solo_por_rpc.sql: ese
-- permiso de UPDATE se le RETIRA a `authenticated` (solo crear_venta(),
-- ahora SECURITY DEFINER, puede escribir). Un futuro "cancelar venta" deberá
-- ser otra función SECURITY DEFINER, NO un update directo desde el cliente.
-- --------------------------------------------------------------------------
alter table public.venta        enable row level security;
alter table public.venta_linea  enable row level security;
alter table public.pago         enable row level security;

grant select, insert, update on public.venta        to authenticated;
grant select, insert         on public.venta_linea   to authenticated;
grant select, insert         on public.pago          to authenticated;

drop policy if exists venta_select on public.venta;
create policy venta_select on public.venta
  for select to authenticated
  using (tenant_id = public.current_tenant_id());

drop policy if exists venta_insert on public.venta;
create policy venta_insert on public.venta
  for insert to authenticated
  with check (tenant_id = public.current_tenant_id());

drop policy if exists venta_update on public.venta;
create policy venta_update on public.venta
  for update to authenticated
  using (tenant_id = public.current_tenant_id())
  with check (tenant_id = public.current_tenant_id());

drop policy if exists venta_linea_select on public.venta_linea;
create policy venta_linea_select on public.venta_linea
  for select to authenticated
  using (tenant_id = public.current_tenant_id());

drop policy if exists venta_linea_insert on public.venta_linea;
create policy venta_linea_insert on public.venta_linea
  for insert to authenticated
  with check (tenant_id = public.current_tenant_id());

drop policy if exists pago_select on public.pago;
create policy pago_select on public.pago
  for select to authenticated
  using (tenant_id = public.current_tenant_id());

drop policy if exists pago_insert on public.pago;
create policy pago_insert on public.pago
  for insert to authenticated
  with check (tenant_id = public.current_tenant_id());

-- --------------------------------------------------------------------------
-- crear_venta() — única puerta de escritura del cobro. Aquí nace como
-- SECURITY INVOKER (corre con el rol del cajero, respeta RLS). *** SUPERADO
-- por 20260630000002_venta_solo_por_rpc.sql: pasó a SECURITY DEFINER porque
-- las políticas de abajo (venta_insert/venta_update/venta_linea_insert/
-- pago_insert) permitían que CUALQUIER autenticado escribiera estas tablas
-- directo por PostgREST, sin pasar por esta función — ver esa migración
-- para el razonamiento completo. La versión vigente de la función vive ahí,
-- no aquí (CREATE OR REPLACE la reemplaza por completo). ***
--
-- _lineas: jsonb [{ "producto_id": uuid, "cantidad": numeric }, ...]
-- _pagos:  jsonb [{ "forma": "efectivo"|"tarjeta"|"transferencia",
--                    "monto": integer, "recibido": integer|null }]
--
-- Recalcula todo desde public.producto (nunca confía en precios/totales que
-- mande el cliente). Si algo no cuadra, hace RAISE EXCEPTION y Postgres
-- revierte todo el efecto de la función (atómico).
-- --------------------------------------------------------------------------
create or replace function public.crear_venta(
  _sucursal_id uuid,
  _lineas      jsonb,
  _pagos       jsonb
)
returns public.venta
language plpgsql
as $$
declare
  v_tenant_id   uuid := public.current_tenant_id();
  v_venta_id    uuid := gen_random_uuid();
  v_folio       text;
  v_subtotal    integer := 0;
  v_total_pagos integer := 0;
  v_linea       jsonb;
  v_pago        jsonb;
  v_producto    public.producto%rowtype;
  v_cantidad    numeric;
  v_importe     integer;
  v_monto       integer;
  v_recibido    integer;
  v_forma       text;
  v_venta       public.venta%rowtype;
begin
  if v_tenant_id is null then
    raise exception 'Sin tenant en la sesión.';
  end if;

  if _lineas is null or jsonb_array_length(_lineas) = 0 then
    raise exception 'El carrito está vacío.';
  end if;
  if _pagos is null or jsonb_array_length(_pagos) = 0 then
    raise exception 'Falta registrar la forma de pago.';
  end if;

  -- Folio atómico: upsert + incremento en una sola sentencia.
  insert into public.folio_contador (tenant_id, siguiente)
  values (v_tenant_id, 1)
  on conflict (tenant_id) do update
    set siguiente = public.folio_contador.siguiente + 1
  returning 'C1-' || lpad(siguiente::text, 6, '0') into v_folio;

  insert into public.venta (id, tenant_id, sucursal_id, cajero_id, folio, estado, subtotal, total)
  values (v_venta_id, v_tenant_id, _sucursal_id, auth.uid(), v_folio, 'cobrada', 0, 0)
  returning * into v_venta;

  -- Líneas: precio SIEMPRE leído de producto, no del payload del cliente.
  for v_linea in select * from jsonb_array_elements(_lineas)
  loop
    select * into v_producto
      from public.producto
     where id = (v_linea ->> 'producto_id')::uuid
       and tenant_id = v_tenant_id
       and activo = true;

    if not found then
      raise exception 'Producto % no encontrado o inactivo.', v_linea ->> 'producto_id';
    end if;
    if v_producto.precio is null then
      raise exception 'El producto "%" no tiene precio fijado.', v_producto.nombre;
    end if;

    v_cantidad := coalesce((v_linea ->> 'cantidad')::numeric, 1);
    if v_cantidad <= 0 then
      raise exception 'Cantidad inválida para "%".', v_producto.nombre;
    end if;

    v_importe := round(v_producto.precio * v_cantidad);
    v_subtotal := v_subtotal + v_importe;

    insert into public.venta_linea
      (venta_id, tenant_id, producto_id, nombre, precio_unitario, cantidad, importe)
    values
      (v_venta_id, v_tenant_id, v_producto.id, v_producto.nombre, v_producto.precio, v_cantidad, v_importe);
  end loop;

  -- Pagos: valida forma, recibido >= monto en efectivo, calcula cambio.
  for v_pago in select * from jsonb_array_elements(_pagos)
  loop
    v_forma := v_pago ->> 'forma';
    if v_forma not in ('efectivo', 'tarjeta', 'transferencia') then
      raise exception 'Forma de pago inválida: %', v_forma;
    end if;

    v_monto := (v_pago ->> 'monto')::integer;
    if v_monto <= 0 then
      raise exception 'Monto de pago inválido.';
    end if;
    v_total_pagos := v_total_pagos + v_monto;

    v_recibido := nullif(v_pago ->> 'recibido', '')::integer;
    if v_forma = 'efectivo' then
      if v_recibido is null then
        raise exception 'Falta el monto recibido para el pago en efectivo.';
      end if;
      if v_recibido < v_monto then
        raise exception 'El monto recibido es menor al total a pagar.';
      end if;
    end if;

    insert into public.pago (venta_id, tenant_id, forma, monto, recibido, cambio)
    values (
      v_venta_id, v_tenant_id, v_forma, v_monto,
      case when v_forma = 'efectivo' then v_recibido else null end,
      case when v_forma = 'efectivo' then v_recibido - v_monto else null end
    );
  end loop;

  if v_total_pagos <> v_subtotal then
    raise exception 'El pago (%) no coincide con el total de la venta (%).', v_total_pagos, v_subtotal;
  end if;

  update public.venta
     set subtotal = v_subtotal, total = v_subtotal
   where id = v_venta_id
  returning * into v_venta;

  return v_venta;
end;
$$;

grant execute on function public.crear_venta(uuid, jsonb, jsonb) to authenticated;
