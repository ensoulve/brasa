-- ============================================================================
-- ENSOULVE Brasa — Proveedores y Compras (recibir mercancía)
--
-- Espejo de Crédito (20260707000001_credito.sql), pero del otro lado del
-- mostrador: donde Crédito son cuentas por COBRAR a clientes, esto son
-- cuentas por PAGAR a proveedores. Piezas:
--
--   * proveedor      — catálogo de proveedores por tenant (metadata editable,
--                       mismo patrón que `cliente`). A diferencia de cliente
--                       (cualquier cajero da de alta uno al vuelo en el
--                       mostrador), aquí alta/edición son SOLO dueño-admin —
--                       es configuración de back-office, no algo que se haga
--                       a media venta.
--   * compra         — un evento de recepción de mercancía de UN proveedor,
--                       con varias líneas (como venta). Dinero-verdad:
--                       inmutable salvo el estado pendiente->pagada.
--   * compra_linea    — snapshot por línea (nombre + costo_unitario de ESTA
--                       compra + cantidad), igual principio que venta_linea:
--                       el costo pagado en esa compra no se mueve después
--                       aunque el costo del catálogo cambie.
--   * registrar_compra() — RPC SECURITY DEFINER, idempotente (mismo mecanismo
--                       que crear_venta/registrar_abono): por cada línea sube
--                       producto.existencia, fija producto.costo al costo de
--                       ESTA compra (el "costo actual" = último costo de
--                       reposición) y deja rastro en movimiento_inventario
--                       tipo='entrada' con compra_id poblado.
--   * marcar_compra_pagada() / marcar_compra_pendiente() — RPC SECURITY
--                       DEFINER, SOLO dueño-admin: cambian el estado de la
--                       cuenta por pagar (pendiente <-> pagada). La segunda
--                       revierte un error de la primera.
--   * saldo_proveedor — vista espejo de saldo_cliente: total pendiente por
--                       proveedor (suma de compra.total en estado 'pendiente').
--
-- DECISIONES (leer antes de tocar):
--
-- 1) Rol: DOS niveles distintos, a propósito.
--    * registrar_compra() — SIN gate a dueño-admin. Recibir mercancía es una
--      tarea operativa del día a día (como cobrar o registrar un abono —
--      crear_venta/registrar_abono tampoco lo tienen), y siempre queda
--      respaldada por una compra+proveedor trazable.
--    * marcar_compra_pagada() / marcar_compra_pendiente() — SÍ gate a
--      dueño-admin (mismo patrón que ajustar_inventario). Marcar una cuenta
--      por pagar como pagada NO es operación de mostrador: es una ASERCIÓN
--      FINANCIERA ("este dinero ya salió") que decide el dueño, no el cajero
--      que recibió la caja. Por eso también es REVERSIBLE (marcar_compra_
--      pendiente): un click equivocado se deshace sin reescribir historia.
--    * ALTA/EDICIÓN del catálogo de proveedores — dueño-admin (configuración
--      de back-office), vía la política RLS de la tabla, no por RPC.
--
-- 2) producto.costo sigue siendo editable directo vía /catalogo (grant de
--    columna ya existente desde Sprint 2/6 — decisión consciente documentada
--    en AGENTS.md: "producto NO está bajo el candado financiero, es
--    catálogo"). Esta migración NO revoca eso: solo garantiza que ESTA
--    feature (recepción de mercancía) escriba costo/existencia
--    EXCLUSIVAMENTE por registrar_compra(), nunca con un UPDATE directo desde
--    el código de la app — el candado que pide la tarea es sobre el camino
--    nuevo, no una re-apertura del existente.
--
-- 3) Sin folio para compra (a diferencia de venta) — no se pidió y añadiría
--    un contador nuevo sin necesidad real para un MVP "ligero"; se identifica
--    por id + fecha + proveedor en la UI.
--
-- 4) Cantidad de línea respeta vendido_por (unidad=entero, peso=3 decimales,
--    tope 999.999 kg) — MISMA validación que crear_venta(), para que
--    existencia quede en las mismas unidades sin importar si se resta
--    (venta) o se suma (compra).
--
-- 5) `venta_linea.costo_unitario` (congelado al vender) vive en la migración
--    de Reportes (feat/reportes, sin mergear a `main` todavía) — esta rama es
--    independiente y no la anticipa. La prueba de "una compra no debe alterar
--    el histórico de una venta previa" (en rls_isolation.sql) usa por ahora
--    `venta_linea.precio_unitario` (el snapshot que SÍ existe en `main`) como
--    equivalente disponible; cuando Reportes se fusione, extenderla para
--    cubrir también costo_unitario.
-- ============================================================================

