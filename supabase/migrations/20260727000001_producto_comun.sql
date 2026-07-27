-- ============================================================================
-- ENSOULVE Brasa — Sprint 14 (Parte A): Producto común ("Varios")
--
-- Artículos de bajo valor/rotación (chicles, dulces) que no vale la pena
-- registrar en catálogo — paridad con Eleventa (Ctrl+P / "Art. común" en su
-- UI; aquí es un botón, sin F-keys/combos, ver Mapa_de_Teclas_Decisiones.md).
-- Plan: docs/06-entrega/Sprint_14_Producto_Comun_Verificador_Precios.md §Parte A.
--
-- Cambios:
--   1. crear_venta() (CREATE OR REPLACE, MISMA firma de 7 args): cada línea
--      puede traer "generico": true en vez de producto_id. Si es explícito
--      true, exige descripcion/precio_unitario/cantidad del CLIENTE (única
--      excepción documentada a "el precio siempre sale del catálogo" — nunca
--      se infiere "genérico" de que falte producto_id, para que un bug de
--      frontend no cuele un precio libre por accidente). Sin inventario: no
--      descuenta existencia, no genera movimiento_inventario, como Eleventa.
--      Cantidad debe ser un número ENTERO (no hay "vendido_por" que lo decida
--      para una línea sin producto — decisión de alcance de este sprint, no
--      pedida explícita por el plan, pero necesaria para que la devolución de
--      abajo no choque con el chequeo de "vendido por unidad, sin decimales"
--      que aplica cuando vendido_por sale null).
--   2. registrar_devolucion() (CREATE OR REPLACE, MISMA firma): bug real
--      encontrado en el plan (§A.3) — hoy, si venta_linea.producto_id es
--      null, el `insert into movimiento_inventario` truena la transacción
--      completa porque esa columna es NOT NULL (el `update producto` no
--      truena, 0 filas afectadas, pero es trabajo de más). Ahora, cuando
--      producto_id es null, se salta ambas escrituras de inventario — la
--      devolucion_linea y el reembolso se registran igual.
-- ============================================================================

