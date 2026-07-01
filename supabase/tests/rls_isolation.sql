-- ============================================================================
-- Prueba de aislamiento multi-tenant (RLS) — Sprint 1, DoD de E0.
-- Verifica que un usuario de un tenant NO puede leer datos de otro tenant.
-- Corre con:  npm run db:test   (scripts/run-rls-test.mjs, contra SUPABASE_DB_URL)
-- Lanza EXCEPTION si el aislamiento se rompe; hace ROLLBACK siempre (no deja basura).
-- ============================================================================
begin;

-- Datos de prueba (insertados como owner: a este rol no le aplica RLS) --------
insert into public.tenant (id, nombre, tipo_negocio, familia) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Tienda A', 'abarrotes', 'comercio'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'Tienda B', 'abarrotes', 'comercio');

insert into public.sucursal (tenant_id, nombre) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Matriz A'),
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Bodega A'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'Matriz B');

insert into public.producto (tenant_id, codigo_barras, nombre, precio) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '7501055300114', 'Coca-Cola 600 ml', 1800),
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '7501031310051', 'Sabritas 45 g',    1500),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', '7501055300114', 'Coca-Cola 600 ml', 2000);

-- venta de prueba por tenant (cajero_id NULL: no hay un perfil real en este
-- fixture). Inserción directa como owner, sin pasar por crear_venta().
-- idempotencia explícita (en vez de dejar el default gen_random_uuid()) para
-- poder probar más abajo el reintento idempotente contra un valor conocido.
insert into public.venta (id, tenant_id, folio, subtotal, total, idempotencia) values
  ('cccccccc-cccc-cccc-cccc-ccccccccccc1', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'C1-000001', 1800, 1800, 'dddddddd-dddd-dddd-dddd-ddddddddddd1'),
  ('cccccccc-cccc-cccc-cccc-ccccccccccc2', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'C1-000001', 2000, 2000, 'dddddddd-dddd-dddd-dddd-ddddddddddd2');

insert into public.venta_linea (venta_id, tenant_id, nombre, precio_unitario, cantidad, importe) values
  ('cccccccc-cccc-cccc-cccc-ccccccccccc1', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Coca-Cola 600 ml', 1800, 1, 1800),
  ('cccccccc-cccc-cccc-cccc-ccccccccccc2', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'Coca-Cola 600 ml', 2000, 1, 2000);

insert into public.pago (venta_id, tenant_id, forma, monto, recibido, cambio) values
  ('cccccccc-cccc-cccc-cccc-ccccccccccc1', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'efectivo', 1800, 2000, 200),
  ('cccccccc-cccc-cccc-cccc-ccccccccccc2', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'efectivo', 2000, 2000, 0);

-- Arranca el contador de folio en 1 para ambos tenants, para que la PRÓXIMA
-- venta real que logre insertarse más abajo (Sprint 4 · prueba de _creado_en)
-- calcule folio 'C1-000002' y no choque con el 'C1-000001' ya sembrado arriba.
insert into public.folio_contador (tenant_id, siguiente) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 1),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 1);

-- ---- Como usuario del TENANT A ---------------------------------------------
-- Se fija el claim como owner y luego se cambia al rol authenticated (RLS aplica).
select set_config(
  'request.jwt.claims',
  '{"role":"authenticated","sub":"00000000-0000-0000-0000-00000000000a","app_metadata":{"tenant_id":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa"}}',
  true
);
set local role authenticated;

do $$
declare
  v_propias int; v_de_b int; v_tenants int; v_prods int; v_prods_b int;
  v_ventas int; v_ventas_b int; v_lineas int; v_lineas_b int; v_pagos int; v_pagos_b int;
