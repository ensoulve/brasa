-- ============================================================================
-- ENSOULVE Brasa — Solo el dueño activa o desactiva productos
-- (Sprint 21 · D, 9-dic-2026).
--
-- El Sprint 21 agrega "Desactivar seleccionados" en /catalogo y deja esa
-- función al dueño, igual que el precio en lote y el ajuste de inventario
-- (decisión del sprint). La pantalla ya escondía el botón a la cajera, pero ni
-- la acción del servidor ni la base lo exigían: con su sesión, una cajera
-- podía sacar productos del catálogo de cobro directo por PostgREST.
--
-- Se usa el mismo trigger que ya vigila precio y costo (20261209000004): un
-- cambio de `activo` de alguien que no es dueño truena. Los scripts (sin
-- usuario en el JWT) siguen pudiendo, igual que con los precios. El alta no
-- cambia: la cajera da de alta productos activos como siempre.
-- ============================================================================

create or replace function public.vigilar_precio_producto()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_usuario uuid := auth.uid();
  v_dueno   boolean := v_usuario is null or public.has_rol('dueno_admin');
begin
  if tg_op = 'INSERT' then
    if new.costo is not null and not v_dueno then
      raise exception 'Solo el dueño puede capturar el costo de un producto.'
        using errcode = 'insufficient_privilege';
    end if;
    if new.precio is not null then
      insert into public.cambio_precio (tenant_id, producto_id, campo, antes, despues, usuario_id)
      values (new.tenant_id, new.id, 'precio', null, new.precio, v_usuario);
    end if;
    if new.costo is not null then
      insert into public.cambio_precio (tenant_id, producto_id, campo, antes, despues, usuario_id)
      values (new.tenant_id, new.id, 'costo', null, new.costo, v_usuario);
    end if;
    return new;
  end if;

  -- UPDATE
  if new.activo is distinct from old.activo and not v_dueno then
    raise exception 'Solo el dueño puede activar o desactivar productos.'
      using errcode = 'insufficient_privilege';
  end if;
  if new.precio is distinct from old.precio then
    if not v_dueno then
      raise exception 'Solo el dueño puede cambiar el precio de un producto.'
        using errcode = 'insufficient_privilege';
    end if;
    insert into public.cambio_precio (tenant_id, producto_id, campo, antes, despues, usuario_id)
    values (new.tenant_id, new.id, 'precio', old.precio, new.precio, v_usuario);
  end if;
  if new.costo is distinct from old.costo then
    if not v_dueno then
      raise exception 'Solo el dueño puede cambiar el costo de un producto.'
        using errcode = 'insufficient_privilege';
    end if;
    insert into public.cambio_precio (tenant_id, producto_id, campo, antes, despues, usuario_id)
    values (new.tenant_id, new.id, 'costo', old.costo, new.costo, v_usuario);
  end if;
  return new;
end;
$$;
revoke execute on function public.vigilar_precio_producto() from public, anon, authenticated;

drop trigger if exists trg_vigilar_precio_producto on public.producto;
create trigger trg_vigilar_precio_producto
  after insert or update of precio, costo, activo on public.producto
  for each row execute function public.vigilar_precio_producto();
