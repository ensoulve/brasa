-- ============================================================================
-- ENSOULVE Brasa — Turnos, corte de caja e inventario (Sprint 5 · E4 + E5)
--
-- Turnos: apertura/cierre por cajero, un solo turno abierto a la vez (una
-- caja). Corte: totales por forma de pago + diferencia contra el conteo
-- físico, calculado y congelado al cerrar (mismo principio de "snapshot al
-- momento" que venta_linea.precio_unitario — el corte no se recalcula solo
-- porque algo cambie después).
--
-- Inventario: producto.existencia es inventario de verdad (como venta.total)
-- — solo se toca vía crear_venta()/ajustar_inventario() (SECURITY DEFINER),
-- igual regla que AGENTS.md ya exige para dinero: "tabla que guarda dinero o
-- existencias -> escritura SOLO vía función SECURITY DEFINER, revocando el
-- grant directo a authenticated". producto.stock_minimo es solo un umbral de
-- alerta (como precio) — se queda editable directo, no lleva el candado.
--
-- Decisión importante: crear_venta() NUNCA bloquea una venta por falta de
-- turno abierto. La cola offline (Sprint 4) encola una venta sin saber si
-- hay turno abierto; si esta función lanzara excepción por "sin turno", una
-- venta offline sin turno (o cuyo turno cerró antes de sincronizar) quedaría
-- atorada en estado "error" en la cola sin ningún camino de recuperación en
-- la UI actual. turno_id en venta es NULLABLE y se resuelve a mejor esfuerzo
-- por ventana de tiempo real de la venta (v_creado_en, no now()) — si no
-- hay match, la venta se inserta igual con turno_id null. El bloqueo real
-- vive en la UI (/cobro no deja cobrar sin turno abierto); el corte solo
-- suma las ventas que sí quedaron con turno_id puesto, y la pantalla de
-- cierre muestra el conteo de "ventas sin turno" de forma visible.
-- ============================================================================

-- --------------------------------------------------------------------------
-- turno
-- --------------------------------------------------------------------------
create table if not exists public.turno (
  id                 uuid primary key default gen_random_uuid(),
  tenant_id          uuid not null references public.tenant(id) on delete cascade,
  sucursal_id        uuid references public.sucursal(id),
  cajero_id          uuid references public.perfil(id), -- nullable: mismo motivo que venta.cajero_id (no siempre hay un perfil real en la sesión, p.ej. fixtures de prueba)
  fondo_inicial      integer not null,          -- centavos
  apertura           timestamptz not null default now(),
  cierre             timestamptz,
  estado             text not null default 'abierto' check (estado in ('abierto', 'cerrado')),
  conteo_efectivo    integer,                    -- centavos; solo al cerrar
  efectivo_esperado  integer,                    -- centavos; fondo_inicial + efectivo cobrado
  diferencia         integer,                    -- centavos; conteo - esperado
  totales_forma_pago jsonb,                      -- snapshot congelado al cerrar: {"efectivo": N, "tarjeta": N, ...}
  created_at         timestamptz not null default now()
);

-- Un solo turno abierto por tenant (una caja en el piloto). Es la garantía
-- real contra condiciones de carrera; abrir_turno() hace además un chequeo
-- explícito antes para dar un mensaje de error legible en vez de un
-- unique_violation crudo.
create unique index if not exists idx_turno_tenant_abierto
  on public.turno (tenant_id) where estado = 'abierto';
create index if not exists idx_turno_tenant on public.turno (tenant_id, apertura desc);

