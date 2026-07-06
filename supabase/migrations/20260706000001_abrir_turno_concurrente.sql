-- ============================================================================
-- ENSOULVE Brasa — Concurrencia al abrir turno (Sprint 7 · Deuda Técnica)
--
-- Redefine abrir_turno() para capturar excepciones de violación de índice
-- único parcial (idx_turno_tenant_abierto) y retornar un mensaje de error
-- controlado bajo condiciones de carrera extremas.
-- ============================================================================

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
  -- parcial sigue siendo la garantía real contra una condición de carrera
  -- entre este select y el insert de abajo.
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
exception
  when unique_violation then
    raise exception 'Ya hay un turno abierto en esta tienda. Ciérralo antes de abrir uno nuevo.';
end;
$$;
