-- ============================================================================
-- ENSOULVE Brasa — CRÉDITO (venta a crédito de clientes)
--
-- Un cliente compra hoy y paga después (como el "fiado" de toda la vida, y
-- como el módulo de crédito de Eleventa: cliente, saldo, abonos, estado de
-- cuenta, límite de crédito). Piezas:
--
--   * cliente               — catálogo de clientes por tenant (metadata
--                             editable; NO es tabla de dinero-verdad: el saldo
--                             se DERIVA del libro de cuenta, no se guarda aquí).
--   * movimiento_cuenta     — LIBRO DE CUENTA inmutable (cargos y abonos). Es
--                             la verdad financiera del crédito → mismo candado
--                             que venta/pago/movimiento_inventario: escritura
--                             SOLO por función SECURITY DEFINER, revocando el
--                             grant directo a authenticated. Saldo del cliente
--                             = sum(cargo) − sum(abono).
--   * venta.cliente_id      — a qué cliente se le fió (nullable).
--   * crear_venta()         — acepta forma de pago 'credito' (parte o todo el
--                             total a la cuenta del cliente), respeta el límite
--                             salvo sobregiro confirmado, permite pago mixto.
--   * registrar_abono()     — el cliente paga contra su saldo (efectivo/tarjeta/
--                             transferencia). Un abono que dejaría saldo A FAVOR
--                             (abono > deuda) se rechaza salvo confirmación
--                             (_permitir_saldo_a_favor) — espejo del sobregiro.
--   * revertir_abono()      — deshace un abono equivocado (el "DEV ABONO" de
--                             Eleventa) SIN romper la inmutabilidad del libro:
--                             registra un movimiento COMPENSATORIO
--                             (tipo='reverso_abono', revierte_a = id del abono),
--                             nunca borra ni edita la fila original. Solo
--                             dueño-admin; se atribuye al turno ABIERTO al
--                             momento de revertir, jamás al corte ya cerrado.
--   * cerrar_turno()        — el efectivo esperado suma los ABONOS en efectivo
--                             del turno NETOS de sus reversos; una venta a
--                             crédito NO suma efectivo.
--
-- DECISIONES (leer antes de tocar):
--
-- 1) 'credito' NO es una forma de pago en la tabla `pago` (su CHECK sigue en
--    efectivo/tarjeta/transferencia). La parte a crédito se registra ÚNICAMENTE
--    como un `movimiento_cuenta` tipo 'cargo' ligado a la venta. Así el corte
--    (que agrega `pago.monto` por forma) jamás confunde crédito con dinero en
--    cajón, y la conciliación de crear_venta pasa a ser
--    "sum(pagos reales) + credito = subtotal".
--
-- 2) El corte atribuye abonos al turno por `movimiento_cuenta.turno_id`,
--    resuelto EN EL INSERT igual que `venta.turno_id` (por cajero + ventana de
--    tiempo real del movimiento) — no por una ventana recalculada al cerrar.
--    Es consistente con cómo ya funcionan las ventas y evita ambigüedad cuando
--    dos turnos comparten un instante frontera. La resolución prefiere un turno
--    ABIERTO sobre uno cerrado en caso de empate de tiempo (`(cierre is null)
--    desc`), tanto en crear_venta como en registrar_abono.
--
-- 3) `crear_venta` cambia de 5 a 7 parámetros (agrega _cliente_id y
--    _permitir_sobregiro). Postgres NO reemplaza una función al cambiar la
--    aridad — crea una sobrecarga. Por eso va un DROP explícito de la firma de
--    5 args ANTES del CREATE, y el GRANT se re-emite sobre la firma de 7 (mismo
--    tropiezo documentado en 20260701000001/20260702000001). El cuerpo nuevo
--    reincorpora el redondeo de peso a 3 decimales (venía en la rama de
--    limpieza aún sin fusionar) para ser correcto por sí solo.
--    Lo mismo aplica a `registrar_abono` (pasa de 5 a 6 args al agregar
--    _permitir_saldo_a_favor): DROP de la firma de 5 antes del CREATE.
--
-- 4) Confirmar el sobrepago + reverso de abono (endurecimiento del review):
--    * Saldo a favor. Un abono mayor a la deuda dejaría el saldo negativo (el
--      negocio le queda debiendo al cliente). Casi siempre es un error de dedo,
--      así que registrar_abono lo RECHAZA salvo _permitir_saldo_a_favor=true —
--      exactamente como crear_venta rechaza el sobregiro salvo confirmación. La
--      UI muestra una confirmación de un paso antes de reenviar con el flag.
--    * Reverso. Un abono equivocado NO se borra (el libro es inmutable, mismo
--      candado que venta/movimiento_inventario): revertir_abono() escribe un
--      movimiento COMPENSATORIO tipo='reverso_abono', mismo monto y forma,
--      revierte_a = id del abono original, que SUMA de vuelta al saldo. Es una
--      corrección financiera supervisada → gate a dueño-admin (igual que la
--      reversa de compras y ajustar_inventario). Un índice único sobre
--      revierte_a impide revertir dos veces el mismo abono (además del chequeo
--      explícito, para el mensaje claro). CLAVE PARA EL CORTE: el reverso se
--      atribuye al turno ABIERTO al momento de revertir (por hora real, como ya
--      resuelven crear_venta/registrar_abono), NUNCA al turno del abono original
--      —un corte congelado no se reescribe retroactivamente— y cerrar_turno
--      netea abonos − reversos por forma.
-- ============================================================================

