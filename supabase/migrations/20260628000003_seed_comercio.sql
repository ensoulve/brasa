-- ============================================================================
-- ENSOULVE Brasa — Seed del tenant piloto (Sprint 1 · E0)
-- familia = comercio  ->  pantalla principal = cobro de mostrador.
-- Módulos de restaurante apagados. Idempotente.
-- Los usuarios (auth) se crean con scripts/seed-users.mjs (npm run db:seed).
-- ============================================================================

-- Tenant piloto (la tienda del papá) — vertical Comercio.
insert into public.tenant (id, nombre, rfc, tipo_negocio, familia, modulos_activos, plan, estado_suscripcion)
values (
  '11111111-1111-1111-1111-111111111111',
  'Tienda Piloto (Comercio)',
  null,
  'abarrotes',
  'comercio',
  jsonb_build_object(
    'cobro_mostrador', true,
    'escaner',         true,
    'inventario',      true,
    'turnos',          true,
    'fiado',           false,   -- fast-follow v1.1
    'peso',            false,   -- fast-follow v1.1 (forrajes)
    'mesas',           false,   -- restaurante: apagado
    'kds',             false,   -- restaurante: apagado
    'comandero',       false,   -- restaurante: apagado
    'ia_voz',          false,   -- restaurante: apagado
    'menu_digital',    false    -- restaurante: apagado
  ),
  'piloto',
  'piloto'
)
-- `do nothing`, NO `do update`: si la tienda ya existe, sus datos reales
-- (nombre que sale en el ticket, módulos que activó el dueño) mandan. Antes
-- esto los regresaba a los de fábrica cada vez que se reaplicaban las
-- migraciones (auditoría 9-dic-2026). La semilla solo crea, nunca pisa.
on conflict (id) do nothing;

-- Sucursal principal.
insert into public.sucursal (id, tenant_id, nombre, zona_horaria)
values (
  '11111111-1111-1111-1111-1111111111a1',
  '11111111-1111-1111-1111-111111111111',
  'Matriz',
  'America/Mazatlan'
)
on conflict (id) do nothing;

-- Roles del tenant (cajero / dueño-admin).
insert into public.rol (tenant_id, clave, nombre) values
  ('11111111-1111-1111-1111-111111111111', 'cajero',      'Cajero'),
  ('11111111-1111-1111-1111-111111111111', 'dueno_admin', 'Dueño / Administrador')
on conflict (tenant_id, clave) do nothing;
