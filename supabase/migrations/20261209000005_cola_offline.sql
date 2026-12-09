-- ============================================================================
-- Cola offline: precio de la hora real, ventas atoradas con salida, y
-- reintentos simultáneos sin error (auditoría 9-dic-2026, M4, B10 y B3).
--
-- 1. M4 · Una venta cobrada sin internet se sincroniza horas después.
--    crear_venta cobraba el precio de AHORA; si el dueño cambió el precio en
--    el inter, el pago ya no cuadraba y la venta quedaba en "Error" para
--    siempre. Ahora cobra el precio (y congela el costo) que estaba vigente a
--    la hora real de la venta (_creado_en), reconstruido con la bitácora
--    cambio_precio del servidor (20261209000004). El cliente sigue sin mandar
--    montos: el candado del dinero no cambia. En línea, _creado_en es ahora y
--    da el precio actual. Límite honesto: _creado_en no tiene tope hacia el
--    pasado (20261209000001 explica por qué), así que quien llame la RPC a
--    mano con una fecha vieja cobra un precio que SÍ existió; esa venta cae
--    en el turno de esa hora, cerrado, y sale como "fuera de corte" en el
--    panel del dueño.
-- 2. M4 · Salida para lo atorado: el dueño puede descartar una operación
--    offline (con motivo) o subirla a su nombre cuando la hizo otra persona
--    que ya no va a entrar en esa caja. Cada resolución queda en
--    resolucion_offline (solo la escribe registrar_resolucion_offline, solo
--    el dueño la lee) y el panel la muestra.
-- 3. B10 · Candado por clave de idempotencia en crear_venta (los demás
--    reintentos los cubre la app: si el segundo envío choca con el índice
--    único, lo reintenta una vez y recibe el registro ya creado).
-- 4. B3 · crear_venta valida que _sucursal_id sea de la tienda.
-- ============================================================================

-- La bitácora ordena por hora: con now() dos cambios de la misma transacción
-- quedaban con la misma hora y el orden era al azar.
alter table public.cambio_precio alter column created_at set default clock_timestamp();

-- ---- 1. Valor vigente en una hora dada -------------------------------------
-- El valor que tenía `_campo` ('precio' | 'costo' | 'nivel') en `_en`: el
-- "antes" del primer cambio posterior a esa hora; si no hubo cambios
-- después, el valor actual. null = no tenía valor entonces (se dio de alta
-- después). Solo la usan las RPC: expone costos, así que nadie más la llama.
create or replace function public.valor_en(
  _campo       text,
  _producto_id uuid,
  _nivel_id    uuid,
  _actual      integer,
  _en          timestamptz
)
returns integer
language sql
stable
security definer
set search_path = public
as $$
  select case when c.id is null then _actual else c.antes end
    from (select 1) as uno
    left join lateral (
      select cp.id, cp.antes
        from public.cambio_precio cp
       where cp.tenant_id = public.current_tenant_id()
         and cp.producto_id = _producto_id
         and cp.campo = _campo
         and cp.precio_nivel_id is not distinct from _nivel_id
         and cp.created_at > _en
       order by cp.created_at asc, cp.id asc
       limit 1
    ) as c on true
$$;
revoke execute on function public.valor_en(text, uuid, uuid, integer, timestamptz) from public, anon, authenticated;

-- ---- crear_venta: precio de la hora real + B10 + B3 -------------------------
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
  v_creado_en       timestamptz := least(coalesce(_creado_en, now()), now());
  v_fuera_de_corte  boolean := false;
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
  -- Precio de la hora real (M4):
  v_usar_vigente    boolean;
  v_sub_actual      integer := 0;
  v_sub_vigente     integer := 0;
  v_pagado          integer := 0;
  v_p_actual        integer;
  v_p_vigente       integer;
