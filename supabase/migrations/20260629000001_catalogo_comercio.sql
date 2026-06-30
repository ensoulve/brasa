-- ============================================================================
-- ENSOULVE Brasa — Catálogo de productos, vertical Comercio (Sprint 2 · E1)
-- Modelo_de_Datos §12. Solo aplica cuando tenant.familia = comercio.
-- Precios en centavos (entero exacto, nunca float).
-- codigo_barras nullable: productos sin EAN (granel, artículo propio…).
-- Unique parcial sobre (tenant_id, codigo_barras) donde código no es NULL.
-- ============================================================================

create table if not exists public.producto (
  id            uuid        primary key default gen_random_uuid(),
  tenant_id     uuid        not null references public.tenant(id) on delete cascade,
  codigo_barras text,                               -- EAN-8/12/13/14; NULL = sin código
  nombre        text        not null,
  marca         text,
  presentacion  text,                               -- "500 g", "1 L", "paq 12"…
  categoria     text,                               -- bebidas|botanas|abarrote|dulces|lacteos|limpieza_higiene
  unidad_venta  text        not null default 'pieza', -- pieza|kg|gramo|metro|caja|saco|bulto
  precio        integer,                            -- centavos; NULL hasta que la tienda lo fije
  costo         integer,                            -- centavos; opcional
  activo        boolean     not null default true,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

-- Un tenant no puede repetir el mismo código de barras.
-- Constraint nombrado (requerido por PostgREST para upsert con onConflict).
-- Los NULL son excluidos automáticamente por Postgres: múltiples productos
-- sin código en el mismo tenant son válidos (p.ej. artículos a granel).
alter table public.producto
  drop constraint if exists uc_producto_tenant_barcode;
alter table public.producto
  add constraint uc_producto_tenant_barcode unique (tenant_id, codigo_barras);

create index if not exists idx_producto_tenant on public.producto (tenant_id);
create index if not exists idx_producto_activo on public.producto (tenant_id, activo);
-- Búsqueda de texto completo sobre nombre (GIN; requiere vector en español).
create index if not exists idx_producto_nombre_fts
  on public.producto using gin (to_tsvector('spanish', nombre));

create or replace trigger trg_producto_updated
  before update on public.producto
  for each row execute function public.set_updated_at();

-- RLS — mismo patrón que el núcleo (current_tenant_id() lee del JWT).
alter table public.producto enable row level security;

grant select, insert, update on public.producto to authenticated;

-- Cualquier usuario autenticado del tenant puede leer todos los productos
-- (activos e inactivos; el dueño necesita ver los inactivos para reactivarlos).
drop policy if exists producto_select on public.producto;
create policy producto_select on public.producto
  for select to authenticated
  using (tenant_id = public.current_tenant_id());

-- Cajero y dueño-admin pueden dar de alta productos (alta al escanear).
drop policy if exists producto_insert on public.producto;
create policy producto_insert on public.producto
  for insert to authenticated
  with check (tenant_id = public.current_tenant_id());

-- Cajero puede actualizar precio; dueño puede editar todo.
-- La restricción de quién edita qué campo se aplica en la capa de aplicación.
drop policy if exists producto_update on public.producto;
create policy producto_update on public.producto
  for update to authenticated
  using  (tenant_id = public.current_tenant_id())
  with check (tenant_id = public.current_tenant_id());

-- Sin política de DELETE: borrado lógico (activo = false). Sin DELETE grant.
