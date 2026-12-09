-- ============================================================================
-- ENSOULVE Brasa — Reporte de periodo calculado en la base (auditoría
-- 9-dic-2026, hallazgo A5; también cierra la parte de M1 que tocaba reportes).
--
-- Problema: /reportes bajaba a la app TODAS las ventas del periodo (con sus
-- líneas y pagos) y TODO el catálogo para sumar en JavaScript. PostgREST
-- devuelve como máximo 1000 filas por consulta (max_rows de Supabase), así que
-- un mes con más de 1000 tickets, o un catálogo de más de 1000 productos,
-- sumaba de menos SIN ningún error. Y aunque se paginara, un rango de un año
-- bajaría decenas de miles de filas a un Worker de Cloudflare.
--
-- Arreglo: reporte_periodo() hace las mismas cuentas en SQL y devuelve solo el
-- resumen (jsonb). Reglas, idénticas a las de src/lib/reportes/actions.ts
-- antes de este cambio, salvo la (5):
--   1. Ventas: solo estado 'cobrada', created_at en [_inicio, _fin).
--   2. Crédito otorgado = por venta, max(0, total − pagos reales).
--   3. Ganancia por línea = round((precio_unitario − costo) × cantidad), con
--      costo = costo_unitario congelado o, si falta, el costo ACTUAL del
--      producto (línea "aproximada"); sin ninguno de los dos la línea no suma
--      y se cuenta como "sin costo". El redondeo es floor(x + 0.5), el mismo
--      que Math.round de JavaScript, línea por línea.
--   4. Más vendidos: por producto (o por nombre si la línea no tiene
--      producto), ordenados por importe; el nombre es el de la venta más
--      reciente.
--   5. Abonos del periodo NETOS de reversos (antes se sumaban solo los
--      'abono'): un reverso_abono devuelve dinero del cajón, así que resta en
--      el periodo en que ocurrió — igual que ya lo hacen el corte de caja
--      (cerrar_turno) y resumenTurno. "Cobrado en efectivo" ya no se infla con
--      abonos que se deshicieron.
--   6. Inventario sobre TODO el catálogo (activo e inactivo): valor =
--      Σ round(existencia × costo); stock bajo = activos con stock_minimo y
--      existencia ≤ stock_minimo.
--   7. Cuentas por cobrar = Σ saldo > 0 de saldo_cliente.
--
-- Seguridad: SECURITY INVOKER (la RLS por tienda y la política de usuario
-- activo aplican tal cual) y solo dueño-admin: el reporte trae costos y
-- ganancias, y antes la Server Action no revisaba rol (la página sí, pero una
-- Server Action se puede llamar sin pasar por la página).
-- ============================================================================

create or replace function public.reporte_periodo(
  _inicio timestamptz,
  _fin    timestamptz,
  _top    integer default 10
)
returns jsonb
language plpgsql
stable
security invoker
set search_path = public
as $$
declare
  v_ventas      jsonb;
  v_pagos       jsonb;
  v_abonos      jsonb;
  v_ganancia    jsonb;
  v_top         jsonb;
  v_inventario  jsonb;
  v_por_cobrar  bigint;
