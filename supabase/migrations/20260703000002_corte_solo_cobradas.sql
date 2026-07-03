-- ============================================================================
-- ENSOULVE Brasa — El corte solo suma ventas 'cobradas'
-- (refuerzo a futuro de la revisión del Sprint 5, 2-jul-2026).
--
-- Hoy `venta.estado` solo llega a 'cobrada' (crear_venta() lo fija así; no
-- existe todavía ningún camino que ponga 'cancelada'), así que el desglose
-- por forma de pago del corte no filtraba por estado — inofensivo por ahora,
-- pero el día que se agregue "cancelar venta" (Sprint futuro), sin este
-- filtro el corte contaría el monto de ventas canceladas como efectivo
-- esperado e inflaría la diferencia contra el cajero. Se agrega el filtro
-- `v.estado = 'cobrada'` ahora para que el corte nazca correcto y quien
-- construya la cancelación no tenga que acordarse de este detalle.
--
-- CREATE OR REPLACE con la MISMA firma (uuid, integer): reemplaza la función
-- en su lugar, sin sobrecarga. El único cambio vs. 20260702000001 es el
-- `and v.estado = 'cobrada'` en la subconsulta del desglose. El espejo de
-- este filtro del lado del cliente (resumen en vivo) vive en
-- src/lib/turno/actions.ts (resumenTurno).
-- ============================================================================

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
  if v_turno.cajero_id is distinct from auth.uid() and not public.has_rol('dueno_admin') then
    raise exception 'Solo el cajero que abrió el turno o un dueño-admin puede cerrarlo.';
  end if;

  -- Desglose por forma de pago, solo de las ventas COBRADAS que quedaron con
  -- este turno_id (las canceladas no cuentan; las que se cobraron sin turno
  -- resuelto se cuentan aparte del lado del cliente, no se pierden).
  select coalesce(jsonb_object_agg(forma, total), '{}'::jsonb) into v_totales
    from (
      select p.forma, sum(p.monto) as total
        from public.pago p
        join public.venta v on v.id = p.venta_id
       where v.turno_id = _turno_id
         and v.estado = 'cobrada'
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
