-- ============================================================================
-- ENSOULVE Brasa — Reportes: ganancia honesta (costo congelado al vender)
--
-- Los reportes de ganancia necesitan el COSTO que tenía el producto AL MOMENTO
-- de venderse, no el costo actual — mismo principio que ya aplica
-- venta_linea.precio_unitario (snapshot histórico, ver 20260630000001): si el
-- proveedor sube el costo del frijol mañana, la ganancia de la venta de ayer
-- no debe moverse sola.
--
-- Cambios:
--   1. venta_linea.costo_unitario (centavos, nullable): las filas viejas no lo
--      tienen (no se puede reconstruir con certeza qué costo tenía el producto
--      en ese momento) — el reporte de ganancia cae a producto.costo ACTUAL
--      para esas filas y lo MARCA como aproximado (ver reportes/actions.ts).
--   2. crear_venta() (CREATE OR REPLACE, misma firma de 7 args — no hace falta
--      DROP): al insertar cada venta_linea, congela producto.costo en
--      costo_unitario. Si el producto no tiene costo definido, queda null (no
--      se inventa un costo). El candado de escritura de venta_linea no cambia:
--      su INSERT ya está revocado en bloque para `authenticated` desde
--      20260630000002_venta_solo_por_rpc.sql (no es un candado por columna,
--      así que la columna nueva ya nace protegida).
--   3. Índices para las consultas agregadas de /reportes: rango de fecha +
--      estado sobre venta, y producto_id sobre venta_linea (para agrupar "más
--      vendidos" y "ganancia por producto" sin escanear la tabla completa).
-- ============================================================================

alter table public.venta_linea add column if not exists costo_unitario integer; -- centavos; null = venta anterior a este cambio

create index if not exists idx_venta_estado_fecha
  on public.venta (tenant_id, estado, created_at);
create index if not exists idx_venta_linea_producto
  on public.venta_linea (tenant_id, producto_id);

-- --------------------------------------------------------------------------
-- crear_venta() — idéntica a 20260707000001_credito.sql, solo se agrega
-- costo_unitario al insert de venta_linea (una línea). Se reproduce el cuerpo
-- completo porque CREATE OR REPLACE reemplaza la función entera.
-- --------------------------------------------------------------------------
create or replace function public.crear_venta(
  _sucursal_id        uuid,
  _lineas             jsonb,
  _pagos              jsonb,
  _idempotencia       uuid default null,
  _creado_en          timestamptz default null,
  _cliente_id         uuid default null,
  _permitir_sobregiro boolean default false
)
returns public.venta
language plpgsql
security definer
set search_path = public
as $$
declare
  v_tenant_id     uuid := public.current_tenant_id();
  v_venta_id      uuid := gen_random_uuid();
  v_idempotencia  uuid := coalesce(_idempotencia, gen_random_uuid());
  v_creado_en     timestamptz := coalesce(_creado_en, now());
  v_turno_id      uuid;
  v_folio         text;
  v_subtotal      integer := 0;
  v_total_pagos   integer := 0;
  v_credito_monto integer := 0;
  v_linea         jsonb;
  v_pago          jsonb;
  v_producto      public.producto%rowtype;
  v_cliente       public.cliente%rowtype;
  v_saldo_actual  integer;
  v_saldo_nuevo   integer;
  v_cantidad      numeric;
  v_importe       integer;
  v_monto         integer;
  v_recibido      integer;
  v_forma         text;
  v_venta         public.venta%rowtype;
begin
  if v_tenant_id is null then
    raise exception 'Sin tenant en la sesión.';
  end if;

  -- Reintento idempotente ANTES de cualquier escritura (folio/líneas/inventario
  -- /cargo): un reintento nunca duplica venta ni cargo.
  if _idempotencia is not null then
    select * into v_venta from public.venta
     where tenant_id = v_tenant_id and idempotencia = _idempotencia;
    if found then
      return v_venta;
    end if;
  end if;

  if _lineas is null or jsonb_array_length(_lineas) = 0 then
    raise exception 'El carrito está vacío.';
  end if;
  if _pagos is null or jsonb_array_length(_pagos) = 0 then
    raise exception 'Falta registrar la forma de pago.';
  end if;

  -- Cliente (si se indicó): validar tenant + activo ANTES de fijar cliente_id.
  if _cliente_id is not null then
    select * into v_cliente from public.cliente
     where id = _cliente_id and tenant_id = v_tenant_id and activo = true;
    if not found then
      raise exception 'Cliente no encontrado o inactivo.';
    end if;
  end if;

  -- Turno: mejor esfuerzo por la hora real (v_creado_en). Prefiere un turno
  -- ABIERTO ante empate de tiempo.
  select id into v_turno_id
    from public.turno
   where tenant_id = v_tenant_id
     and cajero_id is not distinct from auth.uid()
     and v_creado_en >= apertura
     and (cierre is null or v_creado_en <= cierre)
   order by (cierre is null) desc, apertura desc
   limit 1;

  -- Folio atómico.
  insert into public.folio_contador (tenant_id, siguiente)
  values (v_tenant_id, 1)
  on conflict (tenant_id) do update
    set siguiente = public.folio_contador.siguiente + 1
  returning 'C1-' || lpad(siguiente::text, 6, '0') into v_folio;

  insert into public.venta
    (id, tenant_id, sucursal_id, cajero_id, folio, estado, subtotal, total, idempotencia, created_at, turno_id, cliente_id)
  values
    (v_venta_id, v_tenant_id, _sucursal_id, auth.uid(), v_folio, 'cobrada', 0, 0, v_idempotencia, v_creado_en, v_turno_id, _cliente_id)
  returning * into v_venta;

  -- Líneas: precio y COSTO siempre del catálogo, congelados al momento de
  -- vender (ni el uno ni el otro se recalculan después). Redondeo de peso a 3
  -- decimales ANTES del importe, unidad exige entero, se descuenta existencia
  -- y se deja rastro de inventario.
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

    if v_producto.vendido_por = 'unidad' then
      if v_cantidad <> trunc(v_cantidad) then
        raise exception 'El producto "%" se vende por unidad (no acepta decimales).', v_producto.nombre;
      end if;
    elsif v_producto.vendido_por = 'peso' then
      v_cantidad := round(v_cantidad, 3);
      if v_cantidad <= 0 then
        raise exception 'Peso inválido para "%" (redondea a 0 kg).', v_producto.nombre;
      end if;
      if v_cantidad > 999.999 then
        raise exception 'Peso excesivo para "%". Máximo permitido: 999.999 kg.', v_producto.nombre;
      end if;
    end if;

    v_importe := round(v_producto.precio * v_cantidad);
    v_subtotal := v_subtotal + v_importe;

    insert into public.venta_linea
      (venta_id, tenant_id, producto_id, nombre, precio_unitario, costo_unitario, cantidad, importe, created_at)
    values
      (v_venta_id, v_tenant_id, v_producto.id, v_producto.nombre, v_producto.precio, v_producto.costo, v_cantidad, v_importe, v_creado_en);

    update public.producto
       set existencia = existencia - v_cantidad
     where id = v_producto.id;

    insert into public.movimiento_inventario
      (tenant_id, producto_id, venta_id, tipo, cantidad, usuario_id, created_at)
    values
      (v_tenant_id, v_producto.id, v_venta_id, 'venta', -v_cantidad, auth.uid(), v_creado_en);
  end loop;

  -- Pagos: 'credito' NO genera fila en `pago` (se acumula para el cargo); las
  -- formas reales sí. Se valida forma, recibido en efectivo, y se calcula cambio.
  for v_pago in select * from jsonb_array_elements(_pagos)
  loop
    v_forma := v_pago ->> 'forma';
    v_monto := (v_pago ->> 'monto')::integer;
    if v_monto is null or v_monto <= 0 then
      raise exception 'Monto de pago inválido.';
    end if;

    if v_forma = 'credito' then
      if _cliente_id is null then
        raise exception 'La venta a crédito requiere un cliente.';
      end if;
      v_credito_monto := v_credito_monto + v_monto;
    elsif v_forma in ('efectivo', 'tarjeta', 'transferencia') then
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
      insert into public.pago (venta_id, tenant_id, forma, monto, recibido, cambio, created_at)
      values (
        v_venta_id, v_tenant_id, v_forma, v_monto,
        case when v_forma = 'efectivo' then v_recibido else null end,
        case when v_forma = 'efectivo' then v_recibido - v_monto else null end,
        v_creado_en
      );
    else
      raise exception 'Forma de pago inválida: %', v_forma;
    end if;
  end loop;

  -- Conciliación: pagos reales + parte a crédito debe cuadrar con el subtotal.
  if v_total_pagos + v_credito_monto <> v_subtotal then
    raise exception 'El pago (%) más el crédito (%) no coincide con el total de la venta (%).',
      v_total_pagos, v_credito_monto, v_subtotal;
  end if;

  -- Crédito: bloquea la fila del cliente, valida el límite y registra el cargo.
  if v_credito_monto > 0 then
    select * into v_cliente from public.cliente
     where id = _cliente_id and tenant_id = v_tenant_id and activo = true
     for update;
    if not found then
      raise exception 'Cliente no encontrado o inactivo.';
    end if;

    select coalesce(sum(case when tipo = 'cargo' then monto else -monto end), 0)
      into v_saldo_actual
      from public.movimiento_cuenta
     where tenant_id = v_tenant_id and cliente_id = _cliente_id;
    v_saldo_nuevo := v_saldo_actual + v_credito_monto;

    if v_cliente.limite_credito is not null
       and v_saldo_nuevo > v_cliente.limite_credito
       and not _permitir_sobregiro then
      raise exception 'La venta excede el límite de crédito de "%": el saldo quedaría en % (límite %).',
        v_cliente.nombre, v_saldo_nuevo, v_cliente.limite_credito;
    end if;

    insert into public.movimiento_cuenta
      (tenant_id, cliente_id, venta_id, turno_id, tipo, monto, forma, cajero_id, created_at)
    values
      (v_tenant_id, _cliente_id, v_venta_id, v_turno_id, 'cargo', v_credito_monto, null, auth.uid(), v_creado_en);
  end if;

  update public.venta
     set subtotal = v_subtotal, total = v_subtotal
   where id = v_venta_id
  returning * into v_venta;

  return v_venta;
end;
$$;

grant execute on function public.crear_venta(uuid, jsonb, jsonb, uuid, timestamptz, uuid, boolean) to authenticated;
