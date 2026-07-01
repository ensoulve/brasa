-- ============================================================================
-- ENSOULVE Brasa — Idempotencia + marca de tiempo para venta offline
-- (Sprint 4 · E3, Offline + sincronización).
--
-- El cajero puede cobrar sin internet; la venta se guarda en una cola local
-- (IndexedDB) y se reintenta al reconectar. Dos garantías nuevas necesarias
-- para que "no duplicar ni perder" sea cierto también del lado servidor (no
-- solo de buena fe del cliente):
--
-- 1) Idempotencia: cada venta encolada lleva una clave (_idempotencia, UUID
--    generado una sola vez por el cliente al encolar) que viaja igual en
--    cada reintento. Si un reintento llega después de que el intento
--    anterior YA se hubiera confirmado en el servidor (p. ej. la conexión se
--    cortó justo después del commit, antes de que la respuesta llegara al
--    cliente), crear_venta() detecta la venta ya existente por
--    (tenant_id, idempotencia) y la regresa tal cual, SIN volver a
--    procesarla — así nunca se inserta dos veces la misma venta.
--
-- 2) Marca de tiempo real: _creado_en permite que una venta offline conserve
--    la hora en que el cajero realmente cobró (no la hora en que el
--    navegador logró reconectar y sincronizar), para que reportes/orden
--    cronológico salgan correctos. Esto NO es fusión de conflictos — cada
--    venta offline es una fila nueva e independiente, no una edición
--    compartida con otra; "resolución de conflictos" aquí se reduce
--    exactamente a estas dos garantías (idempotencia + timestamp real), no
--    hay lógica de merge que buscar en ningún otro lado.
--
-- Ambos parámetros son opcionales (default null) para no romper la firma
-- 3-args usada hoy por el flujo en línea normal — pero OJO: el GRANT de
-- ejecución es por firma completa, así que hay que re-otorgarlo sobre los
-- 5 parámetros o PostgREST no podrá invocar la función (ver abajo).
-- ============================================================================

alter table public.venta
  add column if not exists idempotencia uuid not null default gen_random_uuid();

create unique index if not exists idx_venta_tenant_idempotencia
  on public.venta (tenant_id, idempotencia);

-- La identidad de una función en Postgres incluye la lista de tipos de sus
-- parámetros — agregar 2 parámetros (aunque tengan default) NO "reemplaza"
-- la función de 3 args vía CREATE OR REPLACE, crea una SOBRECARGA nueva al
-- lado de la vieja. Con las dos coexistiendo, una llamada con exactamente 3
-- argumentos puede volverse ambigua para PostgREST (¿la de 3, o la de 5 con
-- los últimos 2 rellenados por default?). Se tira la firma vieja primero
-- para que solo quede una función posible.
drop function if exists public.crear_venta(uuid, jsonb, jsonb);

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
  v_tenant_id   uuid := public.current_tenant_id();
  v_venta_id    uuid := gen_random_uuid();
  v_idempotencia uuid := coalesce(_idempotencia, gen_random_uuid());
  v_creado_en   timestamptz := coalesce(_creado_en, now());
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

  -- Reintento idempotente: si esta venta ya se procesó (misma clave para
  -- este tenant), regresarla tal cual sin volver a tocar folio/líneas/pago.
  -- Debe ir ANTES de incrementar folio_contador: si el early-return fuera
  -- después, cada reintento de una venta ya sincronizada quemaría un folio
  -- extra, dejando huecos visibles en la numeración sin motivo real.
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

  -- Folio atómico: upsert + incremento en una sola sentencia.
  insert into public.folio_contador (tenant_id, siguiente)
  values (v_tenant_id, 1)
  on conflict (tenant_id) do update
    set siguiente = public.folio_contador.siguiente + 1
  returning 'C1-' || lpad(siguiente::text, 6, '0') into v_folio;

  insert into public.venta
    (id, tenant_id, sucursal_id, cajero_id, folio, estado, subtotal, total, idempotencia, created_at)
  values
    (v_venta_id, v_tenant_id, _sucursal_id, auth.uid(), v_folio, 'cobrada', 0, 0, v_idempotencia, v_creado_en)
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
      (venta_id, tenant_id, producto_id, nombre, precio_unitario, cantidad, importe, created_at)
    values
      (v_venta_id, v_tenant_id, v_producto.id, v_producto.nombre, v_producto.precio, v_cantidad, v_importe, v_creado_en);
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

-- El GRANT es por firma completa: al cambiar de 3 a 5 parámetros, el grant
-- viejo sobre (uuid, jsonb, jsonb) queda huérfano (no aplica a ningún
-- objeto). Sin este re-grant, PostgREST fallaría con "permission denied for
-- function" pese a que la migración corra sin error.
grant execute on function public.crear_venta(uuid, jsonb, jsonb, uuid, timestamptz) to authenticated;