begin
  if not public.has_rol('dueno_admin') then
    raise exception 'Solo el dueño puede ver los reportes.'
      using errcode = 'insufficient_privilege';
  end if;
  if _inicio is null or _fin is null or _fin <= _inicio then
    raise exception 'Periodo inválido.' using errcode = 'invalid_parameter_value';
  end if;
  if _top is null or _top < 1 or _top > 100 then
    raise exception 'El tope de más vendidos debe estar entre 1 y 100.'
      using errcode = 'invalid_parameter_value';
  end if;

  -- Todo sale de las ventas cobradas del periodo; cada bloque repite el mismo
  -- CTE (una función STABLE no puede crear tablas temporales).

  -- (1) y (2): tickets, ingreso y crédito otorgado.
  with ventas as (
    select v.id, v.total
    from public.venta v
    where v.estado = 'cobrada' and v.created_at >= _inicio and v.created_at < _fin
  )
  select jsonb_build_object(
           'numTickets',      count(*),
           'ventasIngreso',   coalesce(sum(x.total), 0),
           'creditoOtorgado', coalesce(sum(greatest(0, x.total - x.pagado)), 0)
         )
    into v_ventas
  from (
    select ve.id, ve.total, coalesce(sum(p.monto), 0) as pagado
    from ventas ve
    left join public.pago p on p.venta_id = ve.id
    group by ve.id, ve.total
  ) x;

  with ventas as (
    select v.id
    from public.venta v
    where v.estado = 'cobrada' and v.created_at >= _inicio and v.created_at < _fin
  )
  select coalesce(jsonb_object_agg(forma, monto), '{}'::jsonb) into v_pagos
  from (
    select p.forma, sum(p.monto) as monto
    from public.pago p
    join ventas ve on ve.id = p.venta_id
    group by p.forma
  ) x;

  -- (5) Abonos netos de reversos, por forma.
  select coalesce(jsonb_object_agg(forma, monto), '{}'::jsonb) into v_abonos
  from (
    select mc.forma,
           sum(case when mc.tipo = 'abono' then mc.monto else -mc.monto end) as monto
    from public.movimiento_cuenta mc
    where mc.tipo in ('abono', 'reverso_abono')
      and mc.created_at >= _inicio
      and mc.created_at <  _fin
    group by mc.forma
  ) x;

  -- (3) Ganancia y (4) más vendidos, sobre las líneas de esas ventas.
  with lineas as (
    select l.precio_unitario, l.cantidad, l.costo_unitario, pr.costo as costo_actual
    from public.venta v
    join public.venta_linea l on l.venta_id = v.id
    left join public.producto pr on pr.id = l.producto_id
    where v.estado = 'cobrada' and v.created_at >= _inicio and v.created_at < _fin
  )
  select jsonb_build_object(
           'monto', coalesce(sum(
             floor((precio_unitario - coalesce(costo_unitario, costo_actual)) * cantidad + 0.5)
           ) filter (where coalesce(costo_unitario, costo_actual) is not null), 0)::bigint,
           'totalLineas',       count(*),
           'lineasAproximadas', count(*) filter (where costo_unitario is null and costo_actual is not null),
           'lineasSinCosto',    count(*) filter (where costo_unitario is null and costo_actual is null)
         )
    into v_ganancia
  from lineas;

  with lineas as (
    select l.producto_id, l.nombre, l.cantidad, l.importe, pr.vendido_por, v.created_at
    from public.venta v
    join public.venta_linea l on l.venta_id = v.id
    left join public.producto pr on pr.id = l.producto_id
    where v.estado = 'cobrada' and v.created_at >= _inicio and v.created_at < _fin
  )
  select coalesce(jsonb_agg(jsonb_build_object(
           'productoId', producto_id,
           'nombre',     nombre,
           'vendidoPor', vendido_por,
           'cantidad',   cantidad,
           'importe',    importe
         ) order by importe desc, nombre), '[]'::jsonb)
    into v_top
  from (
    select producto_id,
           (array_agg(nombre order by created_at desc))[1] as nombre,
           max(vendido_por) as vendido_por,
           sum(cantidad) as cantidad,
           sum(importe) as importe
    from lineas
    group by producto_id, case when producto_id is null then nombre end
    order by sum(importe) desc, 2
    limit _top
  ) x;

  -- (6) Inventario: todo el catálogo de la tienda (RLS).
  select jsonb_build_object(
           'valorTotal', coalesce(sum(floor(p.existencia * p.costo + 0.5))
                                  filter (where p.costo is not null), 0)::bigint,
           'productosSinCosto', count(*) filter (where p.costo is null and p.existencia > 0),
           'stockBajo', coalesce(
             jsonb_agg(jsonb_build_object(
               'id', p.id, 'nombre', p.nombre,
               'existencia', p.existencia, 'stockMinimo', p.stock_minimo
             ) order by p.existencia, p.nombre)
             filter (where p.activo and p.stock_minimo is not null and p.existencia <= p.stock_minimo),
             '[]'::jsonb)
         )
    into v_inventario
  from public.producto p;

  -- (7) Cuentas por cobrar.
  select coalesce(sum(s.saldo), 0) into v_por_cobrar
  from public.saldo_cliente s
  where s.saldo > 0;

  return v_ventas || jsonb_build_object(
    'desglosePagos',         v_pagos,
    'desgloseAbonos',        v_abonos,
    'ganancia',              v_ganancia,
    'masVendidos',           v_top,
    'inventario',            v_inventario,
    'cuentasPorCobrarTotal', v_por_cobrar
  );
end;
$$;

revoke execute on function public.reporte_periodo(timestamptz, timestamptz, integer) from public, anon;
grant execute on function public.reporte_periodo(timestamptz, timestamptz, integer) to authenticated;