alter table public.turno enable row level security;
grant select on public.turno to authenticated;
-- Este proyecto de Supabase tiene privilegios por defecto (pg_default_acl)
-- que otorgan INSERT/UPDATE/DELETE a `authenticated` en CUALQUIER tabla
-- nueva del schema public automáticamente — "sin grant" no significa "sin
-- acceso" aquí. Hay que revocar explícito, no basta con omitir el grant
-- (hallado en esta misma migración: la prueba negativa de UPDATE directo en
-- turno pasaba de largo hasta agregar este revoke). abrir_turno()/
-- cerrar_turno() (SECURITY DEFINER) son la única puerta de escritura, desde
-- el día 1 — a diferencia de venta (Sprint 3), que tuvo que cerrarse
-- después de encontrar el hueco.
revoke insert, update, delete on public.turno from authenticated;
drop policy if exists turno_select on public.turno;
create policy turno_select on public.turno
  for select to authenticated
  using (tenant_id = public.current_tenant_id());

-- --------------------------------------------------------------------------
-- producto — existencia + stock_minimo, y recorte de grant por columna.
-- --------------------------------------------------------------------------
alter table public.producto
  add column if not exists existencia numeric(12,3) not null default 0,
  add column if not exists stock_minimo numeric(12,3);

-- Postgres no tiene "deny": un grant de tabla + un revoke de columna no
-- excluye nada (el privilegio efectivo es la unión de ambos). La única forma
-- de dejar una columna fuera es revocar el grant de tabla y volver a
-- otorgarlo solo sobre las columnas permitidas. La lista de abajo es
-- exactamente la que ya tocan actualizarProducto/actualizarPrecioLote/
-- toggleActivo en src/lib/catalogo/actions.ts — no cambia nada para ellas.
-- stock_minimo SÍ se re-otorga (es un umbral de alerta, no inventario de
-- verdad); existencia se queda deliberadamente fuera.
revoke update on public.producto from authenticated;
grant update (nombre, marca, presentacion, categoria, unidad_venta, precio, costo, activo, stock_minimo)
  on public.producto to authenticated;

-- --------------------------------------------------------------------------
-- venta.turno_id — nullable a propósito (ver nota de cabecera).
-- --------------------------------------------------------------------------
alter table public.venta
  add column if not exists turno_id uuid references public.turno(id);

-- --------------------------------------------------------------------------
-- movimiento_inventario — bitácora inmutable (mismo patrón que venta_linea/
-- pago: historial que nunca se edita ni se borra, solo se inserta).
-- --------------------------------------------------------------------------
create table if not exists public.movimiento_inventario (
  id          uuid primary key default gen_random_uuid(),
  tenant_id   uuid not null references public.tenant(id) on delete cascade,
  producto_id uuid not null references public.producto(id),
  venta_id    uuid references public.venta(id),  -- poblado cuando tipo = 'venta'
  tipo        text not null check (tipo in ('venta', 'entrada', 'merma', 'ajuste')),
  cantidad    numeric(12,3) not null,             -- firmado: negativo en venta/merma
  motivo      text,
  usuario_id  uuid references public.perfil(id),
  created_at  timestamptz not null default now()
);
create index if not exists idx_movimiento_producto
  on public.movimiento_inventario (tenant_id, producto_id, created_at desc);

alter table public.movimiento_inventario enable row level security;
grant select on public.movimiento_inventario to authenticated;
drop policy if exists movimiento_inventario_select on public.movimiento_inventario;
create policy movimiento_inventario_select on public.movimiento_inventario
  for select to authenticated
  using (tenant_id = public.current_tenant_id());
-- Mismo motivo que turno arriba: revoke explícito, el default ACL de este
-- proyecto otorga escritura a authenticated en tablas nuevas por defecto.
revoke insert, update, delete on public.movimiento_inventario from authenticated;

-- --------------------------------------------------------------------------
-- abrir_turno() — única puerta de apertura.
-- --------------------------------------------------------------------------
create or replace function public.abrir_turno(_fondo_inicial integer)
returns public.turno
language plpgsql
security definer
set search_path = public
as $$
declare
  v_tenant_id uuid := public.current_tenant_id();
  v_existente record;
  v_turno     public.turno;