begin
  if v_tenant_id is null then
    raise exception 'Sin tenant en la sesión.';
  end if;

  -- Reintento idempotente ANTES de cualquier escritura (folio/líneas/inventario
  -- /cargo): un reintento nunca duplica venta ni cargo.
  if _idempotencia is not null then
    -- B10: dos envíos simultáneos de la MISMA venta (doble clic + reintento de
    -- la cola) hacían que el segundo tronara en el índice único en vez de
    -- regresar la venta ya creada. El candado (por tienda + clave, solo dura
    -- la transacción) hace que el segundo espere al primero y la encuentre.
    perform pg_advisory_xact_lock(hashtextextended('crear_venta:' || v_tenant_id || ':' || _idempotencia, 0));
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

  -- B3: la sucursal (si viene) debe ser de esta tienda.
  if _sucursal_id is not null
     and not exists (select 1 from public.sucursal where id = _sucursal_id and tenant_id = v_tenant_id) then
    raise exception 'Sucursal inválida.';
  end if;

  -- Cliente (si se indicó): validar tenant + activo ANTES de fijar cliente_id.
  if _cliente_id is not null then
    select * into v_cliente from public.cliente
     where id = _cliente_id and tenant_id = v_tenant_id and activo = true;
    if not found then
      raise exception 'Cliente no encontrado o inactivo.';
    end if;
  end if;

  -- Turno = el del CAJÓN de la tienda en la hora real de la venta, sin importar
  -- QUIÉN cobra (solo hay un turno abierto por tienda: idx_turno_tenant_abierto).
  -- Antes se filtraba por cajero_id = auth.uid() y una venta del dueño durante
  -- el turno del cajero quedaba sin turno (el corte del cajero salía con
  -- sobrante). Si ese turno YA ESTÁ CERRADO (venta offline que llegó después
  -- del corte), se queda en su turno real — su efectivo entró a ESE cajón —
  -- pero se marca fuera_de_corte: el corte congelado no se reescribe, y la
  -- venta se muestra aparte en el panel del dueño en vez de perderse.
  select id, (estado = 'cerrado') into v_turno_id, v_fuera_de_corte
    from public.turno
   where tenant_id = v_tenant_id
     and v_creado_en >= apertura
     and (cierre is null or v_creado_en <= cierre)
   order by (cierre is null) desc, apertura desc
   limit 1;
  v_fuera_de_corte := coalesce(v_fuera_de_corte, false);

  -- M4 · ¿Con qué precios se cobró? Una venta offline se cobró con los
  -- precios de su hora real; si el dueño los cambió mientras no había red,
  -- con los de ahora el pago ya no cuadra y la venta se atoraba para siempre.
  -- Se calcula el total con los precios de la hora de la venta (bitácora
  -- cambio_precio) y con los de ahora, y se usa el que cuadra con lo que se
  -- pagó; si ninguno cuadra, se sigue con los de ahora y truena abajo con el
  -- mensaje de siempre. Los dos son precios que SÍ existieron en el catálogo:
  -- el cliente sigue sin mandar montos. Probar los de ahora también cubre un
  -- reloj de caja atrasado: la cajera vio el precio nuevo aunque su hora
  -- diga que fue antes del cambio.
  for v_pago in select * from jsonb_array_elements(_pagos)
  loop
    v_pagado := v_pagado + coalesce(nullif(v_pago ->> 'monto', '')::integer, 0);
  end loop;
  for v_linea in select * from jsonb_array_elements(_lineas)
  loop
    if coalesce((v_linea ->> 'generico')::boolean, false) then
      v_p_actual  := nullif(v_linea ->> 'precio_unitario', '')::integer;
      v_p_vigente := v_p_actual;
      v_cantidad  := coalesce((v_linea ->> 'cantidad')::numeric, 1);
    else
      select * into v_producto from public.producto
       where id = (v_linea ->> 'producto_id')::uuid and tenant_id = v_tenant_id and activo = true;
      continue when not found;  -- el ciclo de abajo da el error
      v_nivel_id := nullif(v_linea ->> 'nivel_id', '')::uuid;
      if v_nivel_id is null then
        v_p_actual  := v_producto.precio;
        v_p_vigente := coalesce(public.valor_en('precio', v_producto.id, null, v_producto.precio, v_creado_en), v_p_actual);
      else
        select * into v_nivel from public.precio_nivel
         where id = v_nivel_id and producto_id = v_producto.id and tenant_id = v_tenant_id;
        continue when not found;
        v_p_actual  := v_nivel.precio;
        v_p_vigente := coalesce(public.valor_en('nivel', v_producto.id, v_nivel.id, v_nivel.precio, v_creado_en), v_p_actual);
      end if;
      v_cantidad := coalesce((v_linea ->> 'cantidad')::numeric, 1);
      if v_producto.vendido_por = 'peso' then
        v_cantidad := round(v_cantidad, 3);
      end if;
    end if;
    v_sub_actual  := v_sub_actual  + coalesce(round(v_p_actual  * v_cantidad), 0);
    v_sub_vigente := v_sub_vigente + coalesce(round(v_p_vigente * v_cantidad), 0);
  end loop;
  v_usar_vigente := v_sub_vigente = v_pagado and v_sub_vigente <> v_sub_actual;

  -- Folio atómico.
  insert into public.folio_contador (tenant_id, siguiente)
  values (v_tenant_id, 1)
  on conflict (tenant_id) do update
    set siguiente = public.folio_contador.siguiente + 1
  returning 'C1-' || lpad(siguiente::text, 6, '0') into v_folio;

  insert into public.venta
    (id, tenant_id, sucursal_id, cajero_id, folio, estado, subtotal, total, idempotencia, created_at, turno_id, cliente_id, fuera_de_corte)
  values
    (v_venta_id, v_tenant_id, _sucursal_id, auth.uid(), v_folio, 'cobrada', 0, 0, v_idempotencia, v_creado_en, v_turno_id, _cliente_id, v_fuera_de_corte)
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
      -- M4: precio de la hora elegida arriba (v_usar_vigente). Sale de la
      -- bitácora del servidor, nunca del cliente.
      v_precio_aplicado := case when v_usar_vigente
        then coalesce(public.valor_en('precio', v_producto.id, null, v_producto.precio, v_creado_en), v_producto.precio)
        else v_producto.precio end;
      if v_precio_aplicado is null then
        raise exception 'El producto "%" no tiene precio fijado.', v_producto.nombre;
      end if;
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
      v_precio_aplicado := case when v_usar_vigente
        then coalesce(public.valor_en('nivel', v_producto.id, v_nivel.id, v_nivel.precio, v_creado_en), v_nivel.precio)
        else v_nivel.precio end;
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
      (v_venta_id, v_tenant_id, v_producto.id, v_producto.nombre, v_precio_aplicado,
       case when v_usar_vigente
            then public.valor_en('costo', v_producto.id, null, v_producto.costo, v_creado_en)
            else v_producto.costo end,
       v_cantidad, v_importe, v_nivel_nombre, v_creado_en);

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

    -- Saldo = cargo + reverso_abono − abono − nota_credito (mismo criterio que
    -- la vista saldo_cliente y registrar_abono). Antes un reverso_abono RESTABA
    -- aquí, y el tope de crédito dejaba pasar más de lo que debía.
    select coalesce(sum(case when tipo in ('cargo', 'reverso_abono') then monto else -monto end), 0)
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
revoke execute on function public.crear_venta(uuid, jsonb, jsonb, uuid, timestamptz, uuid, boolean) from public, anon;
grant execute on function public.crear_venta(uuid, jsonb, jsonb, uuid, timestamptz, uuid, boolean) to authenticated;