-- --------------------------------------------------------------------------
-- cliente — catálogo de clientes (metadata; el saldo se deriva del libro).
-- CRUD directo permitido (RLS por tenant), como `producto`: no guarda dinero.
-- --------------------------------------------------------------------------
create table if not exists public.cliente (
  id             uuid primary key default gen_random_uuid(),
  tenant_id      uuid not null references public.tenant(id) on delete cascade,
  nombre         text not null,
  telefono       text,
  limite_credito integer,          -- centavos; null = sin límite
  activo         boolean not null default true,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);
create index if not exists idx_cliente_tenant on public.cliente (tenant_id, nombre);

alter table public.cliente enable row level security;
-- El default ACL ya está endurecido (20260703000003), así que hay que otorgar
-- explícito para que las acciones de /clientes puedan escribir por PostgREST.
grant select, insert, update on public.cliente to authenticated;
drop policy if exists cliente_select on public.cliente;
create policy cliente_select on public.cliente for select to authenticated
  using (tenant_id = public.current_tenant_id());
drop policy if exists cliente_insert on public.cliente;
create policy cliente_insert on public.cliente for insert to authenticated
  with check (tenant_id = public.current_tenant_id());
drop policy if exists cliente_update on public.cliente;
create policy cliente_update on public.cliente for update to authenticated
  using (tenant_id = public.current_tenant_id())
  with check (tenant_id = public.current_tenant_id());