begin
  if v_tenant_id is null then
    raise exception 'Sin tenant en la sesión.';
  end if;
  if _fondo_inicial is null or _fondo_inicial < 0 then
    raise exception 'El fondo inicial no puede ser negativo.';
  end if;

  -- Chequeo explícito primero: da un mensaje legible. El índice único
  -- parcial de arriba sigue siendo la garantía real contra una condición de
  -- carrera entre este select y el insert de abajo.
  select t.id, p.nombre into v_existente
    from public.turno t
    left join public.perfil p on p.id = t.cajero_id
   where t.tenant_id = v_tenant_id and t.estado = 'abierto';

  if found then
    raise exception 'Ya hay un turno abierto (cajero: %). Ciérralo antes de abrir uno nuevo.', coalesce(v_existente.nombre, 'desconocido');
  end if;

  insert into public.turno (tenant_id, cajero_id, fondo_inicial)
  values (v_tenant_id, auth.uid(), _fondo_inicial)
  returning * into v_turno;

  return v_turno;
end;
$$;

grant execute on function public.abrir_turno(integer) to authenticated;

-- --------------------------------------------------------------------------
-- cerrar_turno() — única puerta de cierre. Calcula y congela el corte.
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
  v_efectivo_cobrado  integer;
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
  -- Quien cierra debe ser quien lo abrió, o dueño-admin (un cajero que ya no
  -- está disponible no debe dejar la única caja bloqueada para siempre).
  -- "is distinct from" (no "<>"): null-safe, ver nota en la resolución de
  -- turno_id de crear_venta() más abajo sobre por qué "=" simple es un error
  -- aquí.
  if v_turno.cajero_id is distinct from auth.uid() and not public.has_rol('dueno_admin') then
    raise exception 'Solo el cajero que abrió el turno o un dueño-admin puede cerrarlo.';
  end if;

  -- Desglose por forma de pago, solo de las ventas que quedaron con este
  -- turno_id (las que se cobraron sin turno resuelto no entran aquí — se
  -- cuentan aparte del lado del cliente para mostrarlas, no se pierden).
  select coalesce(jsonb_object_agg(forma, total), '{}'::jsonb) into v_totales
    from (
      select p.forma, sum(p.monto) as total
        from public.pago p
        join public.venta v on v.id = p.venta_id
       where v.turno_id = _turno_id
       group by p.forma
    ) t;

  v_efectivo_cobrado := coalesce((v_totales ->> 'efectivo')::integer, 0);
  v_efectivo_esperado := v_turno.fondo_inicial + v_efectivo_cobrado;

  update public.turno
     set estado             = 'cerrado',
         cierre              = now(),
         conteo_efectivo     = _conteo_efectivo,
         efectivo_esperado   = v_efectivo_esperado,
         diferencia          = _conteo_efectivo - v_efectivo_esperado,
         totales_forma_pago  = v_totales
   where id = _turno_id
  returning * into v_turno;

  return v_turno;
end;
$$;

grant execute on function public.cerrar_turno(uuid, integer) to authenticated;

-- --------------------------------------------------------------------------
-- ajustar_inventario() — única puerta de ajuste manual. Solo dueño-admin.
-- El signo lo decide _tipo, nunca el cliente: quien ajusta siempre captura
-- una cantidad positiva ("cuánto entró" / "cuánto se perdió"), igual
-- principio que crear_venta() nunca confiando en el total del cliente.
-- Oversell/merma-a-negativo permitido a propósito: un número negativo en
-- existencia es la señal de que hay que corregir algo, no un motivo para
-- bloquear la operación real de la tienda.
-- --------------------------------------------------------------------------
create or replace function public.ajustar_inventario(
  _producto_id uuid,
  _tipo        text,
  _cantidad    numeric,
  _motivo      text default null
)
returns public.producto
language plpgsql
security definer
set search_path = public
as $$
declare
  v_tenant_id uuid := public.current_tenant_id();
  v_delta     numeric;
  v_producto  public.producto;
