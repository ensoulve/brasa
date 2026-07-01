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
insert into public.venta (id, tenant_id, folio, subtotal, total) values
  ('cccccccc-cccc-cccc-cccc-ccccccccccc1', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'C1-000001', 1800, 1800),
  ('cccccccc-cccc-cccc-cccc-ccccccccccc2', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'C1-000001', 2000, 2000);

insert into public.venta_linea (venta_id, tenant_id, nombre, precio_unitario, cantidad, importe) values
  ('cccccccc-cccc-cccc-cccc-ccccccccccc1', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Coca-Cola 600 ml', 1800, 1, 1800),
  ('cccccccc-cccc-cccc-cccc-ccccccccccc2', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'Coca-Cola 600 ml', 2000, 1, 2000);

insert into public.pago (venta_id, tenant_id, forma, monto, recibido, cambio) values
  ('cccccccc-cccc-cccc-cccc-ccccccccccc1', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'efectivo', 1800, 2000, 200),
  ('cccccccc-cccc-cccc-cccc-ccccccccccc2', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'efectivo', 2000, 2000, 0);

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
