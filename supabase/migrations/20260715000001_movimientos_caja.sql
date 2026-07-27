-- ============================================================================
-- ENSOULVE Brasa — MOVIMIENTOS DE CAJA: entradas / salidas de efectivo (Sprint 13)
--
-- Meter y sacar dinero del cajón FUERA de las ventas (inyectar cambio, pagar al
-- repartidor/proveedor de la caja, retiro parcial a la caja fuerte), con MOTIVO,
-- y que cada movimiento AJUSTE el efectivo esperado del corte — sumando las
-- entradas, restando las salidas. Historial inmutable dentro del turno, mismo
-- patrón de candado que devoluciones (Sprint 10) y abonos (Sprint 7). Plan:
-- docs/06-entrega/Sprint_13_Entradas_Salidas_Caja.md.
--
-- Piezas (leer antes de tocar):
--
--   * movimiento_caja              — evento INMUTABLE de dinero que entra/sale
--                                    del cajón. SIEMPRE dentro de un turno
--                                    abierto (turno_id NOT NULL, a diferencia de
--                                    venta/devolución). El signo lo da `tipo`, no
--                                    el monto (siempre positivo).
--   * registrar_movimiento_caja()  — ÚNICA puerta de alta. SECURITY DEFINER,
--                                    cajero O dueño-admin (operación de mostrador,
--                                    §4) Y dueño del turno (ver DOS CANDADOS
--                                    abajo). Motivo OBLIGATORIO en salida. Turno
--                                    debe estar abierto. Idempotente.
--   * cancelar_movimiento_caja()   — "cancelar" = REVERSO compensatorio, no
--                                    delete (igual que reverso_abono). Inserta un
--                                    reverso_entrada/reverso_salida que anula el
--                                    neto; la fila original queda intacta. Un
--                                    movimiento se reversa UNA sola vez (índice
--                                    único sobre reverso_de). Mismo doble gate.
--   * cerrar_turno()               — el efectivo esperado gana un sumando: el neto
--                                    de caja (+entradas −salidas, netas de
--                                    reversos). Se congelan turno.total_entradas_caja
--                                    y turno.total_salidas_caja (cada una ≥ 0) para
--                                    que el corte impreso liste "Entradas +X /
--                                    Salidas −Y" por separado sin recomputar.
--
-- CANDADO DE DINERO (igual que venta/devolución/movimiento_cuenta): escritura
-- SOLO por los RPC SECURITY DEFINER; `revoke insert, update, delete` a
-- authenticated + RLS por tenant + prueba negativa en rls_isolation.sql. El
-- espejo en vivo del corte vive en src/lib/turno/actions.ts (resumenTurno) y
-- suma entradas / resta salidas igual que aquí.
--
-- DOS CANDADOS DISTINTOS, no uno (endurecimiento previo al merge — los dos RPC
-- de escritura los aplican en este orden):
--   1. ROL     — "¿puedes operar caja?"  cajero O dueño-admin.
--   2. TURNO   — "¿puedes operar ESTA caja?"  el turno debe ser TUYO, o ser
--                dueño-admin. Sin este segundo gate el primero alcanzaba: un
--                cajero del tenant podía meter/sacar dinero del turno de OTRO
--                cajero, y el corte lo firma quien abrió. Misma regla que
--                cerrar_turno(). Probado en rls_isolation.sql §6.11.
-- ============================================================================

-- --------------------------------------------------------------------------
-- 1. movimiento_caja — evento inmutable (candado de dinero como devolución).
-- turno_id es NOT NULL: un movimiento de caja no existe sin caja abierta (a
-- diferencia de venta/devolución, cuyo turno_id es nullable por la cola offline).
-- --------------------------------------------------------------------------
create table if not exists public.movimiento_caja (
  id           uuid primary key default gen_random_uuid(),
  tenant_id    uuid not null references public.tenant(id) on delete cascade,
  turno_id     uuid not null references public.turno(id),   -- SIEMPRE dentro de un turno
  tipo         text not null check (tipo in ('entrada', 'salida', 'reverso_entrada', 'reverso_salida')),
  monto        integer not null check (monto > 0),          -- centavos, SIEMPRE positivo; el signo lo da `tipo`
  motivo       text,                                        -- libre; obligatorio para 'salida' (validado en el RPC, no por CHECK, para dar buen mensaje)
  usuario_id   uuid references public.perfil(id),
  reverso_de   uuid references public.movimiento_caja(id),  -- si es reverso, apunta al movimiento anulado (null en los normales)
  idempotencia uuid,                                        -- doble clic / reintento no duplica (mismo mecanismo que venta/devolución)
  created_at   timestamptz not null default now()
);
create index if not exists idx_movimiento_caja_tenant on public.movimiento_caja (tenant_id, created_at desc);
create index if not exists idx_movimiento_caja_turno  on public.movimiento_caja (turno_id);
create unique index if not exists idx_movimiento_caja_idempotencia
  on public.movimiento_caja (tenant_id, idempotencia) where idempotencia is not null;