-- --------------------------------------------------------------------------
-- movimiento_cuenta — LIBRO DE CUENTA inmutable (cargos y abonos).
-- monto SIEMPRE positivo; el signo lo da `tipo`. Verdad financiera → candado
-- de escritura: solo crear_venta()/registrar_abono() (SECURITY DEFINER).
--
-- Columnas extra sobre la especificación mínima, justificadas:
--   * idempotencia — un abono offline reintentado no debe duplicarse (mismo
--     mecanismo que venta.idempotencia); nullable, solo lo traen los abonos
--     que pasan por la cola offline.
--   * turno_id     — a qué turno se atribuye el movimiento, resuelto en el
--     insert (ver DECISIÓN 2). Lo usa el corte para sumar abonos en efectivo.
-- --------------------------------------------------------------------------
create table if not exists public.movimiento_cuenta (
  id           uuid primary key default gen_random_uuid(),
  tenant_id    uuid not null references public.tenant(id) on delete cascade,
  cliente_id   uuid not null references public.cliente(id),
  venta_id     uuid references public.venta(id),  -- poblado en 'cargo' desde crear_venta
  abono_id     uuid,                               -- reservado (no hay tabla abono aparte; un abono es esta misma fila). Se deja null.
  turno_id     uuid references public.turno(id),   -- turno al que se atribuye (para el corte)
  tipo         text not null check (tipo in ('cargo', 'abono', 'reverso_abono')),
  monto        integer not null check (monto > 0),  -- centavos, siempre > 0
  forma        text check (forma in ('efectivo', 'tarjeta', 'transferencia')), -- solo abono/reverso; null en cargo
  cajero_id    uuid references public.perfil(id),
  idempotencia uuid,
  -- Solo en 'reverso_abono': apunta al abono que deshace. NULL en cargo/abono.
  -- El reverso es inmutable como el resto del libro: NO edita el abono original.
  revierte_a   uuid references public.movimiento_cuenta(id),
  created_at   timestamptz not null default now(),
  -- Invariante: un cargo no lleva forma; un abono/reverso sí (una de las 3
  -- válidas — el reverso hereda la forma del abono para netear bien el corte).
  constraint movimiento_cuenta_forma_por_tipo check (
    (tipo = 'cargo' and forma is null) or
    (tipo in ('abono', 'reverso_abono') and forma in ('efectivo', 'tarjeta', 'transferencia'))
  ),
  -- Invariante: revierte_a solo lo lleva un reverso, y un reverso siempre lo lleva.
  constraint movimiento_cuenta_revierte_a_por_tipo check (
    (tipo = 'reverso_abono' and revierte_a is not null) or
    (tipo <> 'reverso_abono' and revierte_a is null)
  )
);
create index if not exists idx_movcuenta_cliente
  on public.movimiento_cuenta (tenant_id, cliente_id, created_at);
create index if not exists idx_movcuenta_turno
  on public.movimiento_cuenta (turno_id) where turno_id is not null;
create unique index if not exists idx_movcuenta_idempotencia
  on public.movimiento_cuenta (tenant_id, idempotencia) where idempotencia is not null;
-- Un abono se revierte a lo más una vez (candado a nivel de índice, además del
-- chequeo explícito en revertir_abono para dar un mensaje claro).
create unique index if not exists idx_movcuenta_revierte_a
  on public.movimiento_cuenta (revierte_a) where revierte_a is not null;

alter table public.movimiento_cuenta enable row level security;
grant select on public.movimiento_cuenta to authenticated;
drop policy if exists movimiento_cuenta_select on public.movimiento_cuenta;
create policy movimiento_cuenta_select on public.movimiento_cuenta for select to authenticated
  using (tenant_id = public.current_tenant_id());
-- CANDADO de dinero: escritura SOLO por RPC. Revoke explícito (cinturón y
-- tirantes con el default ACL ya endurecido) — la prueba negativa lo verifica.
revoke insert, update, delete on public.movimiento_cuenta from authenticated;

-- --------------------------------------------------------------------------
-- venta.cliente_id — a qué cliente se fió (nullable). crear_venta lo fija.
-- --------------------------------------------------------------------------
alter table public.venta add column if not exists cliente_id uuid references public.cliente(id);
create index if not exists idx_venta_cliente
  on public.venta (tenant_id, cliente_id) where cliente_id is not null;

-- --------------------------------------------------------------------------
-- turno.total_abonos — snapshot congelado al cerrar: abonos por forma dentro
-- del turno ({"efectivo": N, ...}). Separado de totales_forma_pago (que es
-- "dinero de VENTAS del turno") porque un abono es un flujo distinto (pago
-- contra deuda vieja). El corte muestra ambos por aparte.
-- --------------------------------------------------------------------------
alter table public.turno add column if not exists total_abonos jsonb;

-- --------------------------------------------------------------------------
-- saldo_cliente — vista de saldo por cliente (cargos − abonos). security_invoker
-- para que herede la RLS de las tablas base (PG15+). La usan el estado de
-- cuenta y el reporte de cuentas por cobrar en una sola consulta, sin bajar el
-- libro entero al cliente.
-- --------------------------------------------------------------------------