begin
  if v_tenant_id is null then
    raise exception 'Sin tenant en la sesión.';
  end if;
  if not public.has_rol('dueno_admin') then
    raise exception 'Solo el dueño-admin puede ajustar inventario.';
  end if;
  if _tipo not in ('entrada', 'merma', 'ajuste') then
    raise exception 'Tipo de ajuste inválido: %', _tipo;
  end if;
  if _cantidad is null or _cantidad <= 0 then
    raise exception 'La cantidad debe ser mayor a cero.';
  end if;

  v_delta := case when _tipo = 'merma' then -abs(_cantidad) else abs(_cantidad) end;

  update public.producto
     set existencia = existencia + v_delta
   where id = _producto_id and tenant_id = v_tenant_id
  returning * into v_producto;

  if not found then
    raise exception 'Producto no encontrado.';
  end if;

  insert into public.movimiento_inventario
    (tenant_id, producto_id, tipo, cantidad, motivo, usuario_id)
  values
    (v_tenant_id, _producto_id, _tipo, v_delta, _motivo, auth.uid());

  return v_producto;
end;
$$;

grant execute on function public.ajustar_inventario(uuid, text, numeric, text) to authenticated;

-- --------------------------------------------------------------------------
-- crear_venta() — misma firma de 5 parámetros que la versión vigente
-- (20260701000001_venta_idempotencia.sql): no se agregan parámetros, así que
-- este CREATE OR REPLACE sí reemplaza la función en el mismo lugar, sin el
-- riesgo de sobrecarga que tuvo la migración de idempotencia (esa sí cambió
-- el número de parámetros y necesitó un DROP FUNCTION explícito antes). No
-- hace falta repetir ese drop aquí.
--
-- Cambios al cuerpo: resuelve turno_id a mejor esfuerzo (nunca bloquea la
-- venta si no encuentra uno — ver nota de cabecera) y, dentro del loop de
-- líneas, descuenta existencia y deja rastro en movimiento_inventario.
-- --------------------------------------------------------------------------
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

  -- Reintento idempotente: si esta venta ya se procesó (misma clave para
  -- este tenant), regresarla tal cual sin volver a tocar folio/líneas/pago
  -- ni, ahora, existencia/inventario — ANTES de resolver turno_id, para que
  -- un reintento nunca vuelva a descontar inventario dos veces.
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

  -- Turno: mejor esfuerzo por la hora REAL de la venta (v_creado_en, no
  -- now() — una venta offline debe atribuirse al turno que estaba abierto
  -- cuando de verdad se cobró, no al que esté abierto cuando por fin logra
  -- sincronizar). Si no hay match, la venta se inserta igual con turno_id
  -- null — nunca bloquea (ver nota de cabecera del archivo).
  -- "is not distinct from" (no "="): auth.uid() puede ser null en algún
  -- fixture de prueba, y "null = null" evalúa a null (no true) en SQL,
  -- descartando la fila por error — is not distinct from sí trata null=null
  -- como verdadero, además de comparar valores reales con normalidad.
  select id into v_turno_id
    from public.turno
   where tenant_id = v_tenant_id
     and cajero_id is not distinct from auth.uid()
     and v_creado_en >= apertura
     and (cierre is null or v_creado_en <= cierre)
   order by apertura desc
   limit 1;

  -- Folio atómico: upsert + incremento en una sola sentencia.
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

    -- Inventario: descuenta existencia (oversell permitido a propósito, ver
    -- nota de cabecera) y deja rastro inmutable en movimiento_inventario.
    update public.producto
       set existencia = existencia - v_cantidad
     where id = v_producto.id;

    insert into public.movimiento_inventario
      (tenant_id, producto_id, venta_id, tipo, cantidad, usuario_id, created_at)
    values
      (v_tenant_id, v_producto.id, v_venta_id, 'venta', -v_cantidad, auth.uid(), v_creado_en);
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

grant execute on function public.crear_venta(uuid, jsonb, jsonb, uuid, timestamptz) to authenticated;