-- Un movimiento se reversa UNA sola vez (anti-doble-cancelación).
create unique index if not exists idx_movimiento_caja_reverso_de
  on public.movimiento_caja (reverso_de) where reverso_de is not null;

alter table public.movimiento_caja enable row level security;
grant select on public.movimiento_caja to authenticated;
-- CANDADO de dinero: escritura SOLO por los RPC (SECURITY DEFINER). Revoke
-- explícito (cinturón y tirantes con el default ACL ya endurecido) — las pruebas
-- negativas lo verifican.
revoke insert, update, delete on public.movimiento_caja from authenticated;
drop policy if exists movimiento_caja_select on public.movimiento_caja;
create policy movimiento_caja_select on public.movimiento_caja
  for select to authenticated
  using (tenant_id = public.current_tenant_id());

-- --------------------------------------------------------------------------
-- 2. turno.total_entradas_caja / total_salidas_caja — snapshots congelados al
-- cerrar (centavos, netos de reversos, cada uno ≥ 0). Dos columnas separadas
-- (no una sola con signo) para que el corte liste "Entradas +X / Salidas −Y"
-- por separado, como Eleventa. Se suman/restan aparte de ventas/abonos/devols.
-- --------------------------------------------------------------------------
alter table public.turno add column if not exists total_entradas_caja integer;
alter table public.turno add column if not exists total_salidas_caja  integer;

-- --------------------------------------------------------------------------
-- 3. registrar_movimiento_caja() — ÚNICA puerta de alta de un movimiento.
-- El cliente manda { tipo: 'entrada'|'salida', monto, motivo }. El servidor
-- valida rol, tipo, monto y (en salida) el motivo, exige turno abierto del
-- tenant, y es idempotente. Los reversos NO se crean por aquí (solo por
-- cancelar_movimiento_caja).
-- --------------------------------------------------------------------------
create or replace function public.registrar_movimiento_caja(
  _turno_id     uuid,
  _tipo         text,
  _monto        integer,
  _motivo       text default null,
  _idempotencia uuid default null
)
returns public.movimiento_caja
language plpgsql
security definer
set search_path = public
as $$
declare
  v_tenant_id uuid := public.current_tenant_id();
  v_turno     public.turno%rowtype;
  v_mov       public.movimiento_caja%rowtype;
begin
  if v_tenant_id is null then
    raise exception 'Sin tenant en la sesión.';
  end if;

  -- Rol: cajero O dueño-admin. Meter/sacar cambio y pagar al repartidor es una
  -- operación de MOSTRADOR que el cajero necesita hacer en el momento (decisión
  -- de Abraham, 15-jul; §4 del plan) — a diferencia de la devolución, que sí se
  -- restringe a dueño-admin. Mismo gate que abrir_turno().
  if not (public.has_rol('cajero') or public.has_rol('dueno_admin')) then
    raise exception 'No tienes permiso para registrar movimientos de caja.'
      using errcode = 'insufficient_privilege';
  end if;

  if _tipo not in ('entrada', 'salida') then
    raise exception 'Tipo de movimiento inválido: % (usa entrada o salida).', _tipo;
  end if;
  if _monto is null or _monto <= 0 then
    raise exception 'El monto del movimiento debe ser mayor a cero.';
  end if;

  -- Motivo OBLIGATORIO en salida (a dónde fue el dinero) — rendición de cuentas.
  -- Se valida en el RPC, no con un CHECK, para dar un mensaje claro. En entrada
  -- es opcional.
  if _tipo = 'salida' and (_motivo is null or trim(_motivo) = '') then
    raise exception 'Indica el motivo de la salida de efectivo.';
  end if;

  -- Reintento idempotente ANTES de escribir: un doble clic o reintento con la
  -- misma clave regresa el movimiento ya creado, no uno nuevo.
  if _idempotencia is not null then
    select * into v_mov from public.movimiento_caja
     where tenant_id = v_tenant_id and idempotencia = _idempotencia;
    if found then
      return v_mov;
    end if;
  end if;

  -- El turno debe ser del tenant y estar ABIERTO: un movimiento no entra a un
  -- corte ya cerrado.
  select * into v_turno from public.turno
   where id = _turno_id and tenant_id = v_tenant_id;
  if not found then
    raise exception 'Turno no encontrado.';
  end if;
  if v_turno.estado <> 'abierto' then
    raise exception 'El turno ya está cerrado; no se pueden registrar movimientos.';
  end if;
  -- DUEÑO DEL TURNO (endurecimiento previo al merge): el rol de arriba dice
  -- "puede operar caja"; esto dice "puede operar ESTA caja". Sin él, cualquier
  -- cajero del tenant metía/sacaba dinero del turno de OTRO cajero — el corte
  -- lo firma quien abrió, así que su efectivo esperado no puede moverlo un
  -- tercero. Misma regla que cerrar_turno(); el dueño-admin sí pasa (necesita
  -- poder corregir la caja de un cajero ausente).
  if v_turno.cajero_id is distinct from auth.uid() and not public.has_rol('dueno_admin') then
    raise exception 'Solo el cajero que abrió el turno o un dueño-admin puede registrar movimientos en él.'
      using errcode = 'insufficient_privilege';
  end if;

  insert into public.movimiento_caja
    (tenant_id, turno_id, tipo, monto, motivo, usuario_id, idempotencia)
  values
    (v_tenant_id, _turno_id, _tipo, _monto, nullif(trim(coalesce(_motivo, '')), ''), auth.uid(), _idempotencia)
  returning * into v_mov;

  return v_mov;
