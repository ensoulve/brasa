-- ============================================================================
-- ENSOULVE Brasa — Cierra el hueco de INSERT en producto.existencia
-- (hallazgo de la revisión de código del Sprint 5, 2-jul-2026).
--
-- Problema: el Sprint 5 recortó el grant de UPDATE de `producto` por columna
-- (20260702000001_turnos_inventario.sql) para que solo crear_venta()/
-- ajustar_inventario() (SECURITY DEFINER) pudieran mover `existencia` — pero
-- NUNCA tocó INSERT. El grant de tabla del Sprint 2
-- (20260629000001_catalogo_comercio.sql: `grant select, insert, update on
-- public.producto to authenticated`) permite INSERT de TODAS las columnas,
-- así que cualquier autenticado podía crear un producto nuevo con una
-- `existencia` arbitraria directo por PostgREST
-- (`supabase.from('producto').insert({ ..., existencia: 999999 })`),
-- saltándose las RPC y sin dejar rastro en `movimiento_inventario` — la misma
-- clase de hueco que UPDATE ya tenía cerrado, por la otra puerta (INSERT).
--
-- Postgres no tiene "deny": revocar el INSERT de tabla y volver a otorgarlo
-- SOLO sobre las columnas permitidas es la única forma de dejar `existencia`
-- fuera (queda en su default 0 al insertar; el stock inicial se carga con
-- ajustar_inventario() tipo 'entrada', que sí deja bitácora). La lista de
-- abajo es EXACTAMENTE la que hoy inserta el alta (crearProducto() en
-- src/lib/catalogo/actions.ts) — no cambia nada para ella. La semilla del
-- catálogo (scripts/import-catalog-seed.mjs) usa el service_role, que salta
-- RLS y grants, así que este candado no la afecta.
-- ============================================================================

revoke insert on public.producto from authenticated;
grant insert (tenant_id, codigo_barras, nombre, marca, presentacion, categoria, unidad_venta, precio, costo, stock_minimo, activo)
  on public.producto to authenticated;