begin
  select count(*) into v_propias from public.sucursal;
  assert v_propias = 2, format('Tenant A debería ver 2 sucursales propias, vio %s', v_propias);

  select count(*) into v_de_b from public.sucursal
   where tenant_id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';
  assert v_de_b = 0, format('FUGA: Tenant A vio %s sucursal(es) del Tenant B', v_de_b);

  select count(*) into v_tenants from public.tenant;
  assert v_tenants = 1, format('Tenant A debería ver solo su tenant, vio %s', v_tenants);

  -- producto: Tenant A ve 2 propios, cero del B.
  select count(*) into v_prods from public.producto;
  assert v_prods = 2, format('Tenant A debería ver 2 productos propios, vio %s', v_prods);

  select count(*) into v_prods_b from public.producto
   where tenant_id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';
  assert v_prods_b = 0, format('FUGA: Tenant A vio %s producto(s) del Tenant B', v_prods_b);

  -- venta / venta_linea / pago: Tenant A ve 1 propia, cero del B.
  select count(*) into v_ventas from public.venta;
  assert v_ventas = 1, format('Tenant A debería ver 1 venta propia, vio %s', v_ventas);
  select count(*) into v_ventas_b from public.venta where tenant_id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';
  assert v_ventas_b = 0, format('FUGA: Tenant A vio %s venta(s) del Tenant B', v_ventas_b);

  select count(*) into v_lineas from public.venta_linea;
  assert v_lineas = 1, format('Tenant A debería ver 1 línea de venta propia, vio %s', v_lineas);
  select count(*) into v_lineas_b from public.venta_linea where tenant_id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';
  assert v_lineas_b = 0, format('FUGA: Tenant A vio %s línea(s) de venta del Tenant B', v_lineas_b);

  select count(*) into v_pagos from public.pago;
  assert v_pagos = 1, format('Tenant A debería ver 1 pago propio, vio %s', v_pagos);
  select count(*) into v_pagos_b from public.pago where tenant_id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';
  assert v_pagos_b = 0, format('FUGA: Tenant A vio %s pago(s) del Tenant B', v_pagos_b);
end $$;

-- ---- venta solo se escribe vía crear_venta() (SECURITY DEFINER) -----------
-- Un usuario autenticado normal NO debe poder insertar/actualizar venta
-- directo por PostgREST — si esto vuelve a fallar, el candado se rompió.
do $$
begin
  begin
    insert into public.venta (tenant_id, folio, subtotal, total)
    values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'C1-999999', 100, 100);
    raise exception 'FUGA: un usuario autenticado pudo insertar en venta directo (sin pasar por crear_venta())';
  exception
    when insufficient_privilege then null; -- esperado
  end;

  begin
    update public.venta set total = 1 where tenant_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
    raise exception 'FUGA: un usuario autenticado pudo actualizar venta directo (sin pasar por crear_venta())';
  exception
    when insufficient_privilege then null; -- esperado
  end;

  begin
    insert into public.venta_linea (venta_id, tenant_id, nombre, precio_unitario, cantidad, importe)
    values ('cccccccc-cccc-cccc-cccc-ccccccccccc1', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'x', 100, 1, 100);
    raise exception 'FUGA: un usuario autenticado pudo insertar en venta_linea directo';
  exception
    when insufficient_privilege then null; -- esperado
  end;

  begin
    insert into public.pago (venta_id, tenant_id, forma, monto)
    values ('cccccccc-cccc-cccc-cccc-ccccccccccc1', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'efectivo', 100);
    raise exception 'FUGA: un usuario autenticado pudo insertar en pago directo';
  exception
    when insufficient_privilege then null; -- esperado
  end;

  begin
    perform siguiente from public.folio_contador where tenant_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
    raise exception 'FUGA: un usuario autenticado pudo leer folio_contador directo';
  exception
    when insufficient_privilege then null; -- esperado
  end;

  begin
    insert into public.folio_contador (tenant_id, siguiente)
    values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 999);
    raise exception 'FUGA: un usuario autenticado pudo insertar en folio_contador directo';
  exception
    when insufficient_privilege then null; -- esperado
  end;
end $$;