end;
$$;

grant execute on function public.registrar_movimiento_caja(uuid, text, integer, text, uuid) to authenticated;

-- --------------------------------------------------------------------------
-- 4. cancelar_movimiento_caja() — "cancelar" = REVERSO, no delete (igual que
-- reverso_abono). Inserta un reverso_entrada/reverso_salida con reverso_de +
-- mismo monto + mismo turno; la fila original queda intacta y el neto se anula.
-- --------------------------------------------------------------------------
create or replace function public.cancelar_movimiento_caja(
  _movimiento_id uuid,
  _idempotencia  uuid default null
)
returns public.movimiento_caja
language plpgsql
security definer
set search_path = public
as $$
declare
  v_tenant_id uuid := public.current_tenant_id();
  v_orig      public.movimiento_caja%rowtype;
  v_turno     public.turno%rowtype;
  v_rev       public.movimiento_caja%rowtype;
  v_tipo_rev  text;
begin
  if v_tenant_id is null then
    raise exception 'Sin tenant en la sesión.';
  end if;

  if not (public.has_rol('cajero') or public.has_rol('dueno_admin')) then
    raise exception 'No tienes permiso para cancelar movimientos de caja.'
      using errcode = 'insufficient_privilege';
  end if;

  -- Reintento idempotente ANTES de escribir (idempotencia opcional).
  if _idempotencia is not null then
    select * into v_rev from public.movimiento_caja
     where tenant_id = v_tenant_id and idempotencia = _idempotencia;
    if found then
      return v_rev;
    end if;
  end if;

  -- Carga el original FOR UPDATE: serializa cancelaciones concurrentes del MISMO
  -- movimiento (la segunda espera, luego ve el reverso ya creado → truena limpio
  -- en vez de por el índice único).
  select * into v_orig from public.movimiento_caja
   where id = _movimiento_id and tenant_id = v_tenant_id
   for update;
  if not found then
    raise exception 'Movimiento de caja no encontrado.';
  end if;

  -- No se reversa un reverso (solo movimientos normales).
  if v_orig.tipo not in ('entrada', 'salida') then
    raise exception 'Ese movimiento ya es una cancelación; no se puede cancelar.';
  end if;

  -- El turno del movimiento debe seguir ABIERTO: no se toca un corte cerrado.
  select * into v_turno from public.turno where id = v_orig.turno_id;
  if not found or v_turno.estado <> 'abierto' then
    raise exception 'El turno ya está cerrado; no se puede cancelar este movimiento.';
  end if;
  -- DUEÑO DEL TURNO — mismo endurecimiento que registrar_movimiento_caja():
  -- anular un movimiento mueve el efectivo esperado igual que crearlo, así que
  -- pide el mismo permiso (cajero del turno o dueño-admin).
  if v_turno.cajero_id is distinct from auth.uid() and not public.has_rol('dueno_admin') then
    raise exception 'Solo el cajero que abrió el turno o un dueño-admin puede cancelar movimientos en él.'
      using errcode = 'insufficient_privilege';
  end if;

  -- Un movimiento se reversa UNA sola vez (el índice único lo garantiza; aquí se
  -- verifica primero para dar un mensaje claro).
  if exists (
    select 1 from public.movimiento_caja where reverso_de = _movimiento_id
  ) then
    raise exception 'Este movimiento ya fue cancelado.';
  end if;

  v_tipo_rev := case v_orig.tipo
                  when 'entrada' then 'reverso_entrada'
                  when 'salida'  then 'reverso_salida'
                end;

  insert into public.movimiento_caja
    (tenant_id, turno_id, tipo, monto, motivo, usuario_id, reverso_de, idempotencia)
  values
    (v_tenant_id, v_orig.turno_id, v_tipo_rev, v_orig.monto, v_orig.motivo, auth.uid(), _movimiento_id, _idempotencia)
  returning * into v_rev;

  return v_rev;
