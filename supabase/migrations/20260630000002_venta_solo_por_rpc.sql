-- ============================================================================
-- ENSOULVE Brasa — Cierra el candado de escritura de venta (hallazgo de
-- revisión de código, 30-jun-2026, post-Sprint 3).
--
-- Problema: las políticas RLS de venta/venta_linea/pago/folio_contador daban
-- INSERT/UPDATE a CUALQUIER usuario autenticado del tenant, sin pasar por
-- crear_venta(). Un cajero podía, desde el navegador, escribir directo por
-- PostgREST (p. ej. `supabase.from('venta').update({ total: 1 })`) y alterar
-- o fabricar una venta sin que el RPC recalculara ni validara nada —
-- anulando la garantía de "crear_venta() es la única puerta de escritura"
-- que el propio Sprint 3 declaraba.
--
-- Arreglo: crear_venta() pasa a SECURITY DEFINER. Es seguro porque la función
-- YA deriva todo de current_tenant_id()/auth.uid() (leídos del JWT vía GUC de
-- sesión, no cambian con el contexto de seguridad de la función) y nunca
-- dependió de RLS para su propio aislamiento — cada INSERT ya llevaba
-- tenant_id explícito. Con esto, el rol `authenticated` pierde el permiso de
-- escribir estas tablas directo; solo la función (que corre con privilegios
-- del dueño) puede hacerlo. Nada cambia para la app: sigue llamando al mismo
-- RPC igual que antes.
-- ============================================================================

revoke insert, update on public.venta        from authenticated;
revoke insert         on public.venta_linea  from authenticated;
revoke insert         on public.pago         from authenticated;
revoke select, insert, update on public.folio_contador from authenticated;

drop policy if exists venta_insert       on public.venta;
drop policy if exists venta_update       on public.venta;
drop policy if exists venta_linea_insert on public.venta_linea;
drop policy if exists pago_insert        on public.pago;
drop policy if exists folio_contador_rw  on public.folio_contador;

-- folio_contador es un detalle interno de crear_venta(): nadie más lo lee ni
-- lo escribe, así que se queda sin ninguna política (RLS ya estaba activo).

create or replace function public.crear_venta(
  _sucursal_id uuid,
  _lineas      jsonb,
  _pagos       jsonb
)
returns public.venta
language plpgsql
security definer
set search_path = public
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