-- ---- 1. crear_venta() con soporte de líneas genéricas ----------------------
-- Idéntica a 20260709000001_niveles_precio.sql; el ÚNICO cambio es la rama
-- nueva al inicio del loop de líneas para "generico": true. Se reproduce el
-- cuerpo completo porque CREATE OR REPLACE reemplaza la función entera.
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
  v_tenant_id       uuid := public.current_tenant_id();
  v_venta_id        uuid := gen_random_uuid();
  v_idempotencia    uuid := coalesce(_idempotencia, gen_random_uuid());
  v_creado_en       timestamptz := coalesce(_creado_en, now());
  v_turno_id        uuid;
  v_folio           text;
  v_subtotal        integer := 0;
  v_total_pagos     integer := 0;
  v_credito_monto   integer := 0;
  v_linea           jsonb;
  v_pago            jsonb;
  v_producto        public.producto%rowtype;
  v_cliente         public.cliente%rowtype;
  v_saldo_actual    integer;
  v_saldo_nuevo     integer;
  v_cantidad        numeric;
  v_importe         integer;
  v_monto           integer;
  v_recibido        integer;
  v_forma           text;
  v_venta           public.venta%rowtype;
  -- Niveles de precio (Sprint 9A):
  v_nivel_id        uuid;
  v_nivel           public.precio_nivel%rowtype;
  v_precio_aplicado integer;
  v_nivel_nombre    text;
  -- Producto común (Sprint 14):
  v_generico        boolean;
  v_descripcion     text;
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
  -- vender (ni el uno ni el otro se recalculan después). El PRECIO puede venir
  -- de un nivel forzado (nivel_id): se recobra del catálogo, jamás del cliente.
  -- Redondeo de peso a 3 decimales ANTES del importe, unidad exige entero, se
  -- descuenta existencia y se deja rastro de inventario.
  for v_linea in select * from jsonb_array_elements(_lineas)
  loop
    -- Producto común (Sprint 14): "generico" debe ser explícitamente true —
    -- nunca se infiere de la ausencia de producto_id. Precio y descripción
    -- vienen del cliente (única excepción documentada al candado), acotados
    -- con topes explícitos. Sin catálogo que consultar: sin inventario.
    v_generico := coalesce((v_linea ->> 'generico')::boolean, false);

    if v_generico then
      v_descripcion := trim(v_linea ->> 'descripcion');
      if v_descripcion is null or v_descripcion = '' then
        raise exception 'Falta la descripción del producto libre.';
      end if;
      if length(v_descripcion) > 60 then
        raise exception 'La descripción del producto libre no puede pasar de 60 caracteres.';
      end if;

      v_precio_aplicado := nullif(v_linea ->> 'precio_unitario', '')::integer;
      if v_precio_aplicado is null or v_precio_aplicado <= 0 then
        raise exception 'Precio inválido para "%".', v_descripcion;
      end if;
      if v_precio_aplicado > 99999900 then
        raise exception 'El precio de "%" excede el máximo permitido ($999,999.00).', v_descripcion;
      end if;

      v_cantidad := coalesce((v_linea ->> 'cantidad')::numeric, 1);
      if v_cantidad <= 0 then
        raise exception 'Cantidad inválida para "%".', v_descripcion;
      end if;
      if v_cantidad <> trunc(v_cantidad) then
        raise exception 'La cantidad de "%" debe ser un número entero.', v_descripcion;
      end if;

      v_importe := round(v_precio_aplicado * v_cantidad);
      v_subtotal := v_subtotal + v_importe;

      insert into public.venta_linea
        (venta_id, tenant_id, producto_id, nombre, precio_unitario, costo_unitario, cantidad, importe, nivel_precio, created_at)
      values
        (v_venta_id, v_tenant_id, null, v_descripcion, v_precio_aplicado, null, v_cantidad, v_importe, 'normal', v_creado_en);

      -- Sin inventario: no se da de alta ni se surte, como Eleventa.
      continue;
    end if;

    select * into v_producto
      from public.producto
     where id = (v_linea ->> 'producto_id')::uuid
       and tenant_id = v_tenant_id
       and activo = true;

    if not found then
      raise exception 'Producto % no encontrado o inactivo.', v_linea ->> 'producto_id';
    end if;

    -- Nivel de precio: null/ausente = 'normal' (producto.precio); presente =
    -- se cobra el precio que ESE nivel tiene en el catálogo ahora. Un nivel
    -- inexistente o de otro producto/tenant TRUENA (no cae al normal).
    v_nivel_id := nullif(v_linea ->> 'nivel_id', '')::uuid;
    if v_nivel_id is null then
      if v_producto.precio is null then
        raise exception 'El producto "%" no tiene precio fijado.', v_producto.nombre;
      end if;
      v_precio_aplicado := v_producto.precio;
      v_nivel_nombre    := 'normal';
    else
      select * into v_nivel
        from public.precio_nivel
       where id = v_nivel_id
         and producto_id = v_producto.id
         and tenant_id = v_tenant_id;
      if not found then
        raise exception 'Nivel de precio inválido para "%".', v_producto.nombre;
      end if;
      v_precio_aplicado := v_nivel.precio;
      v_nivel_nombre    := v_nivel.nombre;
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

    v_importe := round(v_precio_aplicado * v_cantidad);
    v_subtotal := v_subtotal + v_importe;

    insert into public.venta_linea
      (venta_id, tenant_id, producto_id, nombre, precio_unitario, costo_unitario, cantidad, importe, nivel_precio, created_at)
    values
      (v_venta_id, v_tenant_id, v_producto.id, v_producto.nombre, v_precio_aplicado, v_producto.costo, v_cantidad, v_importe, v_nivel_nombre, v_creado_en);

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

-- ---- 2. registrar_devolucion() — tolera producto_id null -------------------
-- Idéntica a 20260712000002_devolucion_credito.sql; el ÚNICO cambio es
-- envolver el update de producto + insert de movimiento_inventario en un
-- "if v_vl.producto_id is not null" (una línea de producto común no tiene
-- inventario que devolver). La devolucion_linea y el reembolso (efectivo o
-- nota de crédito) se registran exactamente igual, con o sin producto_id.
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

    -- Sprint 14: una línea de producto común (producto_id null) no tiene
    -- inventario que devolver — sin esta guarda, el insert de abajo truena
    -- (movimiento_inventario.producto_id es NOT NULL). El update de producto
    -- ya era inofensivo con producto_id null (0 filas), pero se agrupa igual
    -- por claridad: "sin producto_id, no hay nada de inventario que tocar".
    if v_vl.producto_id is not null then
      update public.producto
         set existencia = existencia + v_cantidad
       where id = v_vl.producto_id and tenant_id = v_tenant_id;

      insert into public.movimiento_inventario
        (tenant_id, producto_id, venta_id, tipo, cantidad, usuario_id)
      values
        (v_tenant_id, v_vl.producto_id, _venta_id, 'devolucion', v_cantidad, auth.uid());
    end if;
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
