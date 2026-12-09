-- ============================================================================
-- ENSOULVE Brasa — Alta con código: el dueño crea su cuenta y su tienda, y
-- después da de alta a sus empleados (9-dic-2026, decisión de Abraham: "¿no
-- debería él crear su cuenta?").
--
-- Es la primera pieza del alta self-serve de la Fase 3, sin abrirla a
-- cualquiera: hace falta un código de un solo uso.
--   * Código de TIENDA (empieza con T): lo genera ENSOULVE
--     (`scripts/codigo-alta.mjs`, solo con la llave de la base). Quien lo usa
--     crea una tienda nueva y queda como su dueño.
--   * Código de EMPLEADO (empieza con E): lo genera el dueño en Configuración
--     (`crear_codigo_empleado()`). Quien lo usa entra a ESA tienda como cajero.
--
-- Cómo funciona: la pantalla /registro llama `auth.signUp()` con el código en
-- los metadatos. Un trigger BEFORE INSERT sobre auth.users valida y consume
-- el código (con candado de fila: dos registros con el mismo código no
-- pasan), crea la tienda si toca, y escribe `tenant_id` + `rol` en
-- `raw_app_meta_data`, que es lo que lee current_tenant_id() — así el primer
-- token ya trae su tienda. Un trigger AFTER INSERT crea perfil + usuario_rol
-- (perfil tiene FK a auth.users, por eso no puede ir en el BEFORE). Si el
-- código no sirve, el trigger truena y Supabase Auth no crea el usuario.
-- Sin código, el trigger no hace nada (los usuarios que crean los scripts con
-- la llave de servicio siguen igual). Supabase Auth reescribe los metadatos
-- dentro del mismo registro: ver "Triggers" abajo.
--
-- Los códigos se guardan como huella sha256, nunca en claro, en un schema
-- propio sin permisos para anon/authenticated (PostgREST no lo expone).
-- ============================================================================

create schema if not exists brasa_alta;
revoke all on schema brasa_alta from public, anon, authenticated;

create table if not exists brasa_alta.codigo (
  id            uuid primary key default gen_random_uuid(),
  huella        text not null unique,              -- sha256 hex del código normalizado
  rol           text not null check (rol in ('dueno_admin', 'cajero')),
  tenant_id     uuid references public.tenant (id) on delete cascade, -- tienda destino (empleado)
  nota          text check (nota is null or char_length(nota) <= 80),
  creado_por    uuid,                               -- auth.users.id; null = ENSOULVE (script)
  creado_en     timestamptz not null default now(),
  expira_en     timestamptz not null,
  usado_en      timestamptz,
  usado_por     uuid unique,                        -- auth.users.id de quien lo usó
  tenant_creado uuid references public.tenant (id) on delete set null,
  constraint codigo_destino_valido check (
    (rol = 'dueno_admin' and tenant_id is null) or (rol = 'cajero' and tenant_id is not null)
  )
);
create index if not exists idx_codigo_tenant_pendiente
  on brasa_alta.codigo (tenant_id) where usado_en is null;
revoke all on brasa_alta.codigo from public, anon, authenticated;

-- Mayúsculas y sin guiones/espacios: "t7km-x3vd…" y "T7KMX3VD…" son el mismo.
create or replace function brasa_alta.normalizar(_codigo text)
returns text language sql immutable set search_path = pg_catalog as $$
  select upper(regexp_replace(coalesce(_codigo, ''), '[^A-Za-z0-9]', '', 'g'))
$$;

create or replace function brasa_alta.huella(_codigo text)
returns text language sql immutable set search_path = pg_catalog, brasa_alta as $$
  select encode(sha256(convert_to(brasa_alta.normalizar(_codigo), 'UTF8')), 'hex')
$$;

-- Código de 16 caracteres: el prefijo (T/E) + 15 al azar de un alfabeto sin
-- 0/O ni 1/I/L (se dicta o se copia de un papel): ≈ 74 bits. Los bytes salen
-- de gen_random_uuid() (aleatorio criptográfico, sin pgcrypto), saltando los
-- dos que fijan versión y variante del UUID; 248 = 8·31, sin sesgo.
create or replace function brasa_alta.generar_codigo(_prefijo text)
returns text language plpgsql volatile set search_path = pg_catalog as $$
declare
  c_alfabeto constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  v_bytes bytea;
  v_i int;
  v_b int;
  v_r text := _prefijo;
begin
  if _prefijo not in ('T', 'E') then
    raise exception 'prefijo de código inválido: %', _prefijo;
  end if;
  while length(v_r) < 16 loop
    v_bytes := uuid_send(gen_random_uuid());
    v_i := 0;
    while v_i < 16 and length(v_r) < 16 loop
      if v_i not in (6, 8) then
        v_b := get_byte(v_bytes, v_i);
        if v_b < 248 then
          v_r := v_r || substr(c_alfabeto, (v_b % 31) + 1, 1);
        end if;
      end if;
      v_i := v_i + 1;
    end loop;
  end loop;
  return substr(v_r, 1, 4) || '-' || substr(v_r, 5, 4) || '-' || substr(v_r, 9, 4) || '-' || substr(v_r, 13, 4);
end;
$$;

-- Para ENSOULVE (scripts/codigo-alta.mjs, con la llave de la base): código de
-- tienda nueva. Regresa el código en claro UNA vez; solo se guarda su huella.
create or replace function brasa_alta.crear_codigo_tienda(_nota text, _dias int default 14)
returns text language plpgsql volatile set search_path = pg_catalog, brasa_alta as $$
declare
  v_codigo text := brasa_alta.generar_codigo('T');
begin
  if _dias is null or _dias not between 1 and 60 then
    raise exception 'la vigencia debe ser de 1 a 60 días';
  end if;
  insert into brasa_alta.codigo (huella, rol, nota, expira_en)
  values (brasa_alta.huella(v_codigo), 'dueno_admin', nullif(btrim(_nota), ''), now() + make_interval(days => _dias));
  return v_codigo;
end;
$$;
revoke execute on function brasa_alta.crear_codigo_tienda(text, int) from public, anon, authenticated;

-- Módulos de una tienda nueva de Comercio: los mismos de la tienda piloto,
-- con fiado y venta por peso, que ya están construidos (Sprints 7 y 9).
create or replace function brasa_alta.modulos_comercio()
returns jsonb language sql immutable set search_path = pg_catalog as $$
  select jsonb_build_object(
    'cobro_mostrador', true, 'escaner', true, 'inventario', true, 'turnos', true,
    'fiado', true, 'peso', true,
    'mesas', false, 'kds', false, 'comandero', false, 'ia_voz', false, 'menu_digital', false
  )
$$;

-- ---------------------------------------------------------------------------
-- Triggers sobre auth.users y auth.identities
--
-- OJO con el orden de Supabase Auth (supabase/auth, signup.go): en el MISMO
-- registro hace (1) INSERT del usuario, (2) INSERT de su identidad con
-- `identity_data` = {sub, email} + los metadatos que mandó la app, y (3)
-- `RemoveUnconfirmedIdentities`, que reescribe `raw_user_meta_data` con esos
-- datos (el código regresa) y `raw_app_meta_data` con el mapa que tiene en
-- memoria (sin `tenant_id` ni `rol`: los pondría en cero). Por eso no basta
-- con el BEFORE INSERT: un BEFORE UPDATE vuelve a poner tienda y rol desde
-- `brasa_alta.codigo` (la fuente de verdad: quién usó qué código) y vuelve a
-- quitar el código de los metadatos, y otro trigger lo quita de la identidad.
--
-- Lo mismo cubre el otro camino de Supabase Auth: si el correo ya tenía una
-- cuenta SIN confirmar (p. ej. alguien se registró sin código), signUp no
-- inserta: reusa esa fila y la actualiza. Entonces el código se consume en el
-- UPDATE, solo si la cuenta todavía no es de ninguna tienda.
--
-- Decisión explícita: el registro público de Supabase sigue abierto (lo
-- necesita /registro). Quien se registra SIN código queda en Auth sin tienda:
-- current_tenant_id() es null, RLS no le deja ver nada y la app lo saca
-- (mi_sesion() no trae perfil). No se bloquea en el trigger porque desde la
-- base no se distingue de un usuario creado por los scripts con la llave de
-- servicio (que ponen `app_metadata` DESPUÉS del INSERT).
-- ---------------------------------------------------------------------------
create or replace function brasa_alta.alta_con_codigo()
returns trigger language plpgsql security definer
set search_path = public, brasa_alta, pg_catalog as $$
declare
  v_codigo text := new.raw_user_meta_data ->> 'codigo_alta';
  v_tienda text := nullif(btrim(new.raw_user_meta_data ->> 'tienda'), '');
  v_nombre text := nullif(btrim(new.raw_user_meta_data ->> 'nombre'), '');
  v_c      brasa_alta.codigo%rowtype;
  v_tenant uuid;
begin
  -- El código nunca se queda en los metadatos que el usuario puede leer.
  if new.raw_user_meta_data ? 'codigo_alta' or new.raw_user_meta_data ? 'tienda' then
    new.raw_user_meta_data := new.raw_user_meta_data - 'codigo_alta' - 'tienda';
  end if;

  -- ¿Ya entró con un código? Su tienda y su rol salen del código, siempre
  -- (Supabase Auth reescribe app_metadata con lo que trae en memoria). Un
  -- código nuevo que mande después se ignora: no cambia de tienda.
  select * into v_c from brasa_alta.codigo where usado_por = new.id;
  if found then
    new.raw_app_meta_data := coalesce(new.raw_app_meta_data, '{}'::jsonb)
      || jsonb_build_object('tenant_id', coalesce(v_c.tenant_id, v_c.tenant_creado), 'rol', v_c.rol);
    return new;
  end if;

  if v_codigo is null then
    return new;
  end if;
  -- Una cuenta que ya es de una tienda (los usuarios de los scripts) no usa
  -- códigos: se ignora sin gastarlo.
  if coalesce(new.raw_app_meta_data, '{}'::jsonb) ? 'tenant_id' then
    return new;
  end if;

  if v_nombre is null or char_length(v_nombre) > 80 then
    raise exception 'Escribe tu nombre (máximo 80 caracteres).' using errcode = '22023';
  end if;

  select * into v_c from brasa_alta.codigo where huella = brasa_alta.huella(v_codigo) for update;
  if not found or v_c.usado_en is not null or v_c.expira_en <= now() then
    raise exception 'El código no es válido, ya se usó o ya venció.' using errcode = '22023';
  end if;

  if v_c.rol = 'dueno_admin' then
    if v_tienda is null or char_length(v_tienda) > 60 then
      raise exception 'El nombre de la tienda debe tener entre 1 y 60 caracteres.' using errcode = '22023';
    end if;
    insert into public.tenant (nombre, tipo_negocio, familia, modulos_activos, plan, estado_suscripcion)
    values (v_tienda, 'abarrotes', 'comercio', brasa_alta.modulos_comercio(), 'piloto', 'piloto')
    returning id into v_tenant;
    insert into public.sucursal (tenant_id, nombre, zona_horaria) values (v_tenant, 'Matriz', 'America/Mazatlan');
    insert into public.rol (tenant_id, clave, nombre) values
      (v_tenant, 'cajero', 'Cajero'),
      (v_tenant, 'dueno_admin', 'Dueño / Administrador');
  else
    v_tenant := v_c.tenant_id;
  end if;

  update brasa_alta.codigo
     set usado_en = now(), usado_por = new.id,
         tenant_creado = case when v_c.rol = 'dueno_admin' then v_tenant end
   where id = v_c.id;

  new.raw_app_meta_data := coalesce(new.raw_app_meta_data, '{}'::jsonb)
    || jsonb_build_object('tenant_id', v_tenant, 'rol', v_c.rol);
  return new;
end;
$$;

-- Perfil + rol de quien entró con código. Idempotente: corre después del
-- INSERT y de cualquier UPDATE que toque app_metadata (el camino de la cuenta
-- sin confirmar consume el código en un UPDATE).
create or replace function brasa_alta.alta_con_codigo_perfil()
returns trigger language plpgsql security definer
set search_path = public, brasa_alta, pg_catalog as $$
declare
  v_rol    text;
  v_tenant uuid;
begin
  select c.rol, coalesce(c.tenant_id, c.tenant_creado) into v_rol, v_tenant
    from brasa_alta.codigo c where c.usado_por = new.id;
  if not found or exists (select 1 from public.perfil where id = new.id) then
    return null;
  end if;
  insert into public.perfil (id, tenant_id, nombre)
  values (new.id, v_tenant, btrim(new.raw_user_meta_data ->> 'nombre'));
  insert into public.usuario_rol (tenant_id, perfil_id, rol_id)
  select v_tenant, new.id, r.id from public.rol r where r.tenant_id = v_tenant and r.clave = v_rol;
  return null;
end;
$$;

-- La identidad de correo guarda una copia de los metadatos del registro.
create or replace function brasa_alta.identidad_sin_codigo()
returns trigger language plpgsql security definer
set search_path = pg_catalog as $$
begin
  new.identity_data := new.identity_data - 'codigo_alta' - 'tienda';
  return new;
end;
$$;

revoke execute on function brasa_alta.alta_con_codigo() from public, anon, authenticated;
revoke execute on function brasa_alta.alta_con_codigo_perfil() from public, anon, authenticated;
revoke execute on function brasa_alta.identidad_sin_codigo() from public, anon, authenticated;

drop trigger if exists brasa_alta_con_codigo on auth.users;
create trigger brasa_alta_con_codigo
  before insert on auth.users
  for each row
  when (new.raw_user_meta_data ? 'codigo_alta')
  execute function brasa_alta.alta_con_codigo();

drop trigger if exists brasa_alta_con_codigo_upd on auth.users;
create trigger brasa_alta_con_codigo_upd
  before update on auth.users
  for each row
  when (new.raw_user_meta_data ? 'codigo_alta'
        or new.raw_user_meta_data ? 'tienda'
        or new.raw_app_meta_data is distinct from old.raw_app_meta_data)
  execute function brasa_alta.alta_con_codigo();

drop trigger if exists brasa_alta_con_codigo_perfil on auth.users;
create trigger brasa_alta_con_codigo_perfil
  after insert on auth.users
  for each row
  when (new.raw_app_meta_data ? 'tenant_id')
  execute function brasa_alta.alta_con_codigo_perfil();

drop trigger if exists brasa_alta_con_codigo_perfil_upd on auth.users;
create trigger brasa_alta_con_codigo_perfil_upd
  after update on auth.users
  for each row
  when (new.raw_app_meta_data ? 'tenant_id'
        and new.raw_app_meta_data is distinct from old.raw_app_meta_data)
  execute function brasa_alta.alta_con_codigo_perfil();

drop trigger if exists brasa_alta_identidad_sin_codigo on auth.identities;
create trigger brasa_alta_identidad_sin_codigo
  before insert or update on auth.identities
  for each row
  when (new.identity_data ? 'codigo_alta' or new.identity_data ? 'tienda')
  execute function brasa_alta.identidad_sin_codigo();

-- ---------------------------------------------------------------------------
-- Códigos de empleado: los maneja el dueño desde Configuración
-- ---------------------------------------------------------------------------
create or replace function public.crear_codigo_empleado(_nota text)
returns jsonb language plpgsql volatile security definer
set search_path = public, brasa_alta, pg_catalog as $$
declare
  v_tenant uuid := public.current_tenant_id();
  v_codigo text;
  v_expira timestamptz := now() + interval '7 days';
  v_pendientes int;
begin
  if v_tenant is null or not public.has_rol('dueno_admin') then
    raise exception 'Solo el dueño puede dar de alta empleados.' using errcode = '42501';
  end if;
  if _nota is null or char_length(btrim(_nota)) not between 1 and 80 then
    raise exception 'Escribe para quién es el código (máximo 80 caracteres).' using errcode = '22023';
  end if;
  select count(*) into v_pendientes from brasa_alta.codigo
   where tenant_id = v_tenant and usado_en is null and expira_en > now();
  if v_pendientes >= 10 then
    raise exception 'Ya hay 10 códigos sin usar. Cancela alguno antes de crear otro.' using errcode = '22023';
  end if;
  v_codigo := brasa_alta.generar_codigo('E');
  insert into brasa_alta.codigo (huella, rol, tenant_id, nota, creado_por, expira_en)
  values (brasa_alta.huella(v_codigo), 'cajero', v_tenant, btrim(_nota), auth.uid(), v_expira);
  return jsonb_build_object('codigo', v_codigo, 'expira_en', v_expira);
end;
$$;

create or replace function public.codigos_empleado_pendientes()
returns table (id uuid, nota text, creado_en timestamptz, expira_en timestamptz)
language plpgsql stable security definer
set search_path = public, brasa_alta, pg_catalog as $$
begin
  if not public.has_rol('dueno_admin') then
    raise exception 'Solo el dueño puede ver los códigos de alta.' using errcode = '42501';
  end if;
  return query
    select c.id, c.nota, c.creado_en, c.expira_en
      from brasa_alta.codigo c
     where c.tenant_id = public.current_tenant_id() and c.usado_en is null and c.expira_en > now()
     order by c.creado_en;
end;
$$;

create or replace function public.cancelar_codigo_empleado(_id uuid)
returns void language plpgsql volatile security definer
set search_path = public, brasa_alta, pg_catalog as $$
begin
  if not public.has_rol('dueno_admin') then
    raise exception 'Solo el dueño puede cancelar códigos de alta.' using errcode = '42501';
  end if;
  update brasa_alta.codigo set expira_en = now()
   where id = _id and tenant_id = public.current_tenant_id() and usado_en is null;
  if not found then
    raise exception 'Ese código ya no está pendiente.' using errcode = '22023';
  end if;
end;
$$;

revoke execute on function public.crear_codigo_empleado(text) from public, anon;
revoke execute on function public.codigos_empleado_pendientes() from public, anon;
revoke execute on function public.cancelar_codigo_empleado(uuid) from public, anon;
grant execute on function public.crear_codigo_empleado(text) to authenticated;
grant execute on function public.codigos_empleado_pendientes() to authenticated;
grant execute on function public.cancelar_codigo_empleado(uuid) to authenticated;
