-- ============================================================================
-- ENSOULVE Brasa — Venta por peso: redondeo determinista antes del importe
--
-- 20260706000002 valida el tope de 999.999 kg pero usa v_cantidad SIN redondear
-- para calcular v_importe, y luego inserta esa misma v_cantidad sin redondear
-- en venta_linea (columna numeric(12,3), que la trunca/redondea EN SILENCIO al
-- guardar). Eso deja el importe cobrado calculado sobre un número distinto al
-- que finalmente queda guardado como cantidad — ej. 1.2344 kg cobra
-- round(precio * 1.2344) pero la columna guarda 1.234, así que el importe ya
-- no corresponde a cantidad * precio con la cantidad realmente registrada.
--
-- Esta migración redondea v_cantidad a 3 decimales para 'peso' ANTES de
-- calcular v_importe (y antes de la validación del tope), y rechaza cualquier
-- peso que redondee a 0 kg (ej. 0.0004 kg no es un peso vendible).
-- ============================================================================

create or replace function public.crear_venta(
  _sucursal_id  uuid,
  _lineas       jsonb,
  _pagos        jsonb,
  _idempotencia uuid default null,
  _creado_en    timestamptz default null
)
returns public.venta
language plpgsql
security definer
set search_path = public
as $$
declare
  v_tenant_id    uuid := public.current_tenant_id();
  v_venta_id     uuid := gen_random_uuid();
  v_idempotencia uuid := coalesce(_idempotencia, gen_random_uuid());
  v_creado_en    timestamptz := coalesce(_creado_en, now());
  v_turno_id     uuid;
  v_folio        text;
  v_subtotal     integer := 0;
  v_total_pagos  integer := 0;
  v_linea        jsonb;
  v_pago         jsonb;
  v_producto     public.producto%rowtype;
  v_cantidad     numeric;
  v_importe      integer;
  v_monto        integer;
  v_recibido     integer;
  v_forma        text;
  v_venta        public.venta%rowtype;
begin
  if v_tenant_id is null then
    raise exception 'Sin tenant en la sesión.';
  end if;

  if _idempotencia is not null then
    select * into v_venta
      from public.venta
     where tenant_id = v_tenant_id
       and idempotencia = _idempotencia;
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

  select id into v_turno_id
    from public.turno
   where tenant_id = v_tenant_id
     and cajero_id is not distinct from auth.uid()
     and v_creado_en >= apertura
     and (cierre is null or v_creado_en <= cierre)
   order by apertura desc
   limit 1;

  insert into public.folio_contador (tenant_id, siguiente)
  values (v_tenant_id, 1)
  on conflict (tenant_id) do update
    set siguiente = public.folio_contador.siguiente + 1
  returning 'C1-' || lpad(siguiente::text, 6, '0') into v_folio;

  insert into public.venta
    (id, tenant_id, sucursal_id, cajero_id, folio, estado, subtotal, total, idempotencia, created_at, turno_id)
  values
    (v_venta_id, v_tenant_id, _sucursal_id, auth.uid(), v_folio, 'cobrada', 0, 0, v_idempotencia, v_creado_en, v_turno_id)
  returning * into v_venta;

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
      -- Redondear ANTES de calcular el importe y de validar el tope: así el
      -- importe cobrado siempre corresponde exactamente a la cantidad que
      -- queda guardada en venta_linea (mismo valor con 3 decimales en ambos).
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
      (venta_id, tenant_id, producto_id, nombre, precio_unitario, cantidad, importe, created_at)
    values
      (v_venta_id, v_tenant_id, v_producto.id, v_producto.nombre, v_producto.precio, v_cantidad, v_importe, v_creado_en);

    update public.producto
       set existencia = existencia - v_cantidad
     where id = v_producto.id;

    insert into public.movimiento_inventario
      (tenant_id, producto_id, venta_id, tipo, cantidad, usuario_id, created_at)
    values
      (v_tenant_id, v_producto.id, v_venta_id, 'venta', -v_cantidad, auth.uid(), v_creado_en);
  end loop;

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

    insert into public.pago (venta_id, tenant_id, forma, monto, recibido, cambio, created_at)
    values (
      v_venta_id, v_tenant_id, v_forma, v_monto,
      case when v_forma = 'efectivo' then v_recibido else null end,
      case when v_forma = 'efectivo' then v_recibido - v_monto else null end,
      v_creado_en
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