-- --------------------------------------------------------------------------
-- proveedor — catálogo de proveedores (metadata; sin libro de movimientos:
-- el saldo se deriva de `compra.estado`, no de un ledger aparte).
-- --------------------------------------------------------------------------
create table if not exists public.proveedor (
  id         uuid primary key default gen_random_uuid(),
  tenant_id  uuid not null references public.tenant(id) on delete cascade,
  nombre     text not null,
  contacto   text,   -- nombre de la persona de contacto (opcional)
  telefono   text,
  activo     boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_proveedor_tenant on public.proveedor (tenant_id, nombre);

alter table public.proveedor enable row level security;
-- Lectura para todo el tenant (un cajero recibiendo mercancía necesita ver la
-- lista de proveedores); escritura solo dueño-admin (decisión 1 de cabecera).
-- Mismo patrón que sucursal_write (20260628000002_rls.sql).
grant select, insert, update on public.proveedor to authenticated;
drop policy if exists proveedor_select on public.proveedor;
create policy proveedor_select on public.proveedor for select to authenticated
  using (tenant_id = public.current_tenant_id());
drop policy if exists proveedor_write on public.proveedor;
create policy proveedor_write on public.proveedor for all to authenticated
  using (tenant_id = public.current_tenant_id() and public.has_rol('dueno_admin'))
  with check (tenant_id = public.current_tenant_id() and public.has_rol('dueno_admin'));

-- --------------------------------------------------------------------------
-- compra — un evento de recepción de mercancía. Dinero-verdad (candado abajo).
-- --------------------------------------------------------------------------
create table if not exists public.compra (
  id           uuid primary key default gen_random_uuid(),
  tenant_id    uuid not null references public.tenant(id) on delete cascade,
  proveedor_id uuid not null references public.proveedor(id),
  usuario_id   uuid references public.perfil(id), -- quien recibió la mercancía
  estado       text not null default 'pendiente' check (estado in ('pendiente', 'pagada')),
  total        integer not null default 0, -- centavos, sum(compra_linea.importe)
  idempotencia uuid not null default gen_random_uuid(),
  created_at   timestamptz not null default now()
);
create index if not exists idx_compra_tenant on public.compra (tenant_id, created_at desc);
create index if not exists idx_compra_proveedor on public.compra (tenant_id, proveedor_id);
create unique index if not exists idx_compra_tenant_idempotencia
  on public.compra (tenant_id, idempotencia);

alter table public.compra enable row level security;
grant select on public.compra to authenticated;
drop policy if exists compra_select on public.compra;
create policy compra_select on public.compra for select to authenticated
  using (tenant_id = public.current_tenant_id());
-- CANDADO de dinero/inventario: escritura SOLO por RPC (registrar_compra()/
-- marcar_compra_pagada()), igual que venta (20260630000002_venta_solo_por_rpc.sql).
revoke insert, update, delete on public.compra from authenticated;

-- --------------------------------------------------------------------------
-- compra_linea — snapshot por línea (como venta_linea).
-- --------------------------------------------------------------------------
create table if not exists public.compra_linea (
  id             uuid primary key default gen_random_uuid(),
  compra_id      uuid not null references public.compra(id) on delete cascade,
  tenant_id      uuid not null references public.tenant(id) on delete cascade,
  producto_id    uuid not null references public.producto(id),
  nombre         text not null,             -- snapshot del nombre al momento de comprar
  costo_unitario integer not null,          -- centavos, costo de ESTA compra (siempre > 0)
  cantidad       numeric(12,3) not null,
  importe        integer not null,          -- centavos = round(costo_unitario * cantidad)
  created_at     timestamptz not null default now()
);
create index if not exists idx_compra_linea_compra on public.compra_linea (compra_id);
create index if not exists idx_compra_linea_producto on public.compra_linea (tenant_id, producto_id);

alter table public.compra_linea enable row level security;
grant select on public.compra_linea to authenticated;
drop policy if exists compra_linea_select on public.compra_linea;
create policy compra_linea_select on public.compra_linea for select to authenticated
  using (tenant_id = public.current_tenant_id());
revoke insert, update, delete on public.compra_linea from authenticated;

-- --------------------------------------------------------------------------
-- movimiento_inventario.compra_id — poblado cuando tipo='entrada' viene de una
-- compra (a diferencia de una entrada suelta de ajustar_inventario, que deja
-- compra_id null). Nullable, sin tocar el CHECK de `tipo` existente — mismo
-- patrón no invasivo que venta_id (poblado solo cuando tipo='venta').
-- --------------------------------------------------------------------------
alter table public.movimiento_inventario
  add column if not exists compra_id uuid references public.compra(id);
create index if not exists idx_movinv_compra
  on public.movimiento_inventario (compra_id) where compra_id is not null;

-- --------------------------------------------------------------------------
-- saldo_proveedor — vista espejo de saldo_cliente: total pendiente por
-- proveedor. security_invoker para heredar la RLS de las tablas base.
-- --------------------------------------------------------------------------
create or replace view public.saldo_proveedor
with (security_invoker = on) as
  select
    p.id        as proveedor_id,
    p.tenant_id as tenant_id,
    p.nombre    as nombre,
    p.contacto  as contacto,
    p.telefono  as telefono,
    p.activo    as activo,
    coalesce(sum(c.total) filter (where c.estado = 'pendiente'), 0)::integer as saldo
  from public.proveedor p
  left join public.compra c
    on c.proveedor_id = p.id and c.tenant_id = p.tenant_id
  group by p.id;
grant select on public.saldo_proveedor to authenticated;

-- ==========================================================================
-- registrar_compra() — única puerta de recepción de mercancía.
-- ==========================================================================
create or replace function public.registrar_compra(
  _proveedor_id uuid,
  _lineas       jsonb,
  _idempotencia uuid default null,
  _creado_en    timestamptz default null
)
returns public.compra
language plpgsql
security definer
set search_path = public
as $$
declare
  v_tenant_id     uuid := public.current_tenant_id();
  v_compra_id     uuid := gen_random_uuid();
  v_idempotencia  uuid := coalesce(_idempotencia, gen_random_uuid());
  v_creado_en     timestamptz := coalesce(_creado_en, now());
  v_total         integer := 0;
  v_linea         jsonb;
  v_producto      public.producto%rowtype;
  v_proveedor     public.proveedor%rowtype;
  v_cantidad      numeric;
  v_costo         integer;
  v_importe       integer;
  v_compra        public.compra%rowtype;
begin
  if v_tenant_id is null then
    raise exception 'Sin tenant en la sesión.';
  end if;

  -- Reintento idempotente ANTES de cualquier escritura (mismo mecanismo que
  -- crear_venta/registrar_abono): un reintento nunca duplica compra ni
  -- vuelve a sumar existencia.
  if _idempotencia is not null then
    select * into v_compra from public.compra
     where tenant_id = v_tenant_id and idempotencia = _idempotencia;
    if found then
      return v_compra;
    end if;
  end if;

  if _proveedor_id is null then
    raise exception 'Falta el proveedor.';
  end if;
  if _lineas is null or jsonb_array_length(_lineas) = 0 then
    raise exception 'La compra no tiene líneas.';
  end if;

  select * into v_proveedor from public.proveedor
   where id = _proveedor_id and tenant_id = v_tenant_id and activo = true;
  if not found then
    raise exception 'Proveedor no encontrado o inactivo.';
  end if;

  insert into public.compra
    (id, tenant_id, proveedor_id, usuario_id, estado, total, idempotencia, created_at)
  values
    (v_compra_id, v_tenant_id, _proveedor_id, auth.uid(), 'pendiente', 0, v_idempotencia, v_creado_en)
  returning * into v_compra;

  -- Líneas: producto SIEMPRE del catálogo (nombre snapshot); costo SIEMPRE
  -- del payload (es precisamente el dato nuevo que se está capturando). A
  -- diferencia de crear_venta, NO exige producto.activo = true — restockear
  -- un producto hoy inactivo en venta es un caso real (se reactiva aparte en
  -- /catalogo si aplica).
  for v_linea in select * from jsonb_array_elements(_lineas)
  loop
    select * into v_producto
      from public.producto
     where id = (v_linea ->> 'producto_id')::uuid
       and tenant_id = v_tenant_id;

    if not found then
      raise exception 'Producto % no encontrado.', v_linea ->> 'producto_id';
    end if;

    v_cantidad := (v_linea ->> 'cantidad')::numeric;
    if v_cantidad is null or v_cantidad <= 0 then
      raise exception 'Cantidad inválida para "%".', v_producto.nombre;
    end if;

    -- Misma validación que crear_venta(): unidad exige entero, peso redondea
    -- a 3 decimales con tope — existencia queda en las mismas unidades sin
    -- importar si se resta (venta) o se suma (compra).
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

    v_costo := (v_linea ->> 'costo')::integer;
    if v_costo is null or v_costo <= 0 then
      raise exception 'Costo inválido para "%".', v_producto.nombre;
    end if;

    v_importe := round(v_costo * v_cantidad);
    v_total := v_total + v_importe;

    insert into public.compra_linea
      (compra_id, tenant_id, producto_id, nombre, costo_unitario, cantidad, importe, created_at)
    values
      (v_compra_id, v_tenant_id, v_producto.id, v_producto.nombre, v_costo, v_cantidad, v_importe, v_creado_en);

    -- Candado de inventario: única escritura de existencia/costo de esta
    -- feature, dentro del RPC (SECURITY DEFINER). costo_unitario histórico ya
    -- congelado en ventas pasadas NO se toca — esta actualización solo mira
    -- hacia adelante (nota 5 de cabecera).
    update public.producto
       set existencia = existencia + v_cantidad,
           costo      = v_costo
     where id = v_producto.id;

    insert into public.movimiento_inventario
      (tenant_id, producto_id, compra_id, tipo, cantidad, usuario_id, created_at)
    values
      (v_tenant_id, v_producto.id, v_compra_id, 'entrada', v_cantidad, auth.uid(), v_creado_en);
  end loop;

  update public.compra
     set total = v_total
   where id = v_compra_id
  returning * into v_compra;

  return v_compra;
end;
$$;

grant execute on function public.registrar_compra(uuid, jsonb, uuid, timestamptz) to authenticated;

-- ==========================================================================
-- marcar_compra_pagada() — pendiente -> pagada. Única puerta de ese cambio.
-- Solo dueño-admin (es una aserción financiera, no operación de mostrador —
-- ver decisión 1 de cabecera).
-- ==========================================================================
create or replace function public.marcar_compra_pagada(_compra_id uuid)
returns public.compra
language plpgsql
security definer
set search_path = public
as $$
declare
  v_tenant_id uuid := public.current_tenant_id();
  v_compra    public.compra;
begin
  if v_tenant_id is null then
    raise exception 'Sin tenant en la sesión.';
  end if;
  if not public.has_rol('dueno_admin') then
    raise exception 'Solo el dueño-admin puede marcar una compra como pagada.';
  end if;

  select * into v_compra from public.compra
   where id = _compra_id and tenant_id = v_tenant_id;
  if not found then
    raise exception 'Compra no encontrada.';
  end if;
  if v_compra.estado = 'pagada' then
    raise exception 'Esta compra ya está marcada como pagada.';
  end if;

  update public.compra
     set estado = 'pagada'
   where id = _compra_id
  returning * into v_compra;

  return v_compra;
end;
$$;

grant execute on function public.marcar_compra_pagada(uuid) to authenticated;

-- ==========================================================================
-- marcar_compra_pendiente() — pagada -> pendiente. Deshace un error de
-- marcar_compra_pagada(). Solo dueño-admin (misma aserción financiera, en
-- reversa). No reescribe historia: la compra y sus líneas quedan intactas,
-- solo vuelve a contar como cuenta por pagar.
-- ==========================================================================
create or replace function public.marcar_compra_pendiente(_compra_id uuid)
returns public.compra
language plpgsql
security definer
set search_path = public
as $$
declare
  v_tenant_id uuid := public.current_tenant_id();
  v_compra    public.compra;
begin
  if v_tenant_id is null then
    raise exception 'Sin tenant en la sesión.';
  end if;
  if not public.has_rol('dueno_admin') then
    raise exception 'Solo el dueño-admin puede revertir el pago de una compra.';
  end if;

  select * into v_compra from public.compra
   where id = _compra_id and tenant_id = v_tenant_id;
  if not found then
    raise exception 'Compra no encontrada.';
  end if;
  if v_compra.estado = 'pendiente' then
    raise exception 'Esta compra ya está pendiente.';
  end if;

  update public.compra
     set estado = 'pendiente'
   where id = _compra_id
  returning * into v_compra;

  return v_compra;
end;
$$;

grant execute on function public.marcar_compra_pendiente(uuid) to authenticated;