-- ---- 2. Resoluciones a mano de la cola offline ------------------------------
create table if not exists public.resolucion_offline (
  id                  uuid primary key default gen_random_uuid(),
  tenant_id           uuid not null references public.tenant(id) on delete cascade,
  idempotencia        uuid not null,  -- la clave con la que se encoló la operación
  tipo                text not null check (tipo in ('venta', 'abono', 'turno')),
  accion              text not null check (accion in ('descartada', 'subida_por_otro')),
  usuario_original    uuid references public.perfil(id), -- quién la hizo en la caja
  resuelto_por        uuid not null references public.perfil(id),
  motivo              text not null check (length(btrim(motivo)) between 3 and 300),
  ultimo_error        text,
  detalle             jsonb not null default '{}'::jsonb, -- lo que decía la operación (folio local, total, líneas…)
  operacion_creada_en timestamptz,   -- hora real de la operación en la caja
  created_at          timestamptz not null default now(),
  unique (tenant_id, idempotencia, accion)
);
create index if not exists idx_resolucion_offline_fecha
  on public.resolucion_offline (tenant_id, created_at desc);

alter table public.resolucion_offline enable row level security;
revoke all on public.resolucion_offline from anon, authenticated;
grant select on public.resolucion_offline to authenticated;
create policy resolucion_offline_select on public.resolucion_offline for select to authenticated
  using (tenant_id = public.current_tenant_id() and public.has_rol('dueno_admin'));
