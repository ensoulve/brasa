-- ============================================================================
-- ENSOULVE Brasa — Nombre de la tienda editable por el dueño, y nada más
-- (plan de lanzamiento, Fase 1: pantalla mínima de Configuración; 9-dic-2026).
--
-- Antes: la política tenant_update dejaba al dueño actualizar SU fila de
-- tenant completa por PostgREST, incluidas columnas de cobro y de producto
-- que nunca deben salir de sus manos: plan, estado_suscripcion,
-- modulos_activos, tipo_negocio/familia. Hoy no hay cobro de suscripción, pero
-- el día que lo haya, un dueño podría "pagarse" el plan Completo con una
-- línea de JavaScript. La app nunca escribía tenant, así que no había nada
-- que lo usara.
--
-- Ahora:
--   * authenticated solo puede actualizar `nombre` (lo único que el dueño
--     edita en /configuracion; sale en el encabezado de cada ticket). La
--     política tenant_update sigue exigiendo dueño de esa tienda.
--   * Sin INSERT ni DELETE de tenant para authenticated/anon (tampoco había
--     política que los permitiera; esto lo deja explícito).
--   * CHECK: el nombre no puede quedar vacío ni pasar de 60 caracteres (el
--     encabezado del ticket se parte en renglones de 32/48 columnas; más de
--     60 ya no se lee como nombre).
-- Cambiar plan o módulos será una RPC propia cuando exista el cobro (M2,
-- Fase 3), no una columna abierta.
-- ============================================================================

revoke insert, update, delete on public.tenant from anon, authenticated;
grant update (nombre) on public.tenant to authenticated;

alter table public.tenant
  drop constraint if exists tenant_nombre_valido;
alter table public.tenant
  add constraint tenant_nombre_valido
  check (char_length(btrim(nombre)) between 1 and 60);