-- ---- crear_venta() sigue pudiendo escribir pese al candado de arriba ------
-- (SECURITY DEFINER corre con privilegios del dueño, no de `authenticated`).
-- Este usuario de prueba es un fixture (no un usuario real de Supabase Auth,
-- sin fila en perfil; y el fixture de arriba ya usó el folio C1-000001 a
-- mano), así que aceptamos varios desenlaces como buenos: la venta se crea
-- completa, truena con foreign_key_violation al fijar cajero_id, o truena
-- con unique_violation porque el folio que computa el contador choca con el
-- que insertó el fixture — cualquiera de los tres prueba que la función SÍ
-- llegó a escribir en folio_contador/venta (privilegios no fueron el
-- problema). El único desenlace que reprueba la prueba es
-- insufficient_privilege: eso significaría que el candado quedó mal
-- (revocó de más, o la función perdió SECURITY DEFINER).
do $$
declare
  v_producto_id uuid;
  v_venta       public.venta;
begin
  select id into v_producto_id from public.producto
   where tenant_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa' and codigo_barras = '7501055300114';

  begin
    -- OJO: "select * from func() into var" (no "select func() into var") —
    -- con un target de tipo fila, la segunda forma intenta convertir la fila
    -- entera a texto y de ahí al tipo de su primer campo (uuid), tronando con
    -- "invalid input syntax for type uuid" pese a que la función sí regresó
    -- bien (hallado al escribir las pruebas de idempotencia de abajo).
    select * from public.crear_venta(
      null,
      jsonb_build_array(jsonb_build_object('producto_id', v_producto_id, 'cantidad', 1)),
      jsonb_build_array(jsonb_build_object('forma', 'efectivo', 'monto', 1800, 'recibido', 1800))
    ) into v_venta;
    -- éxito total también es una prueba válida de que el candado no rompió la función.
  exception
    when foreign_key_violation or unique_violation then null; -- esperado: crear_venta() sí escribió, solo chocó el fixture
    when insufficient_privilege then
      raise exception 'FUGA INVERSA: crear_venta() ya no puede escribir ni como SECURITY DEFINER — revisar 20260630000002_venta_solo_por_rpc.sql';
  end;
end $$;

-- ---- crear_venta() es idempotente: mismo _idempotencia = no duplicar -----
-- (Sprint 4 · E3, offline). El reintento de una venta ya confirmada debe
-- regresar la fila existente, sin insertar una segunda ni quemar un folio
-- extra. La venta cccc...1 ya trae idempotencia dddd...1 desde el fixture de
-- arriba, así que este camino nunca toca folio_contador ni el insert de
-- venta (el early-return ocurre antes de ambos) — no depende de auth.uid().
do $$
declare
  v_producto_id uuid;
  v_venta       public.venta;
  v_conteo      int;
begin
  select id into v_producto_id from public.producto
   where tenant_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa' and codigo_barras = '7501055300114';

  select * from public.crear_venta(
    null,
    jsonb_build_array(jsonb_build_object('producto_id', v_producto_id, 'cantidad', 1)),
    jsonb_build_array(jsonb_build_object('forma', 'efectivo', 'monto', 1800, 'recibido', 1800)),
    'dddddddd-dddd-dddd-dddd-ddddddddddd1'::uuid
  ) into v_venta;

  assert v_venta.id = 'cccccccc-cccc-cccc-cccc-ccccccccccc1',
    format('crear_venta() con _idempotencia ya existente debió regresar la venta cccc...1, regresó %s', v_venta.id);
  assert v_venta.folio = 'C1-000001',
    format('la venta regresada por reintento idempotente no debería cambiar de folio, folio=%s', v_venta.folio);

  select count(*) into v_conteo from public.venta
   where idempotencia = 'dddddddd-dddd-dddd-dddd-ddddddddddd1';
  assert v_conteo = 1,
    format('FUGA: debería existir exactamente 1 venta con esa idempotencia, hay %s (el reintento duplicó la venta)', v_conteo);
end $$;

-- ---- crear_venta() preserva la hora real del cobro (_creado_en) ----------
-- Sin esto, una venta offline "viajaría en el tiempo" a la hora en que el
-- navegador logró reconectar, no a la hora real en que el cajero cobró.
-- Se quita "sub" del JWT de prueba (cajero_id queda NULL, la columna lo
-- permite) para que este insert nuevo no dependa de un perfil real en
-- auth.users, que este fixture no tiene — current_tenant_id() no usa "sub",
-- así que el aislamiento por tenant sigue intacto.
select set_config(
  'request.jwt.claims',
  '{"role":"authenticated","app_metadata":{"tenant_id":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa"}}',
  true
);