create policy usuario_activo on public.resolucion_offline as restrictive for all to authenticated
  using ((select public.usuario_activo())) with check ((select public.usuario_activo()));
create trigger trg_exigir_usuario_activo
  before insert or update or delete on public.resolucion_offline
  for each statement execute function public.exigir_usuario_activo();

-- Solo el dueño resuelve a mano. Reintentar con la misma clave y acción no
-- duplica: regresa la resolución ya guardada.
create or replace function public.registrar_resolucion_offline(
  _idempotencia        uuid,
  _tipo                text,
  _accion              text,
  _motivo              text,
  _usuario_original    uuid default null,
  _ultimo_error        text default null,
  _detalle             jsonb default '{}'::jsonb,
  _operacion_creada_en timestamptz default null
)
returns public.resolucion_offline
language plpgsql
security definer
set search_path = public
as $$
declare
  v_tenant uuid := public.current_tenant_id();
  v_fila   public.resolucion_offline%rowtype;
begin
  if v_tenant is null then
    raise exception 'Sin tenant en la sesión.';
  end if;
  if not public.has_rol('dueno_admin') then
    raise exception 'Solo el dueño puede resolver operaciones atoradas.' using errcode = 'insufficient_privilege';
  end if;
  if _motivo is null or length(btrim(_motivo)) < 3 then
    raise exception 'Escribe el motivo (al menos 3 letras).';
  end if;
  if length(btrim(_motivo)) > 300 then
    raise exception 'El motivo no puede pasar de 300 caracteres.';
  end if;
  if _tipo not in ('venta', 'abono', 'turno') or _accion not in ('descartada', 'subida_por_otro') then
    raise exception 'Resolución inválida.';
  end if;
  -- El usuario original, si viene, debe ser de esta tienda.
  if _usuario_original is not null
     and not exists (select 1 from public.perfil where id = _usuario_original and tenant_id = v_tenant) then
    raise exception 'El usuario original no es de esta tienda.';
  end if;

  insert into public.resolucion_offline
    (tenant_id, idempotencia, tipo, accion, usuario_original, resuelto_por, motivo,
     ultimo_error, detalle, operacion_creada_en)
  values
    (v_tenant, _idempotencia, _tipo, _accion, _usuario_original, auth.uid(), btrim(_motivo),
     left(_ultimo_error, 500), coalesce(_detalle, '{}'::jsonb), least(_operacion_creada_en, now()))
  on conflict (tenant_id, idempotencia, accion) do nothing
  returning * into v_fila;

  if v_fila.id is null then
    select * into v_fila from public.resolucion_offline
     where tenant_id = v_tenant and idempotencia = _idempotencia and accion = _accion;
  end if;
  return v_fila;
end;
$$;
revoke execute on function public.registrar_resolucion_offline(uuid, text, text, text, uuid, text, jsonb, timestamptz) from public, anon;
grant execute on function public.registrar_resolucion_offline(uuid, text, text, text, uuid, text, jsonb, timestamptz) to authenticated;