create or replace view public.saldo_cliente
with (security_invoker = on) as
  select
    c.id             as cliente_id,
    c.tenant_id      as tenant_id,
    c.nombre         as nombre,
    c.telefono       as telefono,
    c.limite_credito as limite_credito,
    c.activo         as activo,
    -- cargo (+) y reverso_abono (+, deshace el abono) suman; abono (−) resta.
    coalesce(sum(case when mc.tipo = 'abono' then -mc.monto else mc.monto end), 0)::integer as saldo
  from public.cliente c
  left join public.movimiento_cuenta mc
    on mc.cliente_id = c.id and mc.tenant_id = c.tenant_id
  group by c.id;
grant select on public.saldo_cliente to authenticated;

-- ==========================================================================
-- crear_venta() — DROP (cambia la aridad) + CREATE con crédito y pago mixto.
-- ==========================================================================
drop function if exists public.crear_venta(uuid, jsonb, jsonb, uuid, timestamptz);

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
  -- Se valida aunque la venta no sea a crédito (una venta en efectivo puede
  -- atribuirse a un cliente); crear_venta es SECURITY DEFINER y salta RLS, así
  -- que este chequeo evita colgar la venta a un cliente de otro tenant.
  if _cliente_id is not null then
    select * into v_cliente from public.cliente
     where id = _cliente_id and tenant_id = v_tenant_id and activo = true;
    if not found then
      raise exception 'Cliente no encontrado o inactivo.';
    end if;
  end if;

  -- Turno: mejor esfuerzo por la hora real (v_creado_en). Prefiere un turno
  -- ABIERTO ante empate de tiempo (ver DECISIÓN 2). Si no hay match, null.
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

  -- Líneas: precio SIEMPRE del catálogo. Redondeo de peso a 3 decimales ANTES
  -- del importe (para que importe y cantidad guardada correspondan), unidad
  -- exige entero, se descuenta existencia y se deja rastro de inventario.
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

  -- Crédito: bloquea la fila del cliente (serializa ventas a crédito
  -- concurrentes del mismo cliente), valida el límite y registra el cargo.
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

-- ==========================================================================
-- registrar_abono() — el cliente paga contra su saldo. Única puerta de abono.
-- DROP (cambia de 5 a 6 args al agregar _permitir_saldo_a_favor; Postgres no
-- reemplaza al cambiar la aridad, crea sobrecarga — ver DECISIÓN 3) + CREATE.
-- ==========================================================================
drop function if exists public.registrar_abono(uuid, integer, text, timestamptz, uuid);

create or replace function public.registrar_abono(
  _cliente_id             uuid,
  _monto                  integer,
  _forma                  text,
  _creado_en              timestamptz default null,
  _idempotencia           uuid default null,
  _permitir_saldo_a_favor boolean default false
)
returns public.movimiento_cuenta
language plpgsql
security definer
set search_path = public
as $$
declare
  v_tenant_id    uuid := public.current_tenant_id();
  v_creado_en    timestamptz := coalesce(_creado_en, now());
  v_turno_id     uuid;
  v_cliente      public.cliente%rowtype;
  v_saldo_actual integer;
  v_a_favor      integer;
  v_mov          public.movimiento_cuenta;