do $$
declare
  v_producto_id uuid;
  v_venta       public.venta;
  v_creado_en   timestamptz := now() - interval '3 hours';
begin
  select id into v_producto_id from public.producto
   where tenant_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa' and codigo_barras = '7501031310051';

  select * from public.crear_venta(
    null,
    jsonb_build_array(jsonb_build_object('producto_id', v_producto_id, 'cantidad', 1)),
    jsonb_build_array(jsonb_build_object('forma', 'efectivo', 'monto', 1500, 'recibido', 1500)),
    'dddddddd-dddd-dddd-dddd-ddddddddddd3'::uuid,
    v_creado_en
  ) into v_venta;

  assert v_venta.created_at = v_creado_en,
    format('crear_venta() debió preservar _creado_en (%s), guardó %s', v_creado_en, v_venta.created_at);
end $$;

-- ---- Como usuario del TENANT B ---------------------------------------------
reset role;
select set_config(
  'request.jwt.claims',
  '{"role":"authenticated","sub":"00000000-0000-0000-0000-00000000000b","app_metadata":{"tenant_id":"bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb"}}',
  true
);
set local role authenticated;

do $$
declare
  v_propias int; v_de_a int; v_prods int; v_prods_a int;
  v_ventas int; v_ventas_a int; v_lineas int; v_lineas_a int; v_pagos int; v_pagos_a int;
begin
  select count(*) into v_propias from public.sucursal;
  assert v_propias = 1, format('Tenant B debería ver 1 sucursal propia, vio %s', v_propias);

  select count(*) into v_de_a from public.sucursal
   where tenant_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
  assert v_de_a = 0, format('FUGA: Tenant B vio %s sucursal(es) del Tenant A', v_de_a);

  -- producto: Tenant B ve 1 propio, cero del A.
  select count(*) into v_prods from public.producto;
  assert v_prods = 1, format('Tenant B debería ver 1 producto propio, vio %s', v_prods);

  select count(*) into v_prods_a from public.producto
   where tenant_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
  assert v_prods_a = 0, format('FUGA: Tenant B vio %s producto(s) del Tenant A', v_prods_a);

  -- venta / venta_linea / pago: Tenant B ve 1 propia, cero del A.
  select count(*) into v_ventas from public.venta;
  assert v_ventas = 1, format('Tenant B debería ver 1 venta propia, vio %s', v_ventas);
  select count(*) into v_ventas_a from public.venta where tenant_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
  assert v_ventas_a = 0, format('FUGA: Tenant B vio %s venta(s) del Tenant A', v_ventas_a);

  select count(*) into v_lineas from public.venta_linea;
  assert v_lineas = 1, format('Tenant B debería ver 1 línea de venta propia, vio %s', v_lineas);
  select count(*) into v_lineas_a from public.venta_linea where tenant_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
  assert v_lineas_a = 0, format('FUGA: Tenant B vio %s línea(s) de venta del Tenant A', v_lineas_a);

  select count(*) into v_pagos from public.pago;
  assert v_pagos = 1, format('Tenant B debería ver 1 pago propio, vio %s', v_pagos);
  select count(*) into v_pagos_a from public.pago where tenant_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
  assert v_pagos_a = 0, format('FUGA: Tenant B vio %s pago(s) del Tenant A', v_pagos_a);
end $$;

-- ---- Sin tenant (sesión sin claim): no debe ver nada -----------------------
reset role;
select set_config('request.jwt.claims', '{"role":"authenticated"}', true);
set local role authenticated;

do $$
declare v_n int;
begin
  select count(*) into v_n from public.sucursal;
  assert v_n = 0, format('Sin tenant no se debe ver ninguna sucursal, vio %s', v_n);
end $$;

reset role;
rollback;
-- Si llegó aquí sin EXCEPTION, el aislamiento RLS multi-tenant funciona.