end;
$$;

grant execute on function public.cancelar_movimiento_caja(uuid, uuid) to authenticated;

-- --------------------------------------------------------------------------
-- 5. cerrar_turno() — el efectivo esperado suma el NETO DE CAJA (+entradas
-- −salidas, netas de reversos) y congela los dos snapshots. Misma firma
-- (CREATE OR REPLACE en su lugar). El ÚNICO cambio vs. 20260712000002_
-- devolucion_credito.sql es el sumando de movimiento_caja y las dos columnas
-- congeladas — el resto (efectivo físico de ventas SIN filtrar estado, abonos
-- efectivo netos, devoluciones EN EFECTIVO a_cuenta=false) queda idéntico, así
-- que los casos de corte existentes (efectivo, tarjeta, devoluciones, abonos)
-- dan el mismo resultado (con las dos columnas en 0 cuando no hay movimientos).
-- El espejo en vivo vive en src/lib/turno/actions.ts (resumenTurno).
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
  v_abonos            jsonb;
  v_efectivo_ventas   integer;
  v_efectivo_abonos   integer;
  v_devoluciones      integer;
  v_entradas_caja     integer;
  v_salidas_caja      integer;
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

  select coalesce(jsonb_object_agg(forma, total), '{}'::jsonb) into v_totales
    from (
      select p.forma, sum(p.monto) as total
        from public.pago p
        join public.venta v on v.id = p.venta_id
       where v.turno_id = _turno_id and v.estado = 'cobrada'
       group by p.forma
    ) t;

  select coalesce(jsonb_object_agg(forma, total), '{}'::jsonb) into v_abonos
    from (
      select mc.forma, sum(case when mc.tipo = 'abono' then mc.monto else -mc.monto end) as total
        from public.movimiento_cuenta mc
       where mc.turno_id = _turno_id and mc.tipo in ('abono', 'reverso_abono')
       group by mc.forma
    ) t;

  select coalesce(sum(p.monto), 0) into v_efectivo_ventas
    from public.pago p
    join public.venta v on v.id = p.venta_id
   where v.turno_id = _turno_id and p.forma = 'efectivo';

  -- Devoluciones que salieron EN EFECTIVO del cajón (a_cuenta=false). Las notas
  -- de crédito (a_cuenta=true) bajan el saldo del cliente, no tocan el efectivo.
  select coalesce(sum(d.total), 0) into v_devoluciones
    from public.devolucion d
   where d.turno_id = _turno_id and d.a_cuenta = false;

  -- NUEVO (Sprint 13): entradas y salidas de caja del turno, NETAS de reversos.
  -- Cada una ≥ 0 (un reverso solo existe si hay su original, y cada original se
  -- reversa a lo más una vez). Se congelan por separado; el neto (entradas −
  -- salidas) se suma al efectivo esperado.
  select
    coalesce(sum(case when tipo = 'entrada' then monto
                      when tipo = 'reverso_entrada' then -monto else 0 end), 0),
    coalesce(sum(case when tipo = 'salida' then monto
                      when tipo = 'reverso_salida' then -monto else 0 end), 0)
    into v_entradas_caja, v_salidas_caja
    from public.movimiento_caja
   where turno_id = _turno_id;

  v_efectivo_abonos := coalesce((v_abonos ->> 'efectivo')::integer, 0);
  v_efectivo_esperado := v_turno.fondo_inicial
                       + v_efectivo_ventas
                       + v_efectivo_abonos
                       - v_devoluciones
                       + v_entradas_caja
                       - v_salidas_caja;

  update public.turno
     set estado              = 'cerrado',
         cierre              = now(),
         conteo_efectivo     = _conteo_efectivo,
         efectivo_esperado   = v_efectivo_esperado,
         diferencia          = _conteo_efectivo - v_efectivo_esperado,
         totales_forma_pago  = v_totales,
         total_abonos        = v_abonos,
         total_devoluciones  = v_devoluciones,
         total_entradas_caja = v_entradas_caja,
         total_salidas_caja  = v_salidas_caja
   where id = _turno_id
  returning * into v_turno;

  return v_turno;
end;
$$;

grant execute on function public.cerrar_turno(uuid, integer) to authenticated;