begin
  if v_tenant_id is null then
    raise exception 'Sin tenant en la sesión.';
  end if;
  if _monto is null or _monto <= 0 then
    raise exception 'El abono debe ser mayor a cero.';
  end if;
  if _forma not in ('efectivo', 'tarjeta', 'transferencia') then
    raise exception 'Forma de abono inválida: %', _forma;
  end if;

  -- Reintento idempotente (abono offline): mismo _idempotencia = no duplicar.
  -- ANTES de tocar saldo — un reintento de un abono ya escrito lo regresa tal
  -- cual, sin re-evaluar el saldo a favor (ya ocurrió).
  if _idempotencia is not null then
    select * into v_mov from public.movimiento_cuenta
     where tenant_id = v_tenant_id and idempotencia = _idempotencia;
    if found then
      return v_mov;
    end if;
  end if;

  -- Bloquea la fila del cliente (serializa abonos concurrentes del mismo
  -- cliente, igual que crear_venta con el crédito) para que el chequeo de
  -- saldo a favor lea un saldo estable.
  select * into v_cliente from public.cliente
   where id = _cliente_id and tenant_id = v_tenant_id and activo = true
   for update;
  if not found then
    raise exception 'Cliente no encontrado o inactivo.';
  end if;

  -- Saldo a favor: si el abono excede la deuda, el saldo quedaría negativo (el
  -- negocio le quedaría debiendo). Casi siempre es error de dedo → se rechaza
  -- salvo confirmación (espejo del _permitir_sobregiro de crear_venta).
  select coalesce(sum(case when tipo = 'abono' then -monto else monto end), 0)
    into v_saldo_actual
    from public.movimiento_cuenta
   where tenant_id = v_tenant_id and cliente_id = _cliente_id;

  if _monto > v_saldo_actual and not _permitir_saldo_a_favor then
    v_a_favor := _monto - v_saldo_actual;
    -- RAISE de plpgsql no soporta precisión printf (%.2f dejaría ".2f" literal):
    -- se formatea el peso con to_char y se usa '$%' ('$' literal + placeholder).
    raise exception 'Este abono deja $% a favor del cliente "%" (abono $% mayor al saldo pendiente $%).',
      to_char(v_a_favor / 100.0, 'FM999999990.00'), v_cliente.nombre,
      to_char(_monto / 100.0, 'FM999999990.00'), to_char(v_saldo_actual / 100.0, 'FM999999990.00');
  end if;

  -- Turno como en crear_venta (por cajero + ventana real, prefiere abierto).
  select id into v_turno_id
    from public.turno
   where tenant_id = v_tenant_id
     and cajero_id is not distinct from auth.uid()
     and v_creado_en >= apertura
     and (cierre is null or v_creado_en <= cierre)
   order by (cierre is null) desc, apertura desc
   limit 1;

  insert into public.movimiento_cuenta
    (tenant_id, cliente_id, turno_id, tipo, monto, forma, cajero_id, idempotencia, created_at)
  values
    (v_tenant_id, _cliente_id, v_turno_id, 'abono', _monto, _forma, auth.uid(),
     coalesce(_idempotencia, gen_random_uuid()), v_creado_en)
  returning * into v_mov;

  return v_mov;
end;
$$;

grant execute on function public.registrar_abono(uuid, integer, text, timestamptz, uuid, boolean) to authenticated;

-- ==========================================================================
-- revertir_abono() — deshace un abono equivocado sin romper la inmutabilidad
-- del libro: registra un movimiento COMPENSATORIO (tipo='reverso_abono') que
-- suma de vuelta al saldo. Solo dueño-admin (corrección financiera
-- supervisada). Se atribuye al turno ABIERTO al revertir, nunca al corte ya
-- cerrado del abono original. No se puede revertir dos veces el mismo abono.
-- ==========================================================================
create or replace function public.revertir_abono(_movimiento_id uuid)
returns public.movimiento_cuenta
language plpgsql
security definer
set search_path = public
as $$
declare
  v_tenant_id uuid := public.current_tenant_id();
  v_creado_en timestamptz := now();
  v_abono     public.movimiento_cuenta;
  v_turno_id  uuid;
  v_ya        integer;
  v_rev       public.movimiento_cuenta;
begin
  if v_tenant_id is null then
    raise exception 'Sin tenant en la sesión.';
  end if;
  if not public.has_rol('dueno_admin') then
    raise exception 'Solo el dueño-admin puede revertir un abono.';
  end if;

  select * into v_abono from public.movimiento_cuenta
   where id = _movimiento_id and tenant_id = v_tenant_id;
  if not found then
    raise exception 'Movimiento no encontrado.';
  end if;
  if v_abono.tipo <> 'abono' then
    raise exception 'Solo se puede revertir un abono (este movimiento es "%").', v_abono.tipo;
  end if;

  -- No revertir dos veces el mismo abono (además, el índice único sobre
  -- revierte_a lo garantiza ante una carrera).
  select count(*) into v_ya from public.movimiento_cuenta
   where tenant_id = v_tenant_id and tipo = 'reverso_abono' and revierte_a = _movimiento_id;
  if v_ya > 0 then
    raise exception 'Este abono ya fue revertido.';
  end if;

  -- Turno del reverso = el ABIERTO al momento de revertir (hora real = now()).
  -- Como now() nunca cae dentro de un turno ya cerrado (cierre < now()), el
  -- reverso jamás se atribuye a un corte congelado: cae en el turno abierto o,
  -- si no hay ninguno, en null.
  select id into v_turno_id
    from public.turno
   where tenant_id = v_tenant_id
     and cajero_id is not distinct from auth.uid()
     and v_creado_en >= apertura
     and (cierre is null or v_creado_en <= cierre)
   order by (cierre is null) desc, apertura desc
   limit 1;

  insert into public.movimiento_cuenta
    (tenant_id, cliente_id, turno_id, tipo, monto, forma, cajero_id, revierte_a, created_at)
  values
    (v_tenant_id, v_abono.cliente_id, v_turno_id, 'reverso_abono', v_abono.monto, v_abono.forma,
     auth.uid(), _movimiento_id, v_creado_en)
  returning * into v_rev;

  return v_rev;
end;
$$;

grant execute on function public.revertir_abono(uuid) to authenticated;

-- ==========================================================================
-- cerrar_turno() — misma firma (CREATE OR REPLACE en su lugar). Ahora el
-- efectivo esperado suma también los ABONOS en efectivo del turno NETOS de sus
-- reversos, y se congela total_abonos por aparte. Una venta a crédito no aporta
-- efectivo (su cargo es tipo='cargo', excluido; solo abonos − reversos).
-- ==========================================================================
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
  v_abonos            jsonb;
  v_efectivo_ventas   integer;
  v_efectivo_abonos   integer;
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
  if v_turno.cajero_id is distinct from auth.uid() and not public.has_rol('dueno_admin') then
    raise exception 'Solo el cajero que abrió el turno o un dueño-admin puede cerrarlo.';
  end if;

  -- Ventas por forma (solo cobradas, de este turno).
  select coalesce(jsonb_object_agg(forma, total), '{}'::jsonb) into v_totales
    from (
      select p.forma, sum(p.monto) as total
        from public.pago p
        join public.venta v on v.id = p.venta_id
       where v.turno_id = _turno_id and v.estado = 'cobrada'
       group by p.forma
    ) t;

  -- Abonos por forma NETOS de reversos (atribuidos a este turno vía
  -- movimiento_cuenta.turno_id). Un reverso resta: si un abono en efectivo de
  -- este turno se revirtió (o se revierte uno de otro turno estando este
  -- abierto), el efectivo salió del cajón y baja el esperado.
  select coalesce(jsonb_object_agg(forma, total), '{}'::jsonb) into v_abonos
    from (
      select mc.forma, sum(case when mc.tipo = 'abono' then mc.monto else -mc.monto end) as total
        from public.movimiento_cuenta mc
       where mc.turno_id = _turno_id and mc.tipo in ('abono', 'reverso_abono')
       group by mc.forma
    ) t;

  v_efectivo_ventas := coalesce((v_totales ->> 'efectivo')::integer, 0);
  v_efectivo_abonos := coalesce((v_abonos  ->> 'efectivo')::integer, 0);
  v_efectivo_esperado := v_turno.fondo_inicial + v_efectivo_ventas + v_efectivo_abonos;

  update public.turno
     set estado             = 'cerrado',
         cierre             = now(),
         conteo_efectivo    = _conteo_efectivo,
         efectivo_esperado  = v_efectivo_esperado,
         diferencia         = _conteo_efectivo - v_efectivo_esperado,
         totales_forma_pago = v_totales,
         total_abonos       = v_abonos
   where id = _turno_id
  returning * into v_turno;

  return v_turno;
end;
$$;

grant execute on function public.cerrar_turno(uuid, integer) to authenticated;
