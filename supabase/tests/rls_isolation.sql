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

-- Producto dedicado a las pruebas de Sprint 5 (turnos/inventario), con
-- existencia inicial conocida — no lo toca ninguna prueba de sprints
-- anteriores, así las aserciones de "bajó exactamente N" son deterministas.
insert into public.producto (tenant_id, codigo_barras, nombre, precio, existencia) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '7500000000001', 'Frijol 1kg', 3000, 100);

insert into public.producto (tenant_id, codigo_barras, nombre, precio, existencia, vendido_por) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '7500000000002', 'Maíz a granel', 2500, 50, 'peso');

-- Producto dedicado a Reportes/ganancia honesta (Sprint 8): con costo definido
-- desde el alta, para probar que crear_venta() lo congela en
-- venta_linea.costo_unitario y que un cambio posterior de producto.costo NO
-- lo mueve retroactivamente.
insert into public.producto (tenant_id, codigo_barras, nombre, precio, costo, existencia) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '7500000000004', 'Arroz 1kg', 2500, 1500, 50);

-- Clientes de crédito (Sprint 7). Uno por concern para que los ledgers no se
-- pisen entre pruebas: Juan (básico + abono), Pedro (tope), Ana (corte + reverso
-- + liquidar), Rita (saldo a favor). Y uno del Tenant B para el aislamiento.
insert into public.cliente (id, tenant_id, nombre, telefono, limite_credito, activo) values
  ('ffffffff-ffff-ffff-ffff-fffffffffff1', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Juan Fiado',   '6690000001', 10000, true),
  ('ffffffff-ffff-ffff-ffff-fffffffffff3', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Pedro Limite', '6690000003', 5000,  true),
  ('ffffffff-ffff-ffff-ffff-fffffffffff4', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Ana Corte',    null,         null,  true),
  ('ffffffff-ffff-ffff-ffff-fffffffffff5', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Rita Favor',   null,         null,  true),
  ('ffffffff-ffff-ffff-ffff-fffffffffff6', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Nota Credito', null,         null,  true),
  ('ffffffff-ffff-ffff-ffff-fffffffffffb', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'Cliente B',    null,         null,  true);

-- Usuario DUEÑO-ADMIN de Tienda A (endurecimiento del review): fixture para
-- probar el gate de revertir_abono(). has_rol('dueno_admin') lee usuario_rol⋈rol
-- filtrando por auth.uid() (= el "sub" del JWT) y current_tenant_id(); hay que
-- armar la cadena auth.users -> perfil -> usuario_rol -> rol. auth.users solo
-- exige `id`. Se inserta como owner (antes del set role) y el rollback lo revierte.
insert into auth.users (id) values ('00000000-0000-0000-0000-0000000000da');
insert into public.perfil (id, tenant_id, nombre) values
  ('00000000-0000-0000-0000-0000000000da', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Dueño A');
insert into public.rol (tenant_id, clave, nombre) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'dueno_admin', 'Dueño / Admin');
insert into public.usuario_rol (tenant_id, perfil_id, rol_id)
  select 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '00000000-0000-0000-0000-0000000000da', id
    from public.rol
   where tenant_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa' and clave = 'dueno_admin';

-- Producto dedicado a las pruebas de Proveedores/Compras (Sprint 9), con
-- costo inicial conocido — no lo toca ninguna prueba de sprints anteriores.
insert into public.producto (tenant_id, codigo_barras, nombre, precio, costo, existencia) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '7500000000003', 'Aceite 1L', 4500, 2000, 10);

-- Producto dedicado a las pruebas de Devoluciones (Sprint 10A), existencia
-- inicial conocida (100) para asertar "sube/baja exactamente N". precio 10000
-- ($100) para que la aritmética del corte de §4 cuadre con la tabla del plan.
insert into public.producto (tenant_id, codigo_barras, nombre, precio, costo, existencia) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '7500000000006', 'Devolución test', 10000, 4000, 100);

-- Proveedores de prueba (Sprint 9), uno por tenant, para las pruebas de
-- aislamiento y de registrar_compra()/marcar_compra_pagada() de más abajo.
insert into public.proveedor (tenant_id, nombre, telefono) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Distribuidora A', '5550001111'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'Distribuidora B', '5550002222');

-- Niveles de precio (Sprint 9A). Producto A dedicado 'Refresco 2L' (id fijo,
-- precio normal 3000, costo 1200) con dos niveles: 'medio mayoreo' 2800 y
-- 'mayoreo' 2500. Un nivel de peso ('mayoreo granel' 2000/kg) sobre el Maíz
-- ya existente. Y un nivel del Tenant B sobre su Coca-Cola, SOLO para probar
-- aislamiento (no crea producto nuevo en B, no cambia su conteo). Total de
-- niveles visibles por A: 3.
insert into public.producto (id, tenant_id, codigo_barras, nombre, precio, costo, existencia) values
  ('a5000000-0000-0000-0000-000000000005', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '7500000000005', 'Refresco 2L', 3000, 1200, 200);

insert into public.precio_nivel (id, tenant_id, producto_id, nombre, precio, orden) values
  ('99990001-0000-0000-0000-000000000002', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'a5000000-0000-0000-0000-000000000005', 'medio mayoreo', 2800, 0),
  ('99990001-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'a5000000-0000-0000-0000-000000000005', 'mayoreo',       2500, 1);

insert into public.precio_nivel (id, tenant_id, producto_id, nombre, precio, orden)
  select '99990001-0000-0000-0000-000000000003', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', id, 'mayoreo granel', 2000, 0
    from public.producto
   where tenant_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa' and codigo_barras = '7500000000002';

insert into public.precio_nivel (id, tenant_id, producto_id, nombre, precio, orden)
  select '99990001-0000-0000-0000-00000000000b', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', id, 'mayoreo B', 1900, 0
    from public.producto
   where tenant_id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb' and codigo_barras = '7501055300114';

-- Vistas de AUDITOR solo para esta prueba (se van con el rollback). Desde
-- 20261209000004 (M1) `authenticated` ya no lee producto.costo ni
-- venta_linea.costo_unitario; las aserciones que verifican el costo congelado
-- leen por aquí (la vista corre con los privilegios de postgres). Que la
-- cajera NO los pueda leer directo se prueba aparte, al final.
create view public._t_venta_linea as select * from public.venta_linea;
create view public._t_producto as select * from public.producto;
grant select on public._t_venta_linea, public._t_producto to authenticated;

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

-- Setup de usuarios y roles para probar el acceso a RPCs (Sprint 7)
-- 000c = CAJERO B (Sprint 13): segundo cajero del MISMO tenant, con el mismo rol
-- que A. Existe para probar que el rol no basta — que un cajero no puede tocar
-- el turno de otro (§6.11). Sin este fixture, "cajero" y "dueño del turno" se
-- confunden porque solo había un cajero.
-- 00bb = usuario del TENANT B (auditoría 9-dic, M3): desde que el acceso exige
-- ser miembro ACTIVO de la tienda del JWT, las pruebas de aislamiento del lado
-- de B necesitan un perfil real en B.
insert into auth.users (id) values
  ('00000000-0000-0000-0000-00000000000a'),
  ('00000000-0000-0000-0000-00000000000b'),
  ('00000000-0000-0000-0000-00000000000c'),
  ('00000000-0000-0000-0000-0000000000bb')
on conflict do nothing;

insert into public.perfil (id, tenant_id, nombre) values
  ('00000000-0000-0000-0000-00000000000a', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Cajero A'),
  ('00000000-0000-0000-0000-00000000000b', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Sin Rol'),
  ('00000000-0000-0000-0000-00000000000c', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Cajero B'),
  ('00000000-0000-0000-0000-0000000000bb', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'Usuario B')
on conflict do nothing;

insert into public.rol (id, tenant_id, clave, nombre) values
  ('11111111-2222-3333-4444-555555555555', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'cajero', 'Cajero A')
on conflict do nothing;

insert into public.usuario_rol (tenant_id, perfil_id, rol_id) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '00000000-0000-0000-0000-00000000000a', '11111111-2222-3333-4444-555555555555'),
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '00000000-0000-0000-0000-00000000000c', '11111111-2222-3333-4444-555555555555')
on conflict do nothing;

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
  v_provs int; v_provs_b int;
begin
  select count(*) into v_propias from public.sucursal;
  assert v_propias = 2, format('Tenant A debería ver 2 sucursales propias, vio %s', v_propias);

  select count(*) into v_de_b from public.sucursal
   where tenant_id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';
  assert v_de_b = 0, format('FUGA: Tenant A vio %s sucursal(es) del Tenant B', v_de_b);

  select count(*) into v_tenants from public.tenant;
  assert v_tenants = 1, format('Tenant A debería ver solo su tenant, vio %s', v_tenants);

  -- producto: Tenant A ve 8 propios (Sprint 5 Frijol, peso Maíz, Sprint 8 Arroz
  -- de Reportes, Sprint 9 Aceite de Proveedores, Sprint 9A Refresco de niveles,
  -- Sprint 10A Devolución test, + 2 seed), cero del B.
  select count(*) into v_prods from public.producto;
  assert v_prods = 8, format('Tenant A debería ver 8 productos propios, vio %s', v_prods);

  select count(*) into v_prods_b from public.producto
   where tenant_id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';
  assert v_prods_b = 0, format('FUGA: Tenant A vio %s producto(s) del Tenant B', v_prods_b);

  -- proveedor (Sprint 9): Tenant A ve 1 propio, cero del B.
  select count(*) into v_provs from public.proveedor;
  assert v_provs = 1, format('Tenant A debería ver 1 proveedor propio, vio %s', v_provs);

  select count(*) into v_provs_b from public.proveedor
   where tenant_id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';
  assert v_provs_b = 0, format('FUGA: Tenant A vio %s proveedor(es) del Tenant B', v_provs_b);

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

-- ---- cliente: Tenant A ve sus 5 clientes, cero del B (Sprint 7 + 10B) --------
do $$
declare v_cli int; v_cli_b int;
begin
  select count(*) into v_cli from public.cliente;
  assert v_cli = 5, format('Tenant A debería ver 5 clientes propios, vio %s', v_cli);
  select count(*) into v_cli_b from public.cliente
   where tenant_id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';
  assert v_cli_b = 0, format('FUGA: Tenant A vio %s cliente(s) del Tenant B', v_cli_b);
end $$;

-- ---- (§5A·1) precio_nivel: Tenant A ve sus 3 niveles, cero del B; y NO puede
-- escribir un nivel de otro tenant (Sprint 9A) -------------------------------
do $$
declare v_niv int; v_niv_b int;
begin
  select count(*) into v_niv from public.precio_nivel;
  assert v_niv = 3, format('Tenant A debería ver 3 niveles propios, vio %s', v_niv);
  select count(*) into v_niv_b from public.precio_nivel
   where tenant_id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';
  assert v_niv_b = 0, format('FUGA: Tenant A vio %s nivel(es) de precio del Tenant B', v_niv_b);

  -- with check de la policy: A no puede crear un nivel a nombre del Tenant B.
  begin
    insert into public.precio_nivel (tenant_id, producto_id, nombre, precio)
    values ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'a5000000-0000-0000-0000-000000000005', 'pirata', 100);
    raise exception 'FUGA: Tenant A pudo insertar un nivel de precio para el Tenant B';
  exception
    when insufficient_privilege then null; -- esperado: RLS with check lo rechaza
  end;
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
-- Opera "Sin Rol" (000b, perfil real de A sin ningún rol): desde la auditoría
-- del 9-dic (M3) todo JWT de la app debe ser de un miembro activo de la
-- tienda — antes esta prueba quitaba "sub", cosa que un JWT real de Supabase
-- nunca hace. crear_venta no exige rol, así que la prueba no cambia.
select set_config(
  'request.jwt.claims',
  '{"role":"authenticated","sub":"00000000-0000-0000-0000-00000000000b","app_metadata":{"tenant_id":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa"}}',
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

-- ---- Sprint 5: turno/existencia/movimiento_inventario solo por RPC --------
-- Mismo candado que venta: escritura directa bloqueada, solo las funciones
-- SECURITY DEFINER pueden tocar estas tablas/columnas.
do $$
begin
  begin
    insert into public.turno (tenant_id, cajero_id, fondo_inicial)
    values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', null, 50000);
    raise exception 'FUGA: un usuario autenticado pudo insertar en turno directo (sin pasar por abrir_turno())';
  exception
    when insufficient_privilege then null; -- esperado
  end;

  begin
    update public.turno set estado = 'cerrado' where tenant_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
    raise exception 'FUGA: un usuario autenticado pudo actualizar turno directo (sin pasar por cerrar_turno())';
  exception
    when insufficient_privilege then null; -- esperado
  end;

  begin
    update public.producto set existencia = 999
     where tenant_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa' and codigo_barras = '7500000000001';
    raise exception 'FUGA: un usuario autenticado pudo actualizar producto.existencia directo';
  exception
    when insufficient_privilege then null; -- esperado
  end;

  begin
    insert into public.movimiento_inventario (tenant_id, producto_id, tipo, cantidad)
    values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', (select id from public.producto where codigo_barras = '7500000000001'), 'ajuste', 1);
    raise exception 'FUGA: un usuario autenticado pudo insertar en movimiento_inventario directo';
  exception
    when insufficient_privilege then null; -- esperado
  end;
end $$;

-- ---- Sprint 7: movimiento_cuenta (libro de crédito) solo por RPC -----------
-- Mismo candado que venta/movimiento_inventario: escritura directa bloqueada;
-- solo crear_venta()/registrar_abono() (SECURITY DEFINER) pueden escribir.
do $$
begin
  begin
    insert into public.movimiento_cuenta (tenant_id, cliente_id, tipo, monto)
    values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'ffffffff-ffff-ffff-ffff-fffffffffff1', 'cargo', 500);
    raise exception 'FUGA: un usuario autenticado pudo insertar en movimiento_cuenta directo (sin RPC)';
  exception
    when insufficient_privilege then null; -- esperado
  end;

  begin
    update public.movimiento_cuenta set monto = 1
     where tenant_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
    raise exception 'FUGA: un usuario autenticado pudo actualizar movimiento_cuenta directo';
  exception
    when insufficient_privilege then null; -- esperado
  end;

  begin
    delete from public.movimiento_cuenta
     where tenant_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
    raise exception 'FUGA: un usuario autenticado pudo borrar movimiento_cuenta directo';
  exception
    when insufficient_privilege then null; -- esperado
  end;
end $$;

-- ---- Sprint 5 (revisión): producto.existencia tampoco por INSERT directo ---
-- El candado de UPDATE por columna no basta si INSERT sigue abierto: sin el
-- refuerzo de 20260703000001_producto_insert_lock.sql, un autenticado podía
-- crear un producto con existencia arbitraria saltándose ajustar_inventario()/
-- crear_venta() y su bitácora. El INSERT que fija existencia debe fallar; el
-- alta normal (sin existencia, solo columnas permitidas) debe seguir
-- funcionando y nacer con existencia 0.
do $$
declare
  v_id uuid;
begin
  begin
    insert into public.producto (tenant_id, nombre, codigo_barras, existencia)
    values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Hack existencia', '7500000000998', 999999);
    raise exception 'FUGA: un usuario autenticado pudo fijar producto.existencia vía INSERT directo';
  exception
    when insufficient_privilege then null; -- esperado
  end;

  insert into public.producto (tenant_id, nombre, codigo_barras)
  values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Alta válida', '7500000000997')
  returning id into v_id;

  assert (select existencia from public.producto where id = v_id) = 0,
    'un producto recién creado por el alta debe nacer con existencia 0';
end $$;

-- ---- abrir_turno(): requiere rol cajero o dueno_admin ----------------------
do $$
begin
  -- Cambiamos a un usuario sin rol (usuario B)
  perform set_config('request.jwt.claims', '{"role":"authenticated","sub":"00000000-0000-0000-0000-00000000000b","app_metadata":{"tenant_id":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa"}}', true);
  
  begin
    perform public.abrir_turno(50000);
    raise exception 'FUGA: abrir_turno permitió abrir turno sin rol operativo';
  exception
    when insufficient_privilege then null; -- esperado
  end;

  -- Regresamos al usuario A (cajero)
  perform set_config('request.jwt.claims', '{"role":"authenticated","sub":"00000000-0000-0000-0000-00000000000a","app_metadata":{"tenant_id":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa"}}', true);
  
  assert public.has_rol('cajero') = true, 'FUGA: el setup del test falló y el usuario A no tiene el rol cajero';
end $$;

-- ---- abrir_turno(): funciona, y bloquea un segundo turno concurrente -------
-- (Sprint 5). Sigue en el contexto "sin sub" de la prueba de _creado_en de
-- arriba (auth.uid() null, current_tenant_id() no depende de "sub").
do $$
declare
  v_turno    public.turno;
  v_segundo  public.turno;
  v_fallo    boolean := false;
begin
  select * from public.abrir_turno(50000) into v_turno;
  assert v_turno.estado = 'abierto', format('abrir_turno() debió regresar estado abierto, regresó %s', v_turno.estado);
  assert v_turno.fondo_inicial = 50000, 'abrir_turno() no guardó el fondo_inicial correcto';

  begin
    select * from public.abrir_turno(10000) into v_segundo;
  exception
    when others then v_fallo := true;
  end;
  assert v_fallo, 'FUGA: se pudo abrir un segundo turno con uno ya abierto (candado de un-solo-turno roto)';
end $$;

-- ---- crear_venta() con turno abierto: resuelve turno_id y descuenta existencia
-- (Sprint 5). Usa el producto dedicado (existencia inicial 100).
do $$
declare
  v_turno_id    uuid;
  v_producto_id uuid;
  v_venta       public.venta;
  v_existencia  numeric;
  v_movs        int;
begin
  select id into v_turno_id from public.turno
   where tenant_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa' and estado = 'abierto';
  select id into v_producto_id from public.producto
   where tenant_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa' and codigo_barras = '7500000000001';

  select * from public.crear_venta(
    null,
    jsonb_build_array(jsonb_build_object('producto_id', v_producto_id, 'cantidad', 5)),
    jsonb_build_array(jsonb_build_object('forma', 'efectivo', 'monto', 15000, 'recibido', 15000)),
    'dddddddd-dddd-dddd-dddd-ddddddddddd4'::uuid
  ) into v_venta;

  assert v_venta.turno_id = v_turno_id,
    format('crear_venta() con turno abierto debió resolver turno_id=%s, resolvió %s', v_turno_id, v_venta.turno_id);

  select existencia into v_existencia from public.producto where id = v_producto_id;
  assert v_existencia = 95, format('existencia debió quedar en 95 (100 - 5), quedó en %s', v_existencia);

  select count(*) into v_movs from public.movimiento_inventario
   where producto_id = v_producto_id and tipo = 'venta' and venta_id = v_venta.id and cantidad = -5;
  assert v_movs = 1, format('debió quedar 1 movimiento_inventario tipo=venta cantidad=-5, hay %s', v_movs);
end $$;

-- ---- crear_venta() SIN turno que cubra la hora de la venta: no debe tronar
-- (Sprint 5 — la prueba que habría atrapado un diseño donde crear_venta()
-- bloquea la venta por falta de turno; ver nota de cabecera de la migración
-- 20260702000001_turnos_inventario.sql sobre por qué eso rompería la cola
-- offline).
do $$
declare
  v_producto_id uuid;
  v_venta       public.venta;
  v_creado_en   timestamptz := now() - interval '10 days';
begin
  select id into v_producto_id from public.producto
   where tenant_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa' and codigo_barras = '7500000000001';

  select * from public.crear_venta(
    null,
    jsonb_build_array(jsonb_build_object('producto_id', v_producto_id, 'cantidad', 1)),
    jsonb_build_array(jsonb_build_object('forma', 'efectivo', 'monto', 3000, 'recibido', 3000)),
    'dddddddd-dddd-dddd-dddd-ddddddddddd5'::uuid,
    v_creado_en
  ) into v_venta;

  assert v_venta.turno_id is null,
    format('una venta sin turno que la cubra debió quedar con turno_id null, quedó %s', v_venta.turno_id);
end $$;

-- ---- Sprint 6: crear_venta() valida cantidades según vendido_por -----------
do $$
declare
  v_prod_unidad uuid;
  v_prod_peso   uuid;
  v_venta       public.venta;
begin
  select id into v_prod_unidad from public.producto
   where tenant_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa' and codigo_barras = '7500000000001';
  
  select id into v_prod_peso from public.producto
   where tenant_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa' and codigo_barras = '7500000000002';

  -- 1. Positiva: crear_venta permite cantidad decimal para producto por peso
  select * from public.crear_venta(
    null,
    jsonb_build_array(jsonb_build_object('producto_id', v_prod_peso, 'cantidad', 1.25)),
    jsonb_build_array(jsonb_build_object('forma', 'efectivo', 'monto', 3125, 'recibido', 3125)),
    'dddddddd-dddd-dddd-dddd-ddddddddddd6'::uuid
  ) into v_venta;
  assert v_venta.total = 3125, 'la venta de maíz debió cobrar 3125 (2500 * 1.25)';

  -- 2. Negativa: crear_venta rechaza cantidad decimal para producto por unidad
  begin
    select * from public.crear_venta(
      null,
      jsonb_build_array(jsonb_build_object('producto_id', v_prod_unidad, 'cantidad', 1.5)),
      jsonb_build_array(jsonb_build_object('forma', 'efectivo', 'monto', 4500, 'recibido', 4500)),
      'dddddddd-dddd-dddd-dddd-ddddddddddd7'::uuid
    ) into v_venta;
    raise exception 'FUGA: crear_venta permitió decimales para un producto vendido por unidad';
  exception
    when raise_exception then null; -- esperado
  end;

  -- 3. Negativa: crear_venta rechaza peso excesivo
  begin
    select * from public.crear_venta(
      null,
      jsonb_build_array(jsonb_build_object('producto_id', v_prod_peso, 'cantidad', 1500)),
      jsonb_build_array(jsonb_build_object('forma', 'efectivo', 'monto', 3750000, 'recibido', 3750000)),
      'dddddddd-dddd-dddd-dddd-ddddddddddd8'::uuid
    ) into v_venta;
    raise exception 'FUGA: crear_venta permitió un peso mayor a 999.999 kg';
  exception
    when raise_exception then null; -- esperado
  end;
end $$;

-- ---- cerrar_turno(): el corte cuadra con lo cobrado ------------------------
-- (Sprint 5, criterio de aceptación del backlog). fondo_inicial=50000 +
-- efectivo cobrado dentro del turno (15000, la venta de 5 unidades de arriba
-- + 3125 de la venta por peso = 18125 cobrado) = 68125 esperado.
do $$
declare
  v_turno_id uuid;
  v_cerrado  public.turno;
begin
  select id into v_turno_id from public.turno
   where tenant_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa' and estado = 'abierto';

  select * from public.cerrar_turno(v_turno_id, 68125) into v_cerrado;

  assert v_cerrado.estado = 'cerrado', 'cerrar_turno() debió dejar el turno en estado cerrado';
  assert v_cerrado.efectivo_esperado = 68125,
    format('efectivo_esperado debió ser 68125 (fondo 50000 + 18125 cobrado), fue %s', v_cerrado.efectivo_esperado);
  assert v_cerrado.diferencia = 0,
    format('diferencia debió ser 0 (conteo=esperado), fue %s', v_cerrado.diferencia);
  assert (v_cerrado.totales_forma_pago ->> 'efectivo')::integer = 18125,
    format('totales_forma_pago.efectivo debió ser 18125, fue %s', v_cerrado.totales_forma_pago ->> 'efectivo');
end $$;

-- ============================================================================
-- Sprint 7 — CRÉDITO. Estos bloques corren DESPUÉS del corte de arriba (el
-- turno de Sprint 5 ya cerró), así que sus ventas/abonos quedan fuera de ese
-- corte y no perturban el 68125/18125. Cada cliente tiene su propio ledger.
-- ============================================================================

-- ---- 1. Venta a crédito: arma un cargo, cuadra, y NO genera fila en pago ----
do $$
declare
  v_prod   uuid;
  v_venta  public.venta;
  v_cargos int;
  v_pagos  int;
  v_saldo  int;
begin
  select id into v_prod from public.producto
   where tenant_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa' and codigo_barras = '7500000000001'; -- Frijol $30

  select * from public.crear_venta(
    null,
    jsonb_build_array(jsonb_build_object('producto_id', v_prod, 'cantidad', 1)),
    jsonb_build_array(jsonb_build_object('forma', 'credito', 'monto', 3000)),
    'eeeeeeee-eeee-eeee-eeee-eeeeeeeeee01'::uuid, null,
    'ffffffff-ffff-ffff-ffff-fffffffffff1'::uuid, false
  ) into v_venta;

  assert v_venta.cliente_id = 'ffffffff-ffff-ffff-ffff-fffffffffff1',
    format('la venta a crédito debió fijar cliente_id, fue %s', v_venta.cliente_id);
  assert v_venta.total = 3000, format('la venta a crédito debió cobrar 3000, cobró %s', v_venta.total);

  select count(*) into v_cargos from public.movimiento_cuenta
   where venta_id = v_venta.id and tipo = 'cargo' and monto = 3000;
  assert v_cargos = 1, format('debió quedar 1 cargo de 3000 ligado a la venta, hay %s', v_cargos);

  select count(*) into v_pagos from public.pago where venta_id = v_venta.id;
  assert v_pagos = 0, format('una venta 100%% crédito no debe generar filas en pago, hay %s', v_pagos);

  select coalesce(sum(case when tipo = 'cargo' then monto else -monto end), 0) into v_saldo
    from public.movimiento_cuenta where cliente_id = 'ffffffff-ffff-ffff-ffff-fffffffffff1';
  assert v_saldo = 3000, format('el saldo de Juan debió ser 3000, fue %s', v_saldo);

  -- Negativa: crédito sin cliente.
  begin
    select * from public.crear_venta(
      null,
      jsonb_build_array(jsonb_build_object('producto_id', v_prod, 'cantidad', 1)),
      jsonb_build_array(jsonb_build_object('forma', 'credito', 'monto', 3000)),
      'eeeeeeee-eeee-eeee-eeee-eeeeeeeeee02'::uuid
    ) into v_venta;
    raise exception 'FUGA: crear_venta permitió una venta a crédito sin cliente';
  exception
    when raise_exception then null; -- esperado
  end;

  -- Negativa: el pago (crédito) no cuadra con el subtotal.
  begin
    select * from public.crear_venta(
      null,
      jsonb_build_array(jsonb_build_object('producto_id', v_prod, 'cantidad', 1)),   -- subtotal 3000
      jsonb_build_array(jsonb_build_object('forma', 'credito', 'monto', 2000)),      -- crédito 2000
      'eeeeeeee-eeee-eeee-eeee-eeeeeeeeee03'::uuid, null,
      'ffffffff-ffff-ffff-ffff-fffffffffff1'::uuid, false
    ) into v_venta;
    raise exception 'FUGA: crear_venta aceptó una venta a crédito que no cuadra con el subtotal';
  exception
    when raise_exception then null; -- esperado
  end;
end $$;

-- ---- 1b. Límite de crédito: rechaza sobregiro salvo confirmación -----------
do $$
declare
  v_prod  uuid;
  v_venta public.venta;
  v_saldo int;
begin
  select id into v_prod from public.producto
   where tenant_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa' and codigo_barras = '7500000000001';

  -- Pedro tiene límite 5000; 2 Frijol = 6000 > 5000. Sin flag: rechaza.
  begin
    select * from public.crear_venta(
      null,
      jsonb_build_array(jsonb_build_object('producto_id', v_prod, 'cantidad', 2)),
      jsonb_build_array(jsonb_build_object('forma', 'credito', 'monto', 6000)),
      'eeeeeeee-eeee-eeee-eeee-eeeeeeeeee04'::uuid, null,
      'ffffffff-ffff-ffff-ffff-fffffffffff3'::uuid, false
    ) into v_venta;
    raise exception 'FUGA: crear_venta permitió exceder el límite de crédito sin confirmación';
  exception
    when raise_exception then null; -- esperado
  end;

  select coalesce(sum(case when tipo = 'cargo' then monto else -monto end), 0) into v_saldo
    from public.movimiento_cuenta where cliente_id = 'ffffffff-ffff-ffff-ffff-fffffffffff3';
  assert v_saldo = 0, format('un sobregiro rechazado no debió tocar el saldo de Pedro, quedó %s', v_saldo);

  -- Con flag de sobregiro: sí procede.
  select * from public.crear_venta(
    null,
    jsonb_build_array(jsonb_build_object('producto_id', v_prod, 'cantidad', 2)),
    jsonb_build_array(jsonb_build_object('forma', 'credito', 'monto', 6000)),
    'eeeeeeee-eeee-eeee-eeee-eeeeeeeeee05'::uuid, null,
    'ffffffff-ffff-ffff-ffff-fffffffffff3'::uuid, true
  ) into v_venta;

  select coalesce(sum(case when tipo = 'cargo' then monto else -monto end), 0) into v_saldo
    from public.movimiento_cuenta where cliente_id = 'ffffffff-ffff-ffff-ffff-fffffffffff3';
  assert v_saldo = 6000, format('con sobregiro confirmado el saldo de Pedro debió ser 6000, fue %s', v_saldo);
end $$;

-- ---- 2. Abono: baja el saldo, y es idempotente -----------------------------
do $$
declare v_saldo int; v_veces int;
begin
  -- Juan quedó en 3000. Un abono de 1000 lo baja a 2000.
  perform public.registrar_abono(
    'ffffffff-ffff-ffff-ffff-fffffffffff1', 1000, 'efectivo', null,
    'eeeeeeee-eeee-eeee-eeee-eeeeeeeeeea1'::uuid);

  select coalesce(sum(case when tipo = 'cargo' then monto else -monto end), 0) into v_saldo
    from public.movimiento_cuenta where cliente_id = 'ffffffff-ffff-ffff-ffff-fffffffffff1';
  assert v_saldo = 2000, format('tras un abono de 1000 el saldo de Juan debió ser 2000, fue %s', v_saldo);

  -- Reintento con la misma idempotencia: no duplica.
  perform public.registrar_abono(
    'ffffffff-ffff-ffff-ffff-fffffffffff1', 1000, 'efectivo', null,
    'eeeeeeee-eeee-eeee-eeee-eeeeeeeeeea1'::uuid);
  select count(*) into v_veces from public.movimiento_cuenta
   where idempotencia = 'eeeeeeee-eeee-eeee-eeee-eeeeeeeeeea1';
  assert v_veces = 1, format('un abono reintentado con la misma idempotencia no debe duplicarse, hay %s', v_veces);

  -- La vista saldo_cliente refleja el mismo saldo (2000) bajo RLS.
  select saldo into v_saldo from public.saldo_cliente
   where cliente_id = 'ffffffff-ffff-ffff-ffff-fffffffffff1';
  assert v_saldo = 2000, format('saldo_cliente debió reportar 2000 para Juan, reportó %s', v_saldo);
end $$;

-- ---- 3. Corte: suma abonos en efectivo, NO la parte a crédito --------------
-- Turno nuevo (el de Sprint 5 ya cerró). Dentro: una venta en efectivo (suma),
-- una venta a crédito (NO suma efectivo) y un abono en efectivo (suma).
do $$
declare
  v_turno   public.turno;
  v_prod    uuid;
  v_cerrado public.turno;
begin
  select * from public.abrir_turno(50000) into v_turno;
  select id into v_prod from public.producto
   where tenant_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa' and codigo_barras = '7500000000001';

  -- Venta EN EFECTIVO (3000) — suma al esperado.
  perform public.crear_venta(
    null,
    jsonb_build_array(jsonb_build_object('producto_id', v_prod, 'cantidad', 1)),
    jsonb_build_array(jsonb_build_object('forma', 'efectivo', 'monto', 3000, 'recibido', 3000)),
    'eeeeeeee-eeee-eeee-eeee-eeeeeeeeee06'::uuid);

  -- Venta A CRÉDITO (3000) para Ana (sin límite) — NO suma efectivo.
  perform public.crear_venta(
    null,
    jsonb_build_array(jsonb_build_object('producto_id', v_prod, 'cantidad', 1)),
    jsonb_build_array(jsonb_build_object('forma', 'credito', 'monto', 3000)),
    'eeeeeeee-eeee-eeee-eeee-eeeeeeeeee07'::uuid, null,
    'ffffffff-ffff-ffff-ffff-fffffffffff4'::uuid, false);

  -- ABONO EN EFECTIVO (2000) de Ana — suma al esperado.
  perform public.registrar_abono(
    'ffffffff-ffff-ffff-ffff-fffffffffff4', 2000, 'efectivo', null,
    'eeeeeeee-eeee-eeee-eeee-eeeeeeeeeea2'::uuid);

  -- Esperado = fondo 50000 + venta efectivo 3000 + abono efectivo 2000 = 55000.
  -- La venta a crédito (3000) NO entra.
  select * from public.cerrar_turno(v_turno.id, 55000) into v_cerrado;

  assert v_cerrado.efectivo_esperado = 55000,
    format('esperado = 50000 + 3000 (venta efectivo) + 2000 (abono efectivo) = 55000; la venta a crédito NO suma. Fue %s', v_cerrado.efectivo_esperado);
  assert v_cerrado.diferencia = 0, format('diferencia debió ser 0, fue %s', v_cerrado.diferencia);
  assert (v_cerrado.totales_forma_pago ->> 'efectivo')::integer = 3000,
    format('ventas en efectivo del turno debió ser 3000 (la venta a crédito no es un pago), fue %s', v_cerrado.totales_forma_pago ->> 'efectivo');
  assert (v_cerrado.total_abonos ->> 'efectivo')::integer = 2000,
    format('abonos en efectivo del turno debió ser 2000, fue %s', v_cerrado.total_abonos ->> 'efectivo');
end $$;

-- ============================================================================
-- Sprint 7 (endurecimiento del review) — SALDO A FAVOR · REVERSO · LIQUIDAR.
-- Corren después del corte de arriba (el turno de test 3 ya cerró). Marcar el
-- estado del dinero de un cliente es corrección financiera: revertir_abono se
-- gatea a dueño-admin y es reversible SIN reescribir un corte congelado.
-- ============================================================================

-- ---- (d−) Un CAJERO (sin rol dueño-admin) NO puede revertir un abono --------
-- Seguimos en el contexto sin "sub" de arriba: auth.uid() es null, así que
-- has_rol('dueno_admin') es false — representa al cajero.
do $$
declare
  v_ana_abono uuid;
  v_reversos  int;
  v_fallo     boolean := false;
begin
  select id into v_ana_abono from public.movimiento_cuenta
   where idempotencia = 'eeeeeeee-eeee-eeee-eeee-eeeeeeeeeea2';  -- abono efectivo 2000 de Ana (test 3)

  begin
    perform public.revertir_abono(v_ana_abono);
  exception
    when others then v_fallo := true; -- esperado: gate de rol
  end;
  assert v_fallo, 'FUGA: un cajero (sin rol dueño-admin) pudo revertir un abono';

  select count(*) into v_reversos from public.movimiento_cuenta
   where tipo = 'reverso_abono' and revierte_a = v_ana_abono;
  assert v_reversos = 0, format('un intento rechazado no debió crear un reverso, hay %s', v_reversos);
end $$;

-- ---- Cambio al usuario DUEÑO-ADMIN de Tienda A (mismo tenant) ---------------
reset role;
select set_config(
  'request.jwt.claims',
  '{"role":"authenticated","sub":"00000000-0000-0000-0000-0000000000da","app_metadata":{"tenant_id":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa"}}',
  true
);
set local role authenticated;

-- ---- (a) Saldo a favor: abono > deuda se rechaza salvo confirmación --------
do $$
declare
  v_prod  uuid;
  v_saldo int;
  v_fallo boolean := false;
begin
  select id into v_prod from public.producto
   where tenant_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa' and codigo_barras = '7500000000001';

  -- Rita arranca en 0; una venta a crédito de 3000 le pone deuda.
  perform public.crear_venta(
    null,
    jsonb_build_array(jsonb_build_object('producto_id', v_prod, 'cantidad', 1)),
    jsonb_build_array(jsonb_build_object('forma', 'credito', 'monto', 3000)),
    'eeeeeeee-eeee-eeee-eeee-eeeeeeeeee08'::uuid, null,
    'ffffffff-ffff-ffff-ffff-fffffffffff5'::uuid, false);

  -- Abono de 5000 (2000 más que la deuda) SIN flag: rechaza.
  begin
    perform public.registrar_abono(
      'ffffffff-ffff-ffff-ffff-fffffffffff5', 5000, 'efectivo', null,
      'eeeeeeee-eeee-eeee-eeee-eeeeeeeeeaf1'::uuid, false);
  exception
    when others then v_fallo := true; -- esperado: excepción de saldo a favor
  end;
  assert v_fallo, 'FUGA: registrar_abono dejó saldo a favor sin confirmación';

  select saldo into v_saldo from public.saldo_cliente
   where cliente_id = 'ffffffff-ffff-ffff-ffff-fffffffffff5';
  assert v_saldo = 3000, format('un abono a favor rechazado no debió tocar el saldo de Rita, quedó %s', v_saldo);

  -- Mismo abono CON confirmación: procede y deja saldo negativo (a favor).
  perform public.registrar_abono(
    'ffffffff-ffff-ffff-ffff-fffffffffff5', 5000, 'efectivo', null,
    'eeeeeeee-eeee-eeee-eeee-eeeeeeeeeaf2'::uuid, true);

  select saldo into v_saldo from public.saldo_cliente
   where cliente_id = 'ffffffff-ffff-ffff-ffff-fffffffffff5';
  assert v_saldo = -2000, format('con confirmación el saldo de Rita debió quedar -2000 (2000 a favor), fue %s', v_saldo);
end $$;

-- ---- (b) Revertir un abono: compensatorio, saldo vuelve, corte INTACTO -----
-- (c) va incluido: no se puede revertir dos veces el mismo abono.
do $$
declare
  v_ana_abono   uuid;
  v_t3          uuid;   -- turno (cerrado) del abono original
  v_t3_abonos   integer;
  v_t3_esperado integer;
  v_t4          public.turno;
  v_rev         public.movimiento_cuenta;
  v_saldo       integer;
  v_conteo      integer;
  v_fallo       boolean := false;
begin
  select id, turno_id into v_ana_abono, v_t3 from public.movimiento_cuenta
   where idempotencia = 'eeeeeeee-eeee-eeee-eeee-eeeeeeeeeea2';

  -- Snapshot congelado del corte del abono original (test 3): efectivo 2000, esperado 55000.
  select (total_abonos ->> 'efectivo')::integer, efectivo_esperado
    into v_t3_abonos, v_t3_esperado
    from public.turno where id = v_t3;
  assert v_t3_abonos = 2000, format('precondición: el corte del abono debía tener efectivo 2000, tenía %s', v_t3_abonos);

  -- Ana antes de revertir: cargo 3000 − abono 2000 = 1000.
  select saldo into v_saldo from public.saldo_cliente where cliente_id = 'ffffffff-ffff-ffff-ffff-fffffffffff4';
  assert v_saldo = 1000, format('precondición: saldo de Ana debía ser 1000, fue %s', v_saldo);

  -- Turno NUEVO abierto al momento de revertir (el del abono ya cerró).
  select * from public.abrir_turno(50000) into v_t4;

  select * from public.revertir_abono(v_ana_abono) into v_rev;

  -- El reverso es un compensatorio: mismo monto y forma, ligado al abono.
  assert v_rev.tipo = 'reverso_abono', format('debió crear un reverso_abono, creó %s', v_rev.tipo);
  assert v_rev.monto = 2000 and v_rev.forma = 'efectivo', 'el reverso debió copiar monto (2000) y forma (efectivo) del abono';
  assert v_rev.revierte_a = v_ana_abono, 'el reverso debió apuntar (revierte_a) al abono original';

  -- CLAVE: el reverso se atribuye al turno ABIERTO ahora (T4), NO al corte cerrado (T3).
  assert v_rev.turno_id = v_t4.id,
    format('el reverso debió atribuirse al turno abierto %s, se atribuyó a %s', v_t4.id, v_rev.turno_id);
  assert v_rev.turno_id <> v_t3, 'el reverso jamás debe atribuirse al turno ya cerrado del abono';

  -- El corte cerrado quedó CONGELADO (su snapshot no cambió).
  select (total_abonos ->> 'efectivo')::integer, efectivo_esperado
    into v_t3_abonos, v_t3_esperado
    from public.turno where id = v_t3;
  assert v_t3_abonos = 2000 and v_t3_esperado = 55000,
    format('un corte cerrado no se reescribe: efectivo/esperado debían seguir 2000/55000, fueron %s/%s', v_t3_abonos, v_t3_esperado);

  -- El saldo de Ana volvió al valor de ANTES del abono (3000).
  select saldo into v_saldo from public.saldo_cliente where cliente_id = 'ffffffff-ffff-ffff-ffff-fffffffffff4';
  assert v_saldo = 3000, format('tras revertir el abono de 2000, el saldo de Ana debió volver a 3000, fue %s', v_saldo);

  -- (c) No se puede revertir dos veces el mismo abono.
  begin
    perform public.revertir_abono(v_ana_abono);
  exception
    when others then v_fallo := true; -- esperado (ya revertido / índice único)
  end;
  assert v_fallo, 'FUGA: se pudo revertir dos veces el mismo abono';

  select count(*) into v_conteo from public.movimiento_cuenta
   where tipo = 'reverso_abono' and revierte_a = v_ana_abono;
  assert v_conteo = 1, format('debe existir exactamente 1 reverso del abono, hay %s', v_conteo);
end $$;

-- ---- (b-corte) El corte del turno actual NETEA el reverso (abono − reverso) -
do $$
declare
  v_t4      uuid;
  v_cerrado public.turno;
begin
  select id into v_t4 from public.turno
   where tenant_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa' and estado = 'abierto';

  -- T4 solo tiene el reverso de 2000 en efectivo (salió del cajón para
  -- devolvérselo al cliente). Esperado = fondo 50000 − 2000 = 48000.
  select * from public.cerrar_turno(v_t4, 48000) into v_cerrado;

  assert v_cerrado.efectivo_esperado = 48000,
    format('el reverso de 2000 debió BAJAR el efectivo esperado a 48000 (50000 − 2000), fue %s', v_cerrado.efectivo_esperado);
  assert v_cerrado.diferencia = 0, format('diferencia debió ser 0, fue %s', v_cerrado.diferencia);
  assert (v_cerrado.total_abonos ->> 'efectivo')::integer = -2000,
    format('total_abonos efectivo del turno debió ser -2000 (0 abonos − 2000 reverso), fue %s', v_cerrado.total_abonos ->> 'efectivo');
end $$;

-- ---- (e) Liquidar: abona el saldo EXACTO (servidor) y deja el saldo en 0 ---
do $$
declare v_saldo integer;
begin
  -- Como el server action liquidarCuenta: lee el saldo pendiente y abona ESE
  -- monto exacto reusando registrar_abono (sin flag; igualar la deuda no deja
  -- saldo a favor).
  select saldo into v_saldo from public.saldo_cliente where cliente_id = 'ffffffff-ffff-ffff-ffff-fffffffffff4';
  assert v_saldo = 3000, format('precondición: saldo de Ana debía ser 3000 antes de liquidar, fue %s', v_saldo);

  perform public.registrar_abono(
    'ffffffff-ffff-ffff-ffff-fffffffffff4', v_saldo, 'efectivo', null,
    'eeeeeeee-eeee-eeee-eeee-eeeeeeeeeac1'::uuid, false);

  select saldo into v_saldo from public.saldo_cliente where cliente_id = 'ffffffff-ffff-ffff-ffff-fffffffffff4';
  assert v_saldo = 0, format('tras liquidar, el saldo de Ana debió quedar en 0, fue %s', v_saldo);
end $$;

-- ---- crear_venta() redondea el peso a 3 decimales ANTES de cobrar ----------
-- (turno ya cerrado arriba, así que estas ventas quedan con turno_id null y
-- no alteran el corte ya verificado).
do $$
declare
  v_prod_peso uuid;
  v_venta     public.venta;
  v_cantidad  numeric;
begin
  select id into v_prod_peso from public.producto
   where tenant_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa' and codigo_barras = '7500000000002';

  -- 1. Positiva: 1.2344 kg debe redondear a 1.234 ANTES de calcular el importe
  --    (2500 * 1.234 = 3085), no cobrar sobre el valor sin redondear
  --    (2500 * 1.2344 = 3086) para luego guardar 1.234 desalineado.
  select * from public.crear_venta(
    null,
    jsonb_build_array(jsonb_build_object('producto_id', v_prod_peso, 'cantidad', 1.2344)),
    jsonb_build_array(jsonb_build_object('forma', 'efectivo', 'monto', 3085, 'recibido', 3085)),
    'dddddddd-dddd-dddd-dddd-ddddddddddd9'::uuid
  ) into v_venta;
  assert v_venta.total = 3085,
    format('1.2344 kg a $25/kg debió redondear a 1.234 kg y cobrar 3085, cobró %s', v_venta.total);

  select vl.cantidad into v_cantidad from public.venta_linea vl
   where vl.venta_id = v_venta.id;
  assert v_cantidad = 1.234,
    format('venta_linea.cantidad debió quedar en 1.234 (redondeado), quedó %s', v_cantidad);

  -- 2. Negativa: un peso que redondea a 0 kg (0.0004 kg) se rechaza
  begin
    select * from public.crear_venta(
      null,
      jsonb_build_array(jsonb_build_object('producto_id', v_prod_peso, 'cantidad', 0.0004)),
      jsonb_build_array(jsonb_build_object('forma', 'efectivo', 'monto', 1, 'recibido', 1)),
      'eeeeeeee-eeee-eeee-eeee-eeeeeeeeeee0'::uuid
    ) into v_venta;
    raise exception 'FUGA: crear_venta permitió un peso que redondea a 0 kg';
  exception
    when raise_exception then null; -- esperado
  end;
end $$;

-- ---- Sprint 9A: niveles de precio (mayoreo multi-nivel) --------------------
-- Producto 'Refresco 2L' (id a5000000…5, precio normal 3000, costo 1200) con
-- nivel 'mayoreo' 2500 (id …0001) y 'medio mayoreo' 2800 (id …0002). El nivel
-- 'mayoreo B' (id …000b) es del Tenant B — se usa para probar que un nivel
-- ajeno TRUENA. (turno ya cerrado arriba → estas ventas quedan con turno_id
-- null y no alteran el corte ya verificado.)
do $$
declare
  v_prod      uuid := 'a5000000-0000-0000-0000-000000000005';
  v_nivel_may uuid := '99990001-0000-0000-0000-000000000001'; -- mayoreo, 2500
  v_venta     public.venta;
  v_l         public.venta_linea%rowtype;
  v_normal    public.venta_linea%rowtype;
  v_niv       public.venta_linea%rowtype;
begin
  -- (§5A·2) Nivel forzado cobra SU precio (recalculado del catálogo): 3 pzas
  --   al nivel mayoreo (2500) = 7500; precio_unitario=2500, importe=7500,
  --   nivel_precio='mayoreo', total cuadra.
  select * from public.crear_venta(
    null,
    jsonb_build_array(jsonb_build_object('producto_id', v_prod, 'cantidad', 3, 'nivel_id', v_nivel_may)),
    jsonb_build_array(jsonb_build_object('forma', 'efectivo', 'monto', 7500, 'recibido', 7500)),
    'dddddddd-dddd-dddd-dddd-ddddddddaa01'::uuid
  ) into v_venta;
  assert v_venta.total = 7500, format('nivel mayoreo: 3 x 2500 debió cobrar 7500, cobró %s', v_venta.total);
  select * into v_l from public._t_venta_linea where venta_id = v_venta.id;
  assert v_l.precio_unitario = 2500, format('precio_unitario debió ser 2500 (nivel), fue %s', v_l.precio_unitario);
  assert v_l.importe = 7500, format('importe debió ser round(2500 x 3)=7500, fue %s', v_l.importe);
  assert v_l.nivel_precio = 'mayoreo', format('nivel_precio debió ser "mayoreo", fue "%s"', v_l.nivel_precio);
  -- (§5A·8) Ganancia honesta: costo_unitario se congela igual CON nivel.
  assert v_l.costo_unitario = 1200, format('costo_unitario debió congelar 1200 aun con nivel, fue %s', v_l.costo_unitario);

  -- (§5A·3) Sin nivel_id → Normal: precio_unitario=producto.precio (3000),
  --   nivel_precio='normal'; y (§5A·8) costo también 1200 sin nivel.
  select * from public.crear_venta(
    null,
    jsonb_build_array(jsonb_build_object('producto_id', v_prod, 'cantidad', 1)),
    jsonb_build_array(jsonb_build_object('forma', 'efectivo', 'monto', 3000, 'recibido', 3000)),
    'dddddddd-dddd-dddd-dddd-ddddddddaa02'::uuid
  ) into v_venta;
  select * into v_l from public._t_venta_linea where venta_id = v_venta.id;
  assert v_l.precio_unitario = 3000, format('sin nivel: precio_unitario debió ser 3000 (normal), fue %s', v_l.precio_unitario);
  assert v_l.nivel_precio = 'normal', format('sin nivel: nivel_precio debió ser "normal", fue "%s"', v_l.nivel_precio);
  assert v_l.costo_unitario = 1200, format('sin nivel: costo_unitario debió ser 1200, fue %s', v_l.costo_unitario);

  -- (§5A·4) nivel_id ajeno/inexistente TRUENA (no cae al normal). Se usa el
  --   nivel del Tenant B sobre el producto de A: no existe para (A, producto).
  begin
    select * from public.crear_venta(
      null,
      jsonb_build_array(jsonb_build_object('producto_id', v_prod, 'cantidad', 1, 'nivel_id', '99990001-0000-0000-0000-00000000000b')),
      jsonb_build_array(jsonb_build_object('forma', 'efectivo', 'monto', 3000, 'recibido', 3000)),
      'dddddddd-dddd-dddd-dddd-ddddddddaa03'::uuid
    ) into v_venta;
    raise exception 'FUGA: crear_venta aceptó un nivel_id ajeno/inexistente (debió tronar, no caer al normal)';
  exception
    when raise_exception then null; -- esperado: 'Nivel de precio inválido…'
  end;

  -- (§5A·5) El cliente NO impone precio: aunque mande un monto falso, el
  --   servidor cobra el precio del nivel — un pago que no cuadra se rechaza
  --   (2 x 2500 = 5000, no los 100 que "manda" el cliente).
  begin
    select * from public.crear_venta(
      null,
      jsonb_build_array(jsonb_build_object('producto_id', v_prod, 'cantidad', 2, 'nivel_id', v_nivel_may)),
      jsonb_build_array(jsonb_build_object('forma', 'efectivo', 'monto', 100, 'recibido', 100)),
      'dddddddd-dddd-dddd-dddd-ddddddddaa04'::uuid
    ) into v_venta;
    raise exception 'FUGA: crear_venta cobró un monto falso (100) en vez del precio real del nivel (5000)';
  exception
    when raise_exception then null; -- esperado: el pago no cuadra con el subtotal
  end;

  -- (§5A·7) Ticket mixto: una línea Normal + una a nivel; cada nivel_precio
  --   correcto y el total cuadra (3000 normal + 2 x 2500 mayoreo = 8000).
  select * from public.crear_venta(
    null,
    jsonb_build_array(
      jsonb_build_object('producto_id', v_prod, 'cantidad', 1),
      jsonb_build_object('producto_id', v_prod, 'cantidad', 2, 'nivel_id', v_nivel_may)
    ),
    jsonb_build_array(jsonb_build_object('forma', 'efectivo', 'monto', 8000, 'recibido', 8000)),
    'dddddddd-dddd-dddd-dddd-ddddddddaa05'::uuid
  ) into v_venta;
  assert v_venta.total = 8000, format('ticket mixto debió cobrar 8000 (3000 + 2x2500), cobró %s', v_venta.total);
  select * into v_normal from public._t_venta_linea where venta_id = v_venta.id and nivel_precio = 'normal';
  select * into v_niv    from public._t_venta_linea where venta_id = v_venta.id and nivel_precio = 'mayoreo';
  assert v_normal.precio_unitario = 3000, format('línea normal del ticket mixto debió ser 3000, fue %s', v_normal.precio_unitario);
  assert v_niv.precio_unitario = 2500, format('línea mayoreo del ticket mixto debió ser 2500, fue %s', v_niv.precio_unitario);
  assert v_niv.importe = 5000, format('línea mayoreo (2 x 2500) debió ser 5000, fue %s', v_niv.importe);
end $$;

-- ---- Sprint 21 · C: pago mixto real (dos formas que no son crédito) ---------
-- crear_venta() siempre sumó cualquier número de pagos efectivo/tarjeta/
-- transferencia; faltaba probarlo. Venta de 3000 (1 pieza normal): 4000 de
-- tarjeta NO (pasa del total), y 1000 de tarjeta + 2000 en efectivo
-- recibiendo 5000 sí: dos filas en pago, cambio 3000 solo en la de efectivo.
do $$
declare
  v_prod  uuid := 'a5000000-0000-0000-0000-000000000005';
  v_venta public.venta;
  v_n     int;
  v_ef    public.pago;
  v_tj    public.pago;
begin
  begin
    select * from public.crear_venta(
      null,
      jsonb_build_array(jsonb_build_object('producto_id', v_prod, 'cantidad', 1)),
      jsonb_build_array(
        jsonb_build_object('forma', 'tarjeta', 'monto', 4000),
        jsonb_build_object('forma', 'efectivo', 'monto', 1000, 'recibido', 1000)
      ),
      'dddddddd-dddd-dddd-dddd-dddddddd2101'::uuid
    ) into v_venta;
    raise exception 'FUGA: crear_venta aceptó pagos que no cuadran con el total (5000 por 3000)';
  exception when raise_exception then null;
  end;

  select * from public.crear_venta(
    null,
    jsonb_build_array(jsonb_build_object('producto_id', v_prod, 'cantidad', 1)),
    jsonb_build_array(
      jsonb_build_object('forma', 'tarjeta', 'monto', 1000),
      jsonb_build_object('forma', 'efectivo', 'monto', 2000, 'recibido', 5000)
    ),
    'dddddddd-dddd-dddd-dddd-dddddddd2102'::uuid
  ) into v_venta;
  assert v_venta.total = 3000, format('pago mixto: el total debió ser 3000, fue %s', v_venta.total);
  select count(*) into v_n from public.pago where venta_id = v_venta.id;
  assert v_n = 2, format('pago mixto: debía haber 2 filas en pago, hay %s', v_n);
  select * into v_ef from public.pago where venta_id = v_venta.id and forma = 'efectivo';
  select * into v_tj from public.pago where venta_id = v_venta.id and forma = 'tarjeta';
  assert v_ef.monto = 2000 and v_ef.recibido = 5000 and v_ef.cambio = 3000,
    format('pago mixto: efectivo debió ser 2000/recibido 5000/cambio 3000, fue %s/%s/%s', v_ef.monto, v_ef.recibido, v_ef.cambio);
  assert v_tj.monto = 1000 and v_tj.recibido is null and v_tj.cambio is null,
    format('pago mixto: tarjeta debió ser 1000 sin recibido ni cambio, fue %s/%s/%s', v_tj.monto, v_tj.recibido, v_tj.cambio);
end $$;

-- ---- (§5A·6) Peso + nivel cuadra con redondeo a 3 decimales ----------------
-- Maíz a granel (2500/kg normal) con nivel 'mayoreo granel' 2000/kg: 1.5 kg
-- debe cobrar 3000 al nivel, con precio_unitario=2000 y cantidad=1.5.
do $$
declare
  v_prod_peso uuid;
  v_nivel     uuid := '99990001-0000-0000-0000-000000000003';
  v_venta     public.venta;
  v_l         public.venta_linea%rowtype;
begin
  select id into v_prod_peso from public.producto
   where tenant_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa' and codigo_barras = '7500000000002';

  select * from public.crear_venta(
    null,
    jsonb_build_array(jsonb_build_object('producto_id', v_prod_peso, 'cantidad', 1.5, 'nivel_id', v_nivel)),
    jsonb_build_array(jsonb_build_object('forma', 'efectivo', 'monto', 3000, 'recibido', 3000)),
    'dddddddd-dddd-dddd-dddd-ddddddddaa06'::uuid
  ) into v_venta;
  assert v_venta.total = 3000, format('peso+nivel: 1.5 kg x 2000 debió cobrar 3000, cobró %s', v_venta.total);
  select * into v_l from public._t_venta_linea where venta_id = v_venta.id;
  assert v_l.precio_unitario = 2000, format('peso+nivel: precio_unitario debió ser 2000 (nivel), fue %s', v_l.precio_unitario);
  assert v_l.cantidad = 1.5, format('peso+nivel: cantidad debió ser 1.5, fue %s', v_l.cantidad);
  assert v_l.nivel_precio = 'mayoreo granel', format('peso+nivel: nivel_precio debió ser "mayoreo granel", fue "%s"', v_l.nivel_precio);
end $$;

-- ---- Sprint 9: Proveedores y Compras (recibir mercancía) -------------------

-- ---- candado: compra/compra_linea solo por RPC; existencia sigue cerrada --
-- (registrar_compra() también fija producto.costo, pero esa columna sigue
-- editable directo desde /catalogo por decisión consciente ya documentada —
-- ver cabecera de 20260707000003_proveedores_compras.sql — así que NO se
-- prueba aquí que el UPDATE directo de costo falle).
do $$
begin
  begin
    update public.producto set existencia = 999999
     where tenant_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa' and codigo_barras = '7500000000003';
    raise exception 'FUGA: un usuario autenticado pudo actualizar producto.existencia directo (candado de Sprint 5)';
  exception
    when insufficient_privilege then null; -- esperado
  end;

  begin
    insert into public.compra (tenant_id, proveedor_id, estado, total)
    values (
      'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
      (select id from public.proveedor where tenant_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa' limit 1),
      'pendiente', 100
    );
    raise exception 'FUGA: un usuario autenticado pudo insertar en compra directo (sin pasar por registrar_compra())';
  exception
    when insufficient_privilege then null; -- esperado
  end;

  begin
    update public.compra set estado = 'pagada'
     where tenant_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
    raise exception 'FUGA: un usuario autenticado pudo actualizar compra directo (sin pasar por marcar_compra_pagada())';
  exception
    when insufficient_privilege then null; -- esperado
  end;

  begin
    insert into public.compra_linea (compra_id, tenant_id, producto_id, nombre, costo_unitario, cantidad, importe)
    values (
      gen_random_uuid(), 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
      (select id from public.producto where tenant_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa' and codigo_barras = '7500000000003'),
      'x', 100, 1, 100
    );
    raise exception 'FUGA: un usuario autenticado pudo insertar en compra_linea directo';
  exception
    when insufficient_privilege then null; -- esperado
  end;
end $$;

-- ---- Venta previa (fixture para la prueba de inmutabilidad histórica de más
-- abajo): Aceite 1L a su precio de venta (4500), ANTES de que una compra
-- cambie producto.costo. venta_linea.precio_unitario es el snapshot histórico
-- que ya existe desde Sprint 3 — debe seguir igual después de la compra.
do $$
declare
  v_producto_id uuid;
  v_venta       public.venta;
begin
  select id into v_producto_id from public.producto
   where tenant_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa' and codigo_barras = '7500000000003';

  select * from public.crear_venta(
    null,
    jsonb_build_array(jsonb_build_object('producto_id', v_producto_id, 'cantidad', 1)),
    jsonb_build_array(jsonb_build_object('forma', 'efectivo', 'monto', 4500, 'recibido', 4500)),
    'dddddddd-dddd-dddd-dddd-ddddddddddda'::uuid
  ) into v_venta;
end $$;

-- ---- registrar_compra(): sube existencia, fija costo, dinero cuadra -------
do $$
declare
  v_proveedor_id uuid;
  v_producto_id  uuid;
  v_compra       public.compra;
  v_existencia   numeric;
  v_costo        integer;
  v_movs         int;
  v_lineas       int;
begin
  select id into v_proveedor_id from public.proveedor
   where tenant_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa' and nombre = 'Distribuidora A';
  select id into v_producto_id from public.producto
   where tenant_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa' and codigo_barras = '7500000000003';

  select * from public.registrar_compra(
    v_proveedor_id,
    jsonb_build_array(jsonb_build_object('producto_id', v_producto_id, 'cantidad', 20, 'costo', 2200)),
    'eeeeeeee-eeee-eeee-eeee-eeeeeeeeee01'::uuid
  ) into v_compra;

  assert v_compra.estado = 'pendiente', format('registrar_compra() debió crear la compra en pendiente, quedó %s', v_compra.estado);
  assert v_compra.total = 44000, format('total de la compra debió ser 44000 (2200 * 20), fue %s', v_compra.total);

  -- existencia arrancó en 10, la venta previa de arriba (fixture de la
  -- prueba de inmutabilidad) ya descontó 1 -> 9; esta compra suma 20 -> 29.
  select existencia, costo into v_existencia, v_costo from public._t_producto where id = v_producto_id;
  assert v_existencia = 29, format('existencia debió quedar en 29 (10 - 1 venta + 20 compra), quedó en %s', v_existencia);
  assert v_costo = 2200, format('producto.costo debió actualizarse a 2200 (costo de esta compra), quedó en %s', v_costo);

  select count(*) into v_lineas from public.compra_linea where compra_id = v_compra.id;
  assert v_lineas = 1, format('debió quedar 1 compra_linea, hay %s', v_lineas);

  select count(*) into v_movs from public.movimiento_inventario
   where producto_id = v_producto_id and tipo = 'entrada' and compra_id = v_compra.id and cantidad = 20;
  assert v_movs = 1, format('debió quedar 1 movimiento_inventario tipo=entrada cantidad=20 con compra_id, hay %s', v_movs);
end $$;

-- ---- registrar_compra() es idempotente: mismo _idempotencia = no duplicar -
-- (mismo mecanismo que crear_venta/registrar_abono). El reintento no debe
-- volver a sumar existencia ni crear una segunda compra.
do $$
declare
  v_proveedor_id uuid;
  v_producto_id  uuid;
  v_compra       public.compra;
  v_conteo       int;
  v_existencia   numeric;
begin
  select id into v_proveedor_id from public.proveedor
   where tenant_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa' and nombre = 'Distribuidora A';
  select id into v_producto_id from public.producto
   where tenant_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa' and codigo_barras = '7500000000003';

  select * from public.registrar_compra(
    v_proveedor_id,
    jsonb_build_array(jsonb_build_object('producto_id', v_producto_id, 'cantidad', 999, 'costo', 1)),
    'eeeeeeee-eeee-eeee-eeee-eeeeeeeeee01'::uuid
  ) into v_compra;

  assert v_compra.total = 44000,
    format('el reintento idempotente debió regresar la compra ya creada (total 44000), regresó %s', v_compra.total);

  select count(*) into v_conteo from public.compra
   where idempotencia = 'eeeeeeee-eeee-eeee-eeee-eeeeeeeeee01';
  assert v_conteo = 1, format('FUGA: debería existir exactamente 1 compra con esa idempotencia, hay %s', v_conteo);

  select existencia into v_existencia from public.producto where id = v_producto_id;
  assert v_existencia = 29,
    format('el reintento idempotente NO debe volver a sumar existencia (seguiría en 29), quedó en %s', v_existencia);
end $$;

-- ---- Inmutabilidad histórica (punto (d) del prompt) ------------------------
-- La compra de arriba (costo 2200) NO debe alterar el precio_unitario ya
-- congelado de la venta anterior (4500, ver fixture de más arriba) ni
-- crear/borrar líneas de esa venta.
--
-- NOTA: `venta_linea.costo_unitario` (el costo congelado AL VENDER) vive en
-- la migración de Reportes (feat/reportes, sin mergear a `main` todavía — ver
-- decisión 5 de cabecera de 20260707000003_proveedores_compras.sql). Esta
-- prueba usa `precio_unitario`, el snapshot histórico que SÍ existe en
-- `main` desde Sprint 3, como equivalente disponible; cuando Reportes se
-- fusione, sumar aquí la misma aserción sobre costo_unitario.
do $$
declare
  v_precio integer;
  v_conteo int;
begin
  select vl.precio_unitario into v_precio
    from public.venta_linea vl
    join public.venta v on v.id = vl.venta_id
   where v.idempotencia = 'dddddddd-dddd-dddd-dddd-ddddddddddda';
  assert v_precio = 4500,
    format('precio_unitario de la venta previa no debe moverse tras una compra que cambia producto.costo, quedó en %s', v_precio);

  select count(*) into v_conteo
    from public.venta_linea vl
    join public.venta v on v.id = vl.venta_id
   where v.idempotencia = 'dddddddd-dddd-dddd-dddd-ddddddddddda';
  assert v_conteo = 1, format('no debió aparecer/desaparecer ninguna línea de esa venta, hay %s', v_conteo);
end $$;

-- ---- Inmutabilidad del snapshot de compra_linea ----------------------------
-- Una SEGUNDA compra con un costo distinto no debe alterar el costo_unitario
-- ya congelado de la PRIMERA compra_linea — mismo principio de "snapshot al
-- momento", ahora dentro del propio esquema de compras (más directo que la
-- prueba de arriba, que usa precio_unitario como equivalente disponible).
do $$
declare
  v_proveedor_id   uuid;
  v_producto_id    uuid;
  v_primera_compra uuid;
  v_costo_primera  integer;
  v_compra2        public.compra;
begin
  select id into v_proveedor_id from public.proveedor
   where tenant_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa' and nombre = 'Distribuidora A';
  select id into v_producto_id from public.producto
   where tenant_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa' and codigo_barras = '7500000000003';
  select id into v_primera_compra from public.compra
   where idempotencia = 'eeeeeeee-eeee-eeee-eeee-eeeeeeeeee01';

  select * from public.registrar_compra(
    v_proveedor_id,
    jsonb_build_array(jsonb_build_object('producto_id', v_producto_id, 'cantidad', 5, 'costo', 3000)),
    'eeeeeeee-eeee-eeee-eeee-eeeeeeeeee02'::uuid
  ) into v_compra2;

  select costo_unitario into v_costo_primera from public.compra_linea where compra_id = v_primera_compra;
  assert v_costo_primera = 2200,
    format('costo_unitario de la primera compra_linea no debe moverse al registrar una segunda compra con otro costo, quedó en %s', v_costo_primera);
end $$;

-- ---- marcar_compra_pagada() / marcar_compra_pendiente(): gate de rol -------
-- (Sprint 9, corrección de review). Marcar una cuenta por pagar como pagada es
-- una ASERCIÓN FINANCIERA del dueño ("este dinero ya salió"), no operación de
-- mostrador → gate a dueño-admin, y REVERSIBLE para deshacer un error.

-- (a) Un usuario SIN rol dueño-admin NO puede marcar pagada ni revertir. El
--     contexto de tenant A es "Sin Rol" (000b, igual que en la prueba de
--     _creado_en), así que has_rol('dueno_admin') es false — representa a un
--     cajero (o a cualquiera sin ese rol).
reset role;
select set_config(
  'request.jwt.claims',
  '{"role":"authenticated","sub":"00000000-0000-0000-0000-00000000000b","app_metadata":{"tenant_id":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa"}}',
  true
);
set local role authenticated;

do $$
declare
  v_compra1 uuid;
  v_fallo   boolean := false;
begin
  select id into v_compra1 from public.compra
   where idempotencia = 'eeeeeeee-eeee-eeee-eeee-eeeeeeeeee01';

  begin
    perform public.marcar_compra_pagada(v_compra1);
  exception
    when others then v_fallo := true; -- esperado: excepción de rol
  end;
  assert v_fallo, 'FUGA: un usuario sin rol dueño-admin (cajero) pudo marcar una compra como pagada';

  v_fallo := false;
  begin
    perform public.marcar_compra_pendiente(v_compra1);
  exception
    when others then v_fallo := true; -- esperado: mismo gate
  end;
  assert v_fallo, 'FUGA: un usuario sin rol dueño-admin (cajero) pudo revertir una compra';
end $$;

-- (b)+(c) Cambiamos el JWT al usuario dueño-admin fixture (mismo tenant A);
-- ahora has_rol('dueno_admin') es true. Se verifica: marcar pagada baja el
-- saldo por el total; no se puede pagar dos veces; revertir DEVUELVE EL SALDO
-- del proveedor al valor previo al pago; no se puede revertir dos veces.
select set_config(
  'request.jwt.claims',
  '{"role":"authenticated","sub":"00000000-0000-0000-0000-0000000000da","app_metadata":{"tenant_id":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa"}}',
  true
);

do $$
declare
  v_prov         uuid;
  v_compra1      uuid;
  v_saldo_antes  integer;
  v_saldo_pagada integer;
  v_saldo_revert integer;
  v_res          public.compra;
  v_fallo        boolean := false;
begin
  select id into v_prov from public.proveedor
   where tenant_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa' and nombre = 'Distribuidora A';
  select id into v_compra1 from public.compra
   where idempotencia = 'eeeeeeee-eeee-eeee-eeee-eeeeeeeeee01';

  select saldo into v_saldo_antes from public.saldo_proveedor where proveedor_id = v_prov;

  -- (b) dueño-admin SÍ marca pagada; el saldo pendiente baja por el total (44000).
  select * from public.marcar_compra_pagada(v_compra1) into v_res;
  assert v_res.estado = 'pagada', format('marcar_compra_pagada() debió dejar la compra en pagada, quedó %s', v_res.estado);

  select saldo into v_saldo_pagada from public.saldo_proveedor where proveedor_id = v_prov;
  assert v_saldo_pagada = v_saldo_antes - 44000,
    format('el saldo debió bajar 44000 al pagar (de %s a %s), quedó en %s', v_saldo_antes, v_saldo_antes - 44000, v_saldo_pagada);

  -- no se puede marcar pagada dos veces
  begin
    perform public.marcar_compra_pagada(v_compra1);
  exception
    when others then v_fallo := true;
  end;
  assert v_fallo, 'FUGA: se pudo marcar como pagada una compra que ya estaba pagada';

  -- (c) revertir devuelve el saldo al valor previo al pago.
  select * from public.marcar_compra_pendiente(v_compra1) into v_res;
  assert v_res.estado = 'pendiente', format('marcar_compra_pendiente() debió dejar la compra en pendiente, quedó %s', v_res.estado);

  select saldo into v_saldo_revert from public.saldo_proveedor where proveedor_id = v_prov;
  assert v_saldo_revert = v_saldo_antes,
    format('revertir debió devolver el saldo al valor previo (%s), quedó en %s', v_saldo_antes, v_saldo_revert);

  -- no se puede revertir una compra que ya está pendiente
  v_fallo := false;
  begin
    perform public.marcar_compra_pendiente(v_compra1);
  exception
    when others then v_fallo := true;
  end;
  assert v_fallo, 'FUGA: se pudo revertir a pendiente una compra que ya estaba pendiente';
end $$;

-- ---- Reportes: crear_venta() congela costo_unitario (ganancia honesta) -----
-- (Sprint 8). El turno de arriba ya cerró, así que esta venta queda con
-- turno_id null y no toca ningún corte ya verificado.
do $$
declare
  v_prod  uuid;
  v_venta public.venta;
  v_costo integer;
begin
  select id into v_prod from public.producto
   where tenant_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa' and codigo_barras = '7500000000004'; -- Arroz, costo 1500

  select * from public.crear_venta(
    null,
    jsonb_build_array(jsonb_build_object('producto_id', v_prod, 'cantidad', 2)),
    jsonb_build_array(jsonb_build_object('forma', 'efectivo', 'monto', 5000, 'recibido', 5000)),
    'eeeeeeee-eeee-eeee-eeee-eeeeeeeeee09'::uuid
  ) into v_venta;

  select costo_unitario into v_costo from public._t_venta_linea where venta_id = v_venta.id;
  assert v_costo = 1500,
    format('venta_linea.costo_unitario debió congelar el costo del producto (1500), fue %s', v_costo);

  -- Sube el costo del producto DESPUÉS de la venta — el snapshot no debe moverse.
  update public.producto set costo = 9999 where id = v_prod;

  select costo_unitario into v_costo from public._t_venta_linea where venta_id = v_venta.id;
  assert v_costo = 1500,
    format('costo_unitario no debe cambiar retroactivamente al editar producto.costo; quedó en %s', v_costo);
end $$;

-- ============================================================================
-- Sprint 10A — DEVOLUCIONES / cancelación de ventas PAGADAS + corte por flujo
-- de efectivo. El dinero y el inventario se prueban con aserciones SQL (el
-- corte de §4 es el corazón). Seguimos en el contexto DUEÑO-ADMIN (sub=…0da)
-- fijado arriba para la reversa de compras — registrar_devolucion() lo exige.
-- No hay turno abierto en este punto (el T4 de crédito ya cerró).
-- ============================================================================

-- ---- (candado) escritura directa en devolucion/devolucion_linea TRUENA ------
-- Mismo candado que venta/movimiento_cuenta: solo registrar_devolucion()
-- (SECURITY DEFINER) escribe. Ni siquiera el dueño-admin (que a nivel de BD es
-- `authenticated`) puede insertar/actualizar/borrar directo por PostgREST.
do $$
begin
  begin
    insert into public.devolucion (tenant_id, venta_id, total)
    values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'cccccccc-cccc-cccc-cccc-ccccccccccc1', 100);
    raise exception 'FUGA: se pudo insertar en devolucion directo (sin pasar por registrar_devolucion())';
  exception when insufficient_privilege then null; end;

  begin
    update public.devolucion set total = 1 where tenant_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
    raise exception 'FUGA: se pudo actualizar devolucion directo';
  exception when insufficient_privilege then null; end;

  begin
    delete from public.devolucion where tenant_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
    raise exception 'FUGA: se pudo borrar devolucion directo';
  exception when insufficient_privilege then null; end;

  begin
    insert into public.devolucion_linea (devolucion_id, tenant_id, venta_linea_id, nombre, precio_unitario, cantidad, importe)
    values (gen_random_uuid(), 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', gen_random_uuid(), 'x', 100, 1, 100);
    raise exception 'FUGA: se pudo insertar en devolucion_linea directo';
  exception when insufficient_privilege then null; end;
end $$;

-- ---- (rol) un CAJERO no puede devolver; el dueño-admin sí -------------------
-- Cambiamos al usuario A (cajero). El gate está al inicio del RPC, así que
-- truena insufficient_privilege antes de tocar la venta, y no crea nada.
reset role;
select set_config(
  'request.jwt.claims',
  '{"role":"authenticated","sub":"00000000-0000-0000-0000-00000000000a","app_metadata":{"tenant_id":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa"}}',
  true
);
set local role authenticated;

do $$
declare v_vl uuid; v_fallo boolean := false; v_cnt int;
begin
  select id into v_vl from public.venta_linea where venta_id = 'cccccccc-cccc-cccc-cccc-ccccccccccc1';
  begin
    perform public.registrar_devolucion(
      'cccccccc-cccc-cccc-cccc-ccccccccccc1',
      jsonb_build_array(jsonb_build_object('venta_linea_id', v_vl, 'cantidad', 1)));
  exception when insufficient_privilege then v_fallo := true;
  end;
  assert v_fallo, 'FUGA: un cajero (sin rol dueño-admin) pudo registrar una devolución';

  select count(*) into v_cnt from public.devolucion where venta_id = 'cccccccc-cccc-cccc-cccc-ccccccccccc1';
  assert v_cnt = 0, format('un intento de devolución rechazado no debió crear una devolución, hay %s', v_cnt);
end $$;

-- ---- De vuelta al DUEÑO-ADMIN para las pruebas positivas --------------------
reset role;
select set_config(
  'request.jwt.claims',
  '{"role":"authenticated","sub":"00000000-0000-0000-0000-0000000000da","app_metadata":{"tenant_id":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa"}}',
  true
);
set local role authenticated;

-- ---- (feliz) sube existencia + movimiento 'devolucion' + reembolso al precio
-- CONGELADO + anti-sobre-devolución + total→cancelada / parcial→cobrada -------
-- Producto dedicado (existencia 100, precio 10000). Sin turno abierto aún: la
-- devolución queda con turno_id null (permitido; la UI exige turno, el RPC no).
do $$
declare
  v_prod   uuid;
  v_venta  public.venta;
  v_vl     uuid;
  v_dev    public.devolucion;
  v_exist  numeric;
  v_movs   int;
  v_pu     integer;
  v_estado text;
  v_fallo  boolean := false;
  v_dev_b  int;
begin
  select id into v_prod from public.producto
   where tenant_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa' and codigo_barras = '7500000000006';

  -- Venta de 5 unidades en efectivo (existencia 100 -> 95).
  select * from public.crear_venta(
    null,
    jsonb_build_array(jsonb_build_object('producto_id', v_prod, 'cantidad', 5)),
    jsonb_build_array(jsonb_build_object('forma', 'efectivo', 'monto', 50000, 'recibido', 50000)),
    'd0100000-0000-0000-0000-000000000001'::uuid
  ) into v_venta;
  select id into v_vl from public.venta_linea where venta_id = v_venta.id;

  select existencia into v_exist from public.producto where id = v_prod;
  assert v_exist = 95, format('precondición: existencia debió ser 95 tras vender 5, fue %s', v_exist);

  -- El catálogo cambia de precio DESPUÉS de vender — el reembolso NO debe usarlo.
  update public.producto set precio = 99999 where id = v_prod;

  -- Devolver 2 -> reembolso 2 x 10000 (CONGELADO, no 99999) = 20000; 95 -> 97.
  select * from public.registrar_devolucion(
    v_venta.id,
    jsonb_build_array(jsonb_build_object('venta_linea_id', v_vl, 'cantidad', 2)),
    'producto dañado'
  ) into v_dev;
  assert v_dev.total = 20000,
    format('reembolso debió ser 2 x 10000 (precio congelado en venta_linea), fue %s', v_dev.total);

  select existencia into v_exist from public.producto where id = v_prod;
  assert v_exist = 97, format('existencia debió subir a 97 (95 + 2 devueltas), fue %s', v_exist);

  select count(*) into v_movs from public.movimiento_inventario
   where producto_id = v_prod and tipo = 'devolucion' and venta_id = v_venta.id and cantidad = 2;
  assert v_movs = 1, format('debió quedar 1 movimiento_inventario tipo=devolucion cantidad=+2, hay %s', v_movs);

  select precio_unitario into v_pu from public.devolucion_linea where devolucion_id = v_dev.id;
  assert v_pu = 10000, format('devolucion_linea.precio_unitario debió congelar 10000, fue %s', v_pu);

  select estado into v_estado from public.venta where id = v_venta.id;
  assert v_estado = 'cobrada', format('una devolución PARCIAL debe dejar la venta cobrada, quedó %s', v_estado);

  -- Aislamiento: la devolución es del Tenant A, ninguna del B.
  select count(*) into v_dev_b from public.devolucion where tenant_id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';
  assert v_dev_b = 0, format('FUGA: Tenant A vio %s devolución(es) del Tenant B', v_dev_b);

  -- Anti-sobre-devolución: pendiente = 3; devolver 4 truena y NO mueve nada.
  begin
    perform public.registrar_devolucion(
      v_venta.id,
      jsonb_build_array(jsonb_build_object('venta_linea_id', v_vl, 'cantidad', 4)));
  exception when raise_exception then v_fallo := true;
  end;
  assert v_fallo, 'FUGA: se pudo devolver más de lo pendiente (sobre-devolución)';

  select existencia into v_exist from public.producto where id = v_prod;
  assert v_exist = 97, format('una sobre-devolución rechazada no debió mover existencia, quedó %s', v_exist);

  -- Devolver los 3 restantes -> todo devuelto -> venta 'cancelada'; existencia 100.
  select * from public.registrar_devolucion(
    v_venta.id,
    jsonb_build_array(jsonb_build_object('venta_linea_id', v_vl, 'cantidad', 3))
  ) into v_dev;
  assert v_dev.total = 30000, format('reembolso de las 3 restantes debió ser 30000, fue %s', v_dev.total);

  select existencia into v_exist from public.producto where id = v_prod;
  assert v_exist = 100, format('existencia debió volver a 100 (todo devuelto), fue %s', v_exist);

  select estado into v_estado from public.venta where id = v_venta.id;
  assert v_estado = 'cancelada', format('devolver TODO lo pendiente debió marcar la venta cancelada, quedó %s', v_estado);

  -- Una venta ya cancelada no se devuelve otra vez.
  v_fallo := false;
  begin
    perform public.registrar_devolucion(
      v_venta.id,
      jsonb_build_array(jsonb_build_object('venta_linea_id', v_vl, 'cantidad', 1)));
  exception when raise_exception then v_fallo := true;
  end;
  assert v_fallo, 'FUGA: se pudo devolver una venta ya cancelada';

  -- Restaurar el precio para que la aritmética del corte de abajo cuadre.
  update public.producto set precio = 10000 where id = v_prod;
end $$;

-- ---- (idempotencia) doble clic / reintento con la misma clave no duplica ----
do $$
declare
  v_prod  uuid;
  v_venta public.venta;
  v_vl    uuid;
  v_d1    public.devolucion;
  v_d2    public.devolucion;
  v_exist numeric;
  v_cnt   int;
begin
  select id into v_prod from public.producto
   where tenant_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa' and codigo_barras = '7500000000006';

  -- Venta de 1 (existencia 100 -> 99).
  select * from public.crear_venta(
    null,
    jsonb_build_array(jsonb_build_object('producto_id', v_prod, 'cantidad', 1)),
    jsonb_build_array(jsonb_build_object('forma', 'efectivo', 'monto', 10000, 'recibido', 10000)),
    'd0100000-0000-0000-0000-000000000002'::uuid
  ) into v_venta;
  select id into v_vl from public.venta_linea where venta_id = v_venta.id;

  select * from public.registrar_devolucion(
    v_venta.id, jsonb_build_array(jsonb_build_object('venta_linea_id', v_vl, 'cantidad', 1)),
    null, 'd0100000-0000-0000-0000-0000000000f1'::uuid
  ) into v_d1;
  -- Reintento con la MISMA idempotencia: regresa la ya creada, no una nueva.
  select * from public.registrar_devolucion(
    v_venta.id, jsonb_build_array(jsonb_build_object('venta_linea_id', v_vl, 'cantidad', 1)),
    null, 'd0100000-0000-0000-0000-0000000000f1'::uuid
  ) into v_d2;

  assert v_d1.id = v_d2.id, 'un reintento idempotente debió regresar la MISMA devolución';
  select count(*) into v_cnt from public.devolucion where idempotencia = 'd0100000-0000-0000-0000-0000000000f1';
  assert v_cnt = 1, format('la devolución idempotente no debe duplicarse, hay %s', v_cnt);

  -- existencia: vendió 1 (−1) + devolvió 1 (+1) UNA sola vez -> vuelve a 100.
  select existencia into v_exist from public.producto where id = v_prod;
  assert v_exist = 100, format('existencia debió quedar en 100 (devolución idempotente no re-suma), fue %s', v_exist);
end $$;

-- ============================================================================
-- CORTE por FLUJO DE EFECTIVO — los 4 casos de §4 (el corazón del sprint).
-- ============================================================================

-- ---- TD1: casos 1 (efectivo cancelada), 2 (tarjeta cancelada) y 4 (parcial) -
-- fondo 50000. V1 efectivo 10000 (cancelada), V2 tarjeta 10000 (cancelada),
-- V3 efectivo 50000 con devolución parcial de 2 (de 5). Efectivo esperado:
--   50000 + (10000 V1 + 50000 V3)  [tarjeta V2 no es efectivo]
--         − (10000 + 10000 + 20000) [las 3 devoluciones, reembolso en efectivo]
--         = 50000 + 60000 − 40000 = 70000.
-- El DESGLOSE de ventas (solo cobradas) muestra solo V3: efectivo 50000, sin
-- tarjeta — divergencia deliberada entre "cuánto vendí" y "cuánto efectivo hay".
do $$
declare
  v_prod    uuid;
  v_td1     public.turno;
  v_v1      public.venta; v_v2 public.venta; v_v3 public.venta;
  v_l1 uuid; v_l2 uuid; v_l3 uuid;
  v_cerrado public.turno;
begin
  select id into v_prod from public.producto
   where tenant_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa' and codigo_barras = '7500000000006';

  select * from public.abrir_turno(50000) into v_td1;

  select * from public.crear_venta(null,
    jsonb_build_array(jsonb_build_object('producto_id', v_prod, 'cantidad', 1)),
    jsonb_build_array(jsonb_build_object('forma', 'efectivo', 'monto', 10000, 'recibido', 10000)),
    'd0100000-0000-0000-0000-000000000011'::uuid) into v_v1;
  select id into v_l1 from public.venta_linea where venta_id = v_v1.id;

  select * from public.crear_venta(null,
    jsonb_build_array(jsonb_build_object('producto_id', v_prod, 'cantidad', 1)),
    jsonb_build_array(jsonb_build_object('forma', 'tarjeta', 'monto', 10000)),
    'd0100000-0000-0000-0000-000000000012'::uuid) into v_v2;
  select id into v_l2 from public.venta_linea where venta_id = v_v2.id;

  select * from public.crear_venta(null,
    jsonb_build_array(jsonb_build_object('producto_id', v_prod, 'cantidad', 5)),
    jsonb_build_array(jsonb_build_object('forma', 'efectivo', 'monto', 50000, 'recibido', 50000)),
    'd0100000-0000-0000-0000-000000000013'::uuid) into v_v3;
  select id into v_l3 from public.venta_linea where venta_id = v_v3.id;

  -- Cancelar V1 (efectivo) y V2 (tarjeta) por completo; devolución parcial de V3.
  perform public.registrar_devolucion(v_v1.id,
    jsonb_build_array(jsonb_build_object('venta_linea_id', v_l1, 'cantidad', 1)));
  perform public.registrar_devolucion(v_v2.id,
    jsonb_build_array(jsonb_build_object('venta_linea_id', v_l2, 'cantidad', 1)));
  perform public.registrar_devolucion(v_v3.id,
    jsonb_build_array(jsonb_build_object('venta_linea_id', v_l3, 'cantidad', 2)));

  -- Las cancelaciones totales dejaron V1/V2 'cancelada'; V3 sigue 'cobrada'.
  assert (select estado from public.venta where id = v_v1.id) = 'cancelada', 'V1 debió quedar cancelada';
  assert (select estado from public.venta where id = v_v2.id) = 'cancelada', 'V2 debió quedar cancelada';
  assert (select estado from public.venta where id = v_v3.id) = 'cobrada',   'V3 (parcial) debió seguir cobrada';

  select * from public.cerrar_turno(v_td1.id, 70000) into v_cerrado;

  assert v_cerrado.efectivo_esperado = 70000,
    format('CORTE §4 casos 1/2/4: esperado 50000 + 60000 efectivo físico − 40000 devoluciones = 70000, fue %s', v_cerrado.efectivo_esperado);
  assert v_cerrado.total_devoluciones = 40000,
    format('total_devoluciones del turno debió congelar 40000, fue %s', v_cerrado.total_devoluciones);
  assert v_cerrado.diferencia = 0, format('diferencia debió ser 0 (conteo=esperado), fue %s', v_cerrado.diferencia);
  -- Desglose de VENTAS: solo la cobrada (V3, efectivo 50000). La tarjeta (V2) y
  -- la efectivo (V1) canceladas NO cuentan como venta.
  assert (v_cerrado.totales_forma_pago ->> 'efectivo')::integer = 50000,
    format('ventas efectivo del corte (solo cobradas) debió ser 50000, fue %s', v_cerrado.totales_forma_pago ->> 'efectivo');
  assert coalesce((v_cerrado.totales_forma_pago ->> 'tarjeta')::integer, 0) = 0,
    format('la venta con tarjeta fue cancelada: no debe contar como venta, contó %s', v_cerrado.totales_forma_pago ->> 'tarjeta');
end $$;

-- ---- TD2: caso 3 — venta de un turno CERRADO (TD1) devuelta en el turno
-- ABIERTO ahora. El reembolso pega en TD2, no reabre el corte de TD1 -----------
-- fondo 30000. VA efectivo 20000 (venta nueva de TD2). Se devuelve 1 más de V3
-- (que vive en TD1, ya cerrado). Esperado TD2 = 30000 + 20000 − 10000 = 40000.
-- Y el corte de TD1 queda CONGELADO (70000 / 40000).
do $$
declare
  v_prod        uuid;
  v_td1_id      uuid;
  v_td1_esp     integer;
  v_td1_dev     integer;
  v_td2         public.turno;
  v_va          public.venta;
  v_lva         uuid;
  v_v3_id       uuid;
  v_l3          uuid;
  v_cerrado     public.turno;
begin
  select id into v_prod from public.producto
   where tenant_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa' and codigo_barras = '7500000000006';

  -- Snapshot congelado de TD1 (el turno de arriba, ya cerrado). Se identifica
  -- por su total_devoluciones=40000 (único: es el único turno con devoluciones).
  -- NO por `cierre` más reciente: dentro de UNA transacción now() es constante,
  -- así que todos los turnos cerrados aquí comparten el mismo `cierre`.
  select id, efectivo_esperado, total_devoluciones into v_td1_id, v_td1_esp, v_td1_dev
    from public.turno
   where tenant_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'
     and estado = 'cerrado' and total_devoluciones = 40000;
  assert v_td1_esp = 70000 and v_td1_dev = 40000,
    format('precondición: TD1 debió congelar 70000/40000, tiene %s/%s', v_td1_esp, v_td1_dev);

  -- V3 (de TD1) todavía tiene pendiente (5 vendidas − 2 devueltas = 3).
  select v.id, vl.id into v_v3_id, v_l3
    from public.venta v join public.venta_linea vl on vl.venta_id = v.id
   where v.idempotencia = 'd0100000-0000-0000-0000-000000000013';

  select * from public.abrir_turno(30000) into v_td2;

  -- Venta nueva de TD2 en efectivo (20000).
  select * from public.crear_venta(null,
    jsonb_build_array(jsonb_build_object('producto_id', v_prod, 'cantidad', 2)),
    jsonb_build_array(jsonb_build_object('forma', 'efectivo', 'monto', 20000, 'recibido', 20000)),
    'd0100000-0000-0000-0000-000000000021'::uuid) into v_va;
  select id into v_lva from public.venta_linea where venta_id = v_va.id;

  -- Devolver 1 más de V3 (turno viejo) — el reembolso cae en TD2.
  perform public.registrar_devolucion(v_v3_id,
    jsonb_build_array(jsonb_build_object('venta_linea_id', v_l3, 'cantidad', 1)));

  select * from public.cerrar_turno(v_td2.id, 40000) into v_cerrado;

  assert v_cerrado.efectivo_esperado = 40000,
    format('CORTE §4 caso 3: TD2 = fondo 30000 + ventas 20000 − 10000 (devolución de venta de TD1) = 40000, fue %s', v_cerrado.efectivo_esperado);
  assert v_cerrado.total_devoluciones = 10000,
    format('total_devoluciones de TD2 debió ser 10000 (la devolución cae en el turno actual), fue %s', v_cerrado.total_devoluciones);

  -- CLAVE: el corte de TD1 quedó CONGELADO (no se reescribe retroactivamente).
  select efectivo_esperado, total_devoluciones into v_td1_esp, v_td1_dev
    from public.turno where id = v_td1_id;
  assert v_td1_esp = 70000 and v_td1_dev = 40000,
    format('un corte cerrado no se reescribe: TD1 debía seguir 70000/40000, fue %s/%s', v_td1_esp, v_td1_dev);
end $$;

-- ---- (peso) devolución en kg cuadra con redondeo a 3 decimales --------------
-- Maíz a granel (2500/kg). Devolver 1.2344 kg redondea a 1.234 ANTES de calcular
-- el reembolso (2500 x 1.234 = 3085), igual criterio que crear_venta.
do $$
declare
  v_prod        uuid;
  v_venta       public.venta;
  v_vl          uuid;
  v_dev         public.devolucion;
  v_exist_antes numeric;
  v_exist_desp  numeric;
  v_cant        numeric;
begin
  select id into v_prod from public.producto
   where tenant_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa' and codigo_barras = '7500000000002'; -- Maíz peso
  select existencia into v_exist_antes from public.producto where id = v_prod;

  select * from public.crear_venta(null,
    jsonb_build_array(jsonb_build_object('producto_id', v_prod, 'cantidad', 2)),
    jsonb_build_array(jsonb_build_object('forma', 'efectivo', 'monto', 5000, 'recibido', 5000)),
    'd0100000-0000-0000-0000-000000000031'::uuid) into v_venta;
  select id into v_vl from public.venta_linea where venta_id = v_venta.id;

  select * from public.registrar_devolucion(v_venta.id,
    jsonb_build_array(jsonb_build_object('venta_linea_id', v_vl, 'cantidad', 1.2344))) into v_dev;

  assert v_dev.total = 3085,
    format('peso: reembolso debió redondear a 3085 (2500 x 1.234), fue %s', v_dev.total);
  select cantidad into v_cant from public.devolucion_linea where devolucion_id = v_dev.id;
  assert v_cant = 1.234, format('devolucion_linea.cantidad debió redondear a 1.234, fue %s', v_cant);

  select existencia into v_exist_desp from public.producto where id = v_prod;
  assert v_exist_desp = v_exist_antes - 2 + 1.234,
    format('existencia debió ser inicial −2 +1.234 (=%s), fue %s', v_exist_antes - 2 + 1.234, v_exist_desp);
end $$;

-- ============================================================================
-- Sprint 10B — DEVOLUCIONES de ventas a CRÉDITO (nota de crédito → baja el
-- saldo, nunca efectivo, nunca toca el corte). Seguimos DUEÑO-ADMIN (sub=…0da),
-- sin turno abierto (el de 10A ya cerró). Cliente dedicado 'Nota Credito'
-- (ffff…6, saldo inicial 0) para números deterministas. Producto '7500000000006'
-- (precio 10000); aquí NO se asertan existencias, solo saldo y corte.
-- ============================================================================

-- ---- (1) Devolución a crédito BAJA el saldo por el importe + NO altera el corte
-- Turno con una venta EN EFECTIVO (10000) y una A CRÉDITO (30000). Devolver 1 de
-- la de crédito genera una NOTA (10000, a_cuenta) que baja el saldo a 20000 y
-- NO toca el efectivo esperado (que cuenta la venta efectivo, no la nota).
do $$
declare
  v_prod    uuid;
  v_tdb     public.turno;
  v_vcash   public.venta;
  v_vcred   public.venta;
  v_lcred   uuid;
  v_dev     public.devolucion;
  v_saldo   integer;
  v_notas   int;
  v_cerrado public.turno;
begin
  select id into v_prod from public.producto
   where tenant_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa' and codigo_barras = '7500000000006';

  select * from public.abrir_turno(50000) into v_tdb;

  select * from public.crear_venta(null,
    jsonb_build_array(jsonb_build_object('producto_id', v_prod, 'cantidad', 1)),
    jsonb_build_array(jsonb_build_object('forma', 'efectivo', 'monto', 10000, 'recibido', 10000)),
    'd0b00000-0000-0000-0000-000000000001'::uuid) into v_vcash;

  select * from public.crear_venta(null,
    jsonb_build_array(jsonb_build_object('producto_id', v_prod, 'cantidad', 3)),
    jsonb_build_array(jsonb_build_object('forma', 'credito', 'monto', 30000)),
    'd0b00000-0000-0000-0000-000000000002'::uuid, null,
    'ffffffff-ffff-ffff-ffff-fffffffffff6'::uuid, false) into v_vcred;
  select id into v_lcred from public.venta_linea where venta_id = v_vcred.id;

  select saldo into v_saldo from public.saldo_cliente where cliente_id = 'ffffffff-ffff-ffff-ffff-fffffffffff6';
  assert v_saldo = 30000, format('precondición: saldo tras la venta a crédito debió ser 30000, fue %s', v_saldo);

  -- Devolver 1 de la venta A CRÉDITO → nota de crédito, NO efectivo.
  select * from public.registrar_devolucion(v_vcred.id,
    jsonb_build_array(jsonb_build_object('venta_linea_id', v_lcred, 'cantidad', 1))) into v_dev;

  assert v_dev.a_cuenta = true, 'la devolución de una venta a crédito debió marcarse a_cuenta=true';
  assert v_dev.total = 10000, format('el importe de la nota debió ser 10000, fue %s', v_dev.total);

  select count(*) into v_notas from public.movimiento_cuenta
   where venta_id = v_vcred.id and tipo = 'nota_credito' and monto = 10000;
  assert v_notas = 1, format('debió quedar 1 movimiento nota_credito de 10000, hay %s', v_notas);

  select saldo into v_saldo from public.saldo_cliente where cliente_id = 'ffffffff-ffff-ffff-ffff-fffffffffff6';
  assert v_saldo = 20000, format('la nota de crédito debió BAJAR el saldo a 20000 (30000 − 10000), fue %s', v_saldo);

  -- CORTE: la nota de crédito NO es efectivo. esperado = fondo 50000 + venta
  -- efectivo 10000 − 0 = 60000; total_devoluciones (en efectivo) = 0.
  select * from public.cerrar_turno(v_tdb.id, 60000) into v_cerrado;
  assert v_cerrado.efectivo_esperado = 60000,
    format('la nota de crédito NO debe alterar el corte: esperado 60000 (fondo 50000 + venta efectivo 10000), fue %s', v_cerrado.efectivo_esperado);
  assert v_cerrado.total_devoluciones = 0,
    format('una devolución a cuenta NO cuenta como devolución EN EFECTIVO del corte: total_devoluciones debió ser 0, fue %s', v_cerrado.total_devoluciones);
  assert v_cerrado.diferencia = 0, format('diferencia debió ser 0, fue %s', v_cerrado.diferencia);
end $$;

-- ---- (2) Saldo a favor: fiado ya pagado, al devolver el saldo queda negativo -
-- El cliente paga su saldo (20000 → 0); devolver las 2 unidades restantes deja
-- el saldo en −20000 (crédito a su favor). La venta queda cancelada (todo devuelto).
do $$
declare
  v_vcred_id uuid;
  v_lcred    uuid;
  v_dev      public.devolucion;
  v_saldo    integer;
  v_estado   text;
begin
  select v.id, vl.id into v_vcred_id, v_lcred
    from public.venta v join public.venta_linea vl on vl.venta_id = v.id
   where v.idempotencia = 'd0b00000-0000-0000-0000-000000000002';

  perform public.registrar_abono(
    'ffffffff-ffff-ffff-ffff-fffffffffff6', 20000, 'efectivo', null,
    'd0b00000-0000-0000-0000-0000000000a1'::uuid, false);
  select saldo into v_saldo from public.saldo_cliente where cliente_id = 'ffffffff-ffff-ffff-ffff-fffffffffff6';
  assert v_saldo = 0, format('precondición: tras pagar 20000 el saldo debió ser 0, fue %s', v_saldo);

  select * from public.registrar_devolucion(v_vcred_id,
    jsonb_build_array(jsonb_build_object('venta_linea_id', v_lcred, 'cantidad', 2))) into v_dev;
  assert v_dev.a_cuenta = true, 'la devolución a crédito debió ser a_cuenta';
  assert v_dev.total = 20000, format('la nota debió ser 20000 (2 x 10000), fue %s', v_dev.total);

  select saldo into v_saldo from public.saldo_cliente where cliente_id = 'ffffffff-ffff-ffff-ffff-fffffffffff6';
  assert v_saldo = -20000, format('devolver lo YA PAGADO debió dejar saldo a favor −20000, fue %s', v_saldo);

  select estado into v_estado from public.venta where id = v_vcred_id;
  assert v_estado = 'cancelada', format('devolver TODO debió cancelar la venta a crédito, quedó %s', v_estado);
end $$;

-- ---- (3) Tope: anti-sobre-devolución en venta a crédito; el saldo NO se mueve
-- en el intento fallido (nunca se baja el saldo por más de lo que la venta tuvo)
do $$
declare
  v_prod        uuid;
  v_vcred       public.venta;
  v_lcred       uuid;
  v_saldo_antes integer;
  v_saldo_desp  integer;
  v_notas_antes int;
  v_notas_desp  int;
  v_fallo       boolean := false;
begin
  select id into v_prod from public.producto
   where tenant_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa' and codigo_barras = '7500000000006';

  -- Nueva venta a crédito de 2 (20000): ffff…6 pasa de −20000 (a favor) a 0.
  select * from public.crear_venta(null,
    jsonb_build_array(jsonb_build_object('producto_id', v_prod, 'cantidad', 2)),
    jsonb_build_array(jsonb_build_object('forma', 'credito', 'monto', 20000)),
    'd0b00000-0000-0000-0000-000000000003'::uuid, null,
    'ffffffff-ffff-ffff-ffff-fffffffffff6'::uuid, false) into v_vcred;
  select id into v_lcred from public.venta_linea where venta_id = v_vcred.id;

  select saldo into v_saldo_antes from public.saldo_cliente where cliente_id = 'ffffffff-ffff-ffff-ffff-fffffffffff6';
  select count(*) into v_notas_antes from public.movimiento_cuenta where tipo = 'nota_credito';

  -- Pendiente 2; intentar devolver 3 → truena.
  begin
    perform public.registrar_devolucion(v_vcred.id,
      jsonb_build_array(jsonb_build_object('venta_linea_id', v_lcred, 'cantidad', 3)));
  exception when raise_exception then v_fallo := true;
  end;
  assert v_fallo, 'FUGA: se pudo devolver más de lo pendiente en una venta a crédito';

  select saldo into v_saldo_desp from public.saldo_cliente where cliente_id = 'ffffffff-ffff-ffff-ffff-fffffffffff6';
  assert v_saldo_desp = v_saldo_antes,
    format('un intento de sobre-devolución rechazado NO debió mover el saldo (%s), quedó %s', v_saldo_antes, v_saldo_desp);
  select count(*) into v_notas_desp from public.movimiento_cuenta where tipo = 'nota_credito';
  assert v_notas_desp = v_notas_antes,
    format('un intento fallido NO debió crear una nota de crédito (antes %s, después %s)', v_notas_antes, v_notas_desp);
end $$;

-- ============================================================================
-- Sprint 13 — MOVIMIENTOS DE CAJA (entradas / salidas de efectivo). El dinero se
-- prueba con aserciones SQL: candado, aislamiento, gate de rol, suma/resta al
-- corte, motivo obligatorio, cancelación=reverso, anti-doble, idempotencia,
-- turno cerrado intocable, y no-rompe-lo-viejo. §4: registrar es operación de
-- MOSTRADOR → CAJERO y dueño-admin pueden (a diferencia de la devolución). Por
-- eso corremos como CAJERO (sub=…000a). No hay turno abierto aquí (el de 10B ya
-- cerró). Producto Frijol '7500000000001' ($30) para las ventas.
-- ============================================================================
reset role;
select set_config(
  'request.jwt.claims',
  '{"role":"authenticated","sub":"00000000-0000-0000-0000-00000000000a","app_metadata":{"tenant_id":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa"}}',
  true
);
set local role authenticated;

-- ---- (§6.1 candado) escritura directa en movimiento_caja TRUENA -------------
-- Mismo candado que venta/devolucion/movimiento_cuenta: solo los RPC
-- SECURITY DEFINER escriben. Ni el cajero (que a nivel BD es `authenticated`)
-- puede insertar/actualizar/borrar directo por PostgREST.
do $$
begin
  begin
    insert into public.movimiento_caja (tenant_id, turno_id, tipo, monto)
    values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', gen_random_uuid(), 'entrada', 100);
    raise exception 'FUGA: se pudo insertar en movimiento_caja directo (sin pasar por registrar_movimiento_caja())';
  exception when insufficient_privilege then null; end;

  begin
    update public.movimiento_caja set monto = 1 where tenant_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
    raise exception 'FUGA: se pudo actualizar movimiento_caja directo';
  exception when insufficient_privilege then null; end;

  begin
    delete from public.movimiento_caja where tenant_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
    raise exception 'FUGA: se pudo borrar movimiento_caja directo';
  exception when insufficient_privilege then null; end;
end $$;

-- ---- (§6.3 gate de rol) un usuario SIN rol operativo no puede registrar; el
-- cajero sí (lo prueban los bloques positivos de abajo). Abrimos el turno
-- COMPARTIDO como cajero, y desde un usuario sin rol (000b) intentamos registrar.
do $$
declare v_turno public.turno; v_cnt int; v_fallo boolean := false;
begin
  select * from public.abrir_turno(50000) into v_turno;  -- turno compartido de esta sección

  -- Cambiar a "Sin Rol" (000b). El gate está al inicio del RPC → truena antes de
  -- tocar el turno; no crea nada.
  perform set_config('request.jwt.claims', '{"role":"authenticated","sub":"00000000-0000-0000-0000-00000000000b","app_metadata":{"tenant_id":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa"}}', true);

  begin
    perform public.registrar_movimiento_caja(v_turno.id, 'entrada', 10000, null);
    raise exception 'FUGA: un usuario sin rol pudo registrar una ENTRADA de caja';
  exception when insufficient_privilege then v_fallo := true; end;
  assert v_fallo, 'la entrada de un usuario sin rol debió tronar';

  v_fallo := false;
  begin
    perform public.registrar_movimiento_caja(v_turno.id, 'salida', 10000, 'intento');
    raise exception 'FUGA: un usuario sin rol pudo registrar una SALIDA de caja';
  exception when insufficient_privilege then v_fallo := true; end;
  assert v_fallo, 'la salida de un usuario sin rol debió tronar';

  select count(*) into v_cnt from public.movimiento_caja where turno_id = v_turno.id;
  assert v_cnt = 0, format('un intento rechazado no debió crear movimientos, hay %s', v_cnt);

  -- Regresar al CAJERO (000a) para los positivos.
  perform set_config('request.jwt.claims', '{"role":"authenticated","sub":"00000000-0000-0000-0000-00000000000a","app_metadata":{"tenant_id":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa"}}', true);
end $$;

-- ---- (§6.5 motivo · §6.8 idempotencia · §6.6 reverso · §6.7 anti-doble) ------
-- En el turno compartido: una venta efectivo (3000), una entrada A idempotente
-- (20000), una salida con motivo (5000), y una entrada B (1000) que se cancela
-- (reverso que anula su neto). La aritmética del corte se verifica en §6.4 abajo.
do $$
declare
  v_turno_id uuid;
  v_prod     uuid;
  v_entA     public.movimiento_caja;
  v_salida   public.movimiento_caja;
  v_entB     public.movimiento_caja;
  v_rev      public.movimiento_caja;
  v_cnt      int;
  v_neto     int;
  v_fallo    boolean := false;
begin
  select id into v_turno_id from public.turno
   where tenant_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa' and estado = 'abierto';
  select id into v_prod from public.producto
   where tenant_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa' and codigo_barras = '7500000000001';

  -- Venta efectivo 3000 (para el efectivo físico del corte).
  perform public.crear_venta(null,
    jsonb_build_array(jsonb_build_object('producto_id', v_prod, 'cantidad', 1)),
    jsonb_build_array(jsonb_build_object('forma', 'efectivo', 'monto', 3000, 'recibido', 3000)),
    'd1300000-0000-0000-0000-000000000001'::uuid);

  -- (§6.5) MOTIVO obligatorio en salida: sin motivo, o en blanco, TRUENA.
  begin
    perform public.registrar_movimiento_caja(v_turno_id, 'salida', 5000, null);
    raise exception 'FUGA: se pudo registrar una salida SIN motivo';
  exception when raise_exception then v_fallo := true; end;
  assert v_fallo, 'la salida sin motivo debió tronar';

  v_fallo := false;
  begin
    perform public.registrar_movimiento_caja(v_turno_id, 'salida', 5000, '   ');
    raise exception 'FUGA: se pudo registrar una salida con motivo en blanco';
  exception when raise_exception then v_fallo := true; end;
  assert v_fallo, 'la salida con motivo en blanco debió tronar';

  select count(*) into v_cnt from public.movimiento_caja where turno_id = v_turno_id and tipo = 'salida';
  assert v_cnt = 0, format('las salidas sin motivo no debieron crear filas, hay %s', v_cnt);

  -- Entrada A (20000) con idempotencia — el motivo es OPCIONAL en entrada.
  select * from public.registrar_movimiento_caja(
    v_turno_id, 'entrada', 20000, null, 'd1300000-0000-0000-0000-0000000000a1'::uuid) into v_entA;
  assert v_entA.tipo = 'entrada' and v_entA.monto = 20000, 'la entrada A debió guardarse (20000)';

  -- (§6.8) IDEMPOTENCIA: reintento con la misma clave NO duplica.
  perform public.registrar_movimiento_caja(
    v_turno_id, 'entrada', 20000, null, 'd1300000-0000-0000-0000-0000000000a1'::uuid);
  select count(*) into v_cnt from public.movimiento_caja where idempotencia = 'd1300000-0000-0000-0000-0000000000a1';
  assert v_cnt = 1, format('la idempotencia no debió duplicar la entrada, hay %s', v_cnt);

  -- Salida (5000) CON motivo → OK, conserva el motivo.
  select * from public.registrar_movimiento_caja(v_turno_id, 'salida', 5000, 'pago al repartidor') into v_salida;
  assert v_salida.tipo = 'salida' and v_salida.monto = 5000, 'la salida debió guardarse (5000)';
  assert v_salida.motivo = 'pago al repartidor', 'la salida debió conservar el motivo';

  -- Entrada B (1000) que luego cancelamos.
  select * from public.registrar_movimiento_caja(v_turno_id, 'entrada', 1000, 'exceso de cambio') into v_entB;

  -- Neto firmado antes de cancelar: +20000 +1000 −5000 = 16000.
  select coalesce(sum(case when tipo in ('entrada','reverso_salida') then monto else -monto end), 0)
    into v_neto from public.movimiento_caja where turno_id = v_turno_id;
  assert v_neto = 16000, format('neto de caja antes de cancelar debió ser 16000, fue %s', v_neto);

  -- (§6.6) CANCELAR = reverso que anula el neto (no borra la fila original).
  select * from public.cancelar_movimiento_caja(v_entB.id) into v_rev;
  assert v_rev.tipo = 'reverso_entrada', format('cancelar una entrada debió crear reverso_entrada, creó %s', v_rev.tipo);
  assert v_rev.reverso_de = v_entB.id, 'el reverso debió apuntar a la entrada B';
  assert v_rev.monto = 1000, format('el reverso debió tener el mismo monto (1000), fue %s', v_rev.monto);

  -- La fila original de B SIGUE existiendo (historia inmutable).
  select count(*) into v_cnt from public.movimiento_caja where id = v_entB.id;
  assert v_cnt = 1, 'la entrada original cancelada debe seguir existiendo (no se borra)';

  -- Neto tras cancelar: 16000 − 1000 = 15000 (la entrada B quedó anulada).
  select coalesce(sum(case when tipo in ('entrada','reverso_salida') then monto else -monto end), 0)
    into v_neto from public.movimiento_caja where turno_id = v_turno_id;
  assert v_neto = 15000, format('neto de caja tras cancelar B debió ser 15000, fue %s', v_neto);

  -- (§6.7) ANTI-DOBLE-CANCELACIÓN: cancelar B otra vez TRUENA (índice único).
  v_fallo := false;
  begin
    perform public.cancelar_movimiento_caja(v_entB.id);
  exception when raise_exception then v_fallo := true; end;
  assert v_fallo, 'FUGA: se pudo cancelar dos veces el mismo movimiento';

  select count(*) into v_cnt from public.movimiento_caja where reverso_de = v_entB.id;
  assert v_cnt = 1, format('un movimiento debe tener a lo más un reverso, hay %s', v_cnt);

  -- No se reversa un reverso.
  v_fallo := false;
  begin
    perform public.cancelar_movimiento_caja(v_rev.id);
  exception when raise_exception then v_fallo := true; end;
  assert v_fallo, 'FUGA: se pudo cancelar un movimiento que ya es una cancelación';

  -- (§6.2 aislamiento) el Tenant A ve sus movimientos; ninguno del B.
  select count(*) into v_cnt from public.movimiento_caja where tenant_id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';
  assert v_cnt = 0, format('FUGA: Tenant A vio %s movimiento(s) de caja del Tenant B', v_cnt);
end $$;

-- ---- (§6.11 dueño del turno) el ROL no basta: un cajero NO puede tocar el
-- turno de OTRO cajero; el dueño-admin SÍ ------------------------------------
-- Endurecimiento previo al merge. Antes, el gate era solo "¿tienes rol de
-- caja?", así que cualquier cajero del tenant podía meter/sacar dinero del
-- turno abierto por otro — y el corte lo firma quien abrió. Ahora los dos RPC
-- exigen además que el turno sea tuyo (o ser dueño-admin), igual que
-- cerrar_turno(). Cajero B (000c) tiene el MISMO rol que A: lo único que los
-- distingue aquí es de quién es el turno.
--
-- Efecto NETO CERO a propósito: el positivo del dueño-admin registra una
-- entrada y la cancela enseguida, así §6.4 sigue cerrando en 68000 con los
-- mismos snapshots (20000 / 5000).
do $$
declare
  v_turno_id  uuid;
  v_entA_id   uuid;
  v_mov_dueno public.movimiento_caja;
  v_cnt_antes int;
  v_cnt_desp  int;
  v_fallo     boolean := false;
begin
  select id into v_turno_id from public.turno
   where tenant_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa' and estado = 'abierto';
  -- La entrada A sigue SIN cancelar (a B la cancelamos arriba) → es la víctima
  -- válida para el intento de cancelación ajena.
  select id into v_entA_id from public.movimiento_caja
   where idempotencia = 'd1300000-0000-0000-0000-0000000000a1';
  select count(*) into v_cnt_antes from public.movimiento_caja where turno_id = v_turno_id;

  -- ---- CAJERO B (000c): mismo rol que A, turno ajeno → NO puede -------------
  perform set_config('request.jwt.claims', '{"role":"authenticated","sub":"00000000-0000-0000-0000-00000000000c","app_metadata":{"tenant_id":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa"}}', true);

  begin
    perform public.registrar_movimiento_caja(v_turno_id, 'entrada', 9900, 'caja ajena');
    raise exception 'FUGA: el cajero B pudo registrar una ENTRADA en el turno del cajero A';
  exception when insufficient_privilege then v_fallo := true; end;
  assert v_fallo, 'la entrada del cajero B en turno ajeno debió tronar';

  v_fallo := false;
  begin
    perform public.registrar_movimiento_caja(v_turno_id, 'salida', 9900, 'caja ajena');
    raise exception 'FUGA: el cajero B pudo registrar una SALIDA en el turno del cajero A';
  exception when insufficient_privilege then v_fallo := true; end;
  assert v_fallo, 'la salida del cajero B en turno ajeno debió tronar';

  v_fallo := false;
  begin
    perform public.cancelar_movimiento_caja(v_entA_id);
    raise exception 'FUGA: el cajero B pudo CANCELAR un movimiento del turno del cajero A';
  exception when insufficient_privilege then v_fallo := true; end;
  assert v_fallo, 'la cancelación del cajero B en turno ajeno debió tronar';

  -- Nada se creó ni se anuló con los tres intentos rechazados.
  select count(*) into v_cnt_desp from public.movimiento_caja where turno_id = v_turno_id;
  assert v_cnt_desp = v_cnt_antes,
    format('los intentos del cajero B no debieron crear nada (antes %s, después %s)', v_cnt_antes, v_cnt_desp);
  assert not exists (select 1 from public.movimiento_caja where reverso_de = v_entA_id),
    'FUGA: el cajero B alcanzó a dejar un reverso sobre la entrada A';

  -- ---- DUEÑO-ADMIN (00da): turno ajeno también, pero SÍ puede ---------------
  -- Necesita poder corregir la caja de un cajero ausente (mismo criterio con el
  -- que cerrar_turno() lo deja cerrar turnos que no abrió).
  perform set_config('request.jwt.claims', '{"role":"authenticated","sub":"00000000-0000-0000-0000-0000000000da","app_metadata":{"tenant_id":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa"}}', true);

  select * from public.registrar_movimiento_caja(v_turno_id, 'entrada', 7700, 'ajuste del dueño') into v_mov_dueno;
  assert v_mov_dueno.tipo = 'entrada' and v_mov_dueno.monto = 7700,
    'el dueño-admin debió poder registrar en el turno de otro cajero';

  -- Y cancelarlo (prueba el mismo gate en cancelar_movimiento_caja) — con esto
  -- el efecto neto de este bloque vuelve a CERO y §6.4 no se mueve.
  perform public.cancelar_movimiento_caja(v_mov_dueno.id);
  assert exists (select 1 from public.movimiento_caja where reverso_de = v_mov_dueno.id),
    'el dueño-admin debió poder cancelar en el turno de otro cajero';

  -- Regresar al CAJERO A (dueño del turno) para el cierre de §6.4.
  perform set_config('request.jwt.claims', '{"role":"authenticated","sub":"00000000-0000-0000-0000-00000000000a","app_metadata":{"tenant_id":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa"}}', true);
end $$;

-- ---- (§6.4 suma/resta) el corte suma entradas y resta salidas ---------------
-- Cierra el turno compartido. Esperado = fondo 50000 + venta efectivo 3000
-- + entrada A 20000 − salida 5000 + entrada B 1000 − reverso B 1000 = 68000.
-- Snapshots congelados: total_entradas_caja = 20000 (neta), total_salidas_caja = 5000.
do $$
declare v_turno_id uuid; v_cerrado public.turno;
begin
  select id into v_turno_id from public.turno
   where tenant_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa' and estado = 'abierto';

  select * from public.cerrar_turno(v_turno_id, 68000) into v_cerrado;

  assert v_cerrado.efectivo_esperado = 68000,
    format('CORTE §13: esperado 50000 + 3000 efectivo + 20000 entrada − 5000 salida (B anulada) = 68000, fue %s', v_cerrado.efectivo_esperado);
  assert v_cerrado.total_entradas_caja = 20000,
    format('total_entradas_caja (neta de reversos) debió congelar 20000, fue %s', v_cerrado.total_entradas_caja);
  assert v_cerrado.total_salidas_caja = 5000,
    format('total_salidas_caja debió congelar 5000, fue %s', v_cerrado.total_salidas_caja);
  assert v_cerrado.diferencia = 0, format('diferencia debió ser 0 (conteo=esperado), fue %s', v_cerrado.diferencia);
  -- El efectivo físico de ventas del corte no cambió (3000).
  assert (v_cerrado.totales_forma_pago ->> 'efectivo')::integer = 3000,
    format('ventas efectivo del corte debió ser 3000, fue %s', v_cerrado.totales_forma_pago ->> 'efectivo');
end $$;

-- ---- (§6.9 turno cerrado intocable) registrar/cancelar contra el turno ya
-- cerrado TRUENA (no se reabre un corte congelado) ---------------------------
do $$
declare
  v_turno_id uuid;
  v_entA_id  uuid;
  v_cnt_antes int;
  v_cnt_desp  int;
  v_fallo    boolean := false;
begin
  -- El turno compartido es el ÚNICO con movimientos de caja.
  select turno_id into v_turno_id from public.movimiento_caja limit 1;
  select id into v_entA_id from public.movimiento_caja where idempotencia = 'd1300000-0000-0000-0000-0000000000a1';
  select count(*) into v_cnt_antes from public.movimiento_caja where turno_id = v_turno_id;

  begin
    perform public.registrar_movimiento_caja(v_turno_id, 'entrada', 100, null);
    raise exception 'FUGA: se pudo registrar un movimiento contra un turno CERRADO';
  exception when raise_exception then v_fallo := true; end;
  assert v_fallo, 'registrar contra un turno cerrado debió tronar';

  -- Cancelar la entrada A (que no está anulada) contra el turno cerrado → truena.
  v_fallo := false;
  begin
    perform public.cancelar_movimiento_caja(v_entA_id);
  exception when raise_exception then v_fallo := true; end;
  assert v_fallo, 'cancelar un movimiento de un turno cerrado debió tronar';

  select count(*) into v_cnt_desp from public.movimiento_caja where turno_id = v_turno_id;
  assert v_cnt_desp = v_cnt_antes,
    format('un turno cerrado es intocable: no debió crecer el conteo (antes %s, después %s)', v_cnt_antes, v_cnt_desp);
end $$;

-- ---- (§6.10 no rompe lo viejo) un turno SIN movimientos de caja cierra igual
-- que antes, con las dos columnas nuevas en 0. Producto '7500000000006' ($100).
-- Esperado = fondo 40000 + efectivo 10000 = 50000 (la tarjeta 10000 no es efectivo).
do $$
declare v_turno public.turno; v_prod uuid; v_cerrado public.turno;
begin
  select id into v_prod from public.producto
   where tenant_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa' and codigo_barras = '7500000000006';

  select * from public.abrir_turno(40000) into v_turno;

  perform public.crear_venta(null,
    jsonb_build_array(jsonb_build_object('producto_id', v_prod, 'cantidad', 1)),
    jsonb_build_array(jsonb_build_object('forma', 'efectivo', 'monto', 10000, 'recibido', 10000)),
    'd1300000-0000-0000-0000-000000000051'::uuid);
  perform public.crear_venta(null,
    jsonb_build_array(jsonb_build_object('producto_id', v_prod, 'cantidad', 1)),
    jsonb_build_array(jsonb_build_object('forma', 'tarjeta', 'monto', 10000)),
    'd1300000-0000-0000-0000-000000000052'::uuid);

  select * from public.cerrar_turno(v_turno.id, 50000) into v_cerrado;

  assert v_cerrado.efectivo_esperado = 50000,
    format('sin movimientos de caja el corte no cambia: esperado 40000 + 10000 = 50000, fue %s', v_cerrado.efectivo_esperado);
  assert coalesce(v_cerrado.total_entradas_caja, -1) = 0,
    format('sin entradas, total_entradas_caja debió ser 0, fue %s', v_cerrado.total_entradas_caja);
  assert coalesce(v_cerrado.total_salidas_caja, -1) = 0,
    format('sin salidas, total_salidas_caja debió ser 0, fue %s', v_cerrado.total_salidas_caja);
  assert v_cerrado.diferencia = 0, format('diferencia debió ser 0, fue %s', v_cerrado.diferencia);
  assert (v_cerrado.totales_forma_pago ->> 'efectivo')::integer = 10000,
    format('ventas efectivo debió ser 10000, fue %s', v_cerrado.totales_forma_pago ->> 'efectivo');
  assert (v_cerrado.totales_forma_pago ->> 'tarjeta')::integer = 10000,
    format('ventas tarjeta debió ser 10000, fue %s', v_cerrado.totales_forma_pago ->> 'tarjeta');
end $$;

-- ============================================================================
-- Sprint 14 (Parte A) — Producto común ("Varios"). El candado del dinero:
-- "generico":true acepta descripcion/precio_unitario/cantidad del CLIENTE
-- (única excepción documentada a "el precio siempre sale del catálogo"),
-- sin inventario. registrar_devolucion() debe tolerar producto_id null (el
-- bug real de §A.3: antes del fix, el insert de movimiento_inventario truena
-- porque esa columna es NOT NULL). Seguimos como DUEÑO-ADMIN de Tienda A
-- (se re-fija explícito, no se asume el estado que dejó Sprint 13 arriba).
-- ============================================================================
reset role;
select set_config(
  'request.jwt.claims',
  '{"role":"authenticated","sub":"00000000-0000-0000-0000-0000000000da","app_metadata":{"tenant_id":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa"}}',
  true
);
set local role authenticated;

-- ---- (1) Línea genérica: se inserta con el precio que mandó el CLIENTE -----
-- (única excepción al candado — está acotada a "generico":true + topes).
-- Sin producto_id, sin costo (no hay catálogo), nivel_precio 'normal' fijo.
do $$
declare
  v_venta public.venta;
  v_l     public.venta_linea%rowtype;
begin
  select * from public.crear_venta(
    null,
    jsonb_build_array(jsonb_build_object('generico', true, 'descripcion', 'Chicle suelto', 'precio_unitario', 500, 'cantidad', 3)),
    jsonb_build_array(jsonb_build_object('forma', 'efectivo', 'monto', 1500, 'recibido', 1500)),
    'd1400000-0000-0000-0000-000000000001'::uuid
  ) into v_venta;
  assert v_venta.total = 1500, format('3 x 500 debió cobrar 1500, cobró %s', v_venta.total);

  select * into v_l from public._t_venta_linea where venta_id = v_venta.id;
  assert v_l.producto_id is null, 'FUGA: una línea genérica no debió llevar producto_id';
  assert v_l.costo_unitario is null, 'una línea genérica no tiene costo (no hay catálogo que consultar)';
  assert v_l.nombre = 'Chicle suelto', format('nombre debió ser la descripción libre, fue "%s"', v_l.nombre);
  assert v_l.precio_unitario = 500, format('precio_unitario debió ser el que mandó el cliente (500), fue %s', v_l.precio_unitario);
  assert v_l.importe = 1500, format('importe debió ser 3 x 500 = 1500, fue %s', v_l.importe);
  assert v_l.nivel_precio = 'normal', format('nivel_precio de una línea genérica debe quedar "normal", fue "%s"', v_l.nivel_precio);
end $$;

-- ---- (2) Validaciones: cada caso TRUENA, ninguno cae en silencio -----------
do $$
declare v_fallo boolean;
begin
  -- precio_unitario <= 0
  v_fallo := false;
  begin
    perform public.crear_venta(
      null,
      jsonb_build_array(jsonb_build_object('generico', true, 'descripcion', 'x', 'precio_unitario', 0, 'cantidad', 1)),
      jsonb_build_array(jsonb_build_object('forma', 'efectivo', 'monto', 1, 'recibido', 1)),
      'd1400000-0000-0000-0000-000000000010'::uuid);
  exception when raise_exception then v_fallo := true;
  end;
  assert v_fallo, 'FUGA: crear_venta aceptó precio_unitario <= 0 en una línea genérica';

  -- cantidad <= 0
  v_fallo := false;
  begin
    perform public.crear_venta(
      null,
      jsonb_build_array(jsonb_build_object('generico', true, 'descripcion', 'x', 'precio_unitario', 100, 'cantidad', 0)),
      jsonb_build_array(jsonb_build_object('forma', 'efectivo', 'monto', 1, 'recibido', 1)),
      'd1400000-0000-0000-0000-000000000011'::uuid);
  exception when raise_exception then v_fallo := true;
  end;
  assert v_fallo, 'FUGA: crear_venta aceptó cantidad <= 0 en una línea genérica';

  -- descripción vacía (solo espacios)
  v_fallo := false;
  begin
    perform public.crear_venta(
      null,
      jsonb_build_array(jsonb_build_object('generico', true, 'descripcion', '   ', 'precio_unitario', 100, 'cantidad', 1)),
      jsonb_build_array(jsonb_build_object('forma', 'efectivo', 'monto', 100, 'recibido', 100)),
      'd1400000-0000-0000-0000-000000000012'::uuid);
  exception when raise_exception then v_fallo := true;
  end;
  assert v_fallo, 'FUGA: crear_venta aceptó una descripción vacía en una línea genérica';

  -- descripción > 60 caracteres
  v_fallo := false;
  begin
    perform public.crear_venta(
      null,
      jsonb_build_array(jsonb_build_object('generico', true, 'descripcion', repeat('x', 61), 'precio_unitario', 100, 'cantidad', 1)),
      jsonb_build_array(jsonb_build_object('forma', 'efectivo', 'monto', 100, 'recibido', 100)),
      'd1400000-0000-0000-0000-000000000013'::uuid);
  exception when raise_exception then v_fallo := true;
  end;
  assert v_fallo, 'FUGA: crear_venta aceptó una descripción de más de 60 caracteres';

  -- cantidad con decimales (decisión de alcance de este sprint: sin
  -- "vendido_por" que decida, una línea genérica es siempre por pieza entera —
  -- necesario para que la devolución de abajo no choque con el chequeo de
  -- "vendido por unidad, sin decimales" que aplica cuando vendido_por es null).
  v_fallo := false;
  begin
    perform public.crear_venta(
      null,
      jsonb_build_array(jsonb_build_object('generico', true, 'descripcion', 'x', 'precio_unitario', 100, 'cantidad', 1.5)),
      jsonb_build_array(jsonb_build_object('forma', 'efectivo', 'monto', 150, 'recibido', 150)),
      'd1400000-0000-0000-0000-000000000014'::uuid);
  exception when raise_exception then v_fallo := true;
  end;
  assert v_fallo, 'FUGA: crear_venta aceptó una cantidad con decimales en una línea genérica';
end $$;

-- ---- (3) Tope anti-typo: precio_unitario > $999,999.00 TRUENA --------------
do $$
declare v_fallo boolean := false;
begin
  begin
    perform public.crear_venta(
      null,
      jsonb_build_array(jsonb_build_object('generico', true, 'descripcion', 'x', 'precio_unitario', 99999901, 'cantidad', 1)),
      jsonb_build_array(jsonb_build_object('forma', 'efectivo', 'monto', 99999901, 'recibido', 99999901)),
      'd1400000-0000-0000-0000-000000000020'::uuid);
  exception when raise_exception then v_fallo := true;
  end;
  assert v_fallo, 'FUGA: crear_venta aceptó un precio_unitario por encima del tope anti-typo ($999,999.00)';
end $$;

-- ---- (4) Sin inventario: no genera movimiento_inventario ni toca existencia
-- Producto de control con existencia conocida — la línea genérica no debe
-- moverla en absoluto (a diferencia de una línea de catálogo).
do $$
declare
  v_prod   uuid;
  v_exist0 numeric;
  v_exist1 numeric;
  v_venta  public.venta;
  v_movs   int;
begin
  select id, existencia into v_prod, v_exist0 from public.producto
   where tenant_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa' and codigo_barras = '7500000000006';

  select * from public.crear_venta(
    null,
    jsonb_build_array(jsonb_build_object('generico', true, 'descripcion', 'Dulce suelto', 'precio_unitario', 200, 'cantidad', 2)),
    jsonb_build_array(jsonb_build_object('forma', 'efectivo', 'monto', 400, 'recibido', 400)),
    'd1400000-0000-0000-0000-000000000030'::uuid
  ) into v_venta;

  select existencia into v_exist1 from public.producto where id = v_prod;
  assert v_exist1 = v_exist0, format('una línea genérica no debió tocar la existencia de NINGÚN producto (era %s, quedó %s)', v_exist0, v_exist1);

  select count(*) into v_movs from public.movimiento_inventario where venta_id = v_venta.id;
  assert v_movs = 0, format('una venta con SOLO línea genérica no debió generar movimiento_inventario, generó %s', v_movs);
end $$;

-- ---- (5) Reportes: NO se prueba aquí con SQL (reportePeriodo es agregación
-- TS, no una vista/RPC) — se verificó por lectura de código que
-- src/lib/reportes/actions.ts YA trata producto_id/costo_unitario null como
-- "sin costo" (cae en lineasSinCosto, nunca infla la ganancia a 100%) sin
-- cambios, y se confirma con el camino feliz en navegador (venta con línea
-- genérica → /reportes → aparece en "sin costo").

-- ---- (6) Devolución de una línea de producto común: NO truena, reembolsa
-- el monto correcto, y NO toca producto/movimiento_inventario (el bug real
-- de §A.3 — repetir este caso sin el fix de arriba tronaba con "null value
-- in column producto_id of relation movimiento_inventario violates not-null
-- constraint", confirmado al escribir el fix antes de esta prueba).
do $$
declare
  v_venta public.venta;
  v_vl    uuid;
  v_dev   public.devolucion;
  v_movs  int;
  v_pu    integer;
  v_pid   uuid;
begin
  select * from public.crear_venta(
    null,
    jsonb_build_array(jsonb_build_object('generico', true, 'descripcion', 'Golosina', 'precio_unitario', 700, 'cantidad', 1)),
    jsonb_build_array(jsonb_build_object('forma', 'efectivo', 'monto', 700, 'recibido', 700)),
    'd1400000-0000-0000-0000-000000000040'::uuid
  ) into v_venta;
  select id into v_vl from public.venta_linea where venta_id = v_venta.id;

  select * from public.registrar_devolucion(
    v_venta.id,
    jsonb_build_array(jsonb_build_object('venta_linea_id', v_vl, 'cantidad', 1)),
    'cliente se arrepintió'
  ) into v_dev;
  assert v_dev.total = 700, format('reembolso de la línea genérica debió ser 700, fue %s', v_dev.total);

  select producto_id, precio_unitario into v_pid, v_pu from public.devolucion_linea where devolucion_id = v_dev.id;
  assert v_pid is null, 'FUGA: devolucion_linea de una línea genérica no debió llevar producto_id';
  assert v_pu = 700, format('devolucion_linea.precio_unitario debió congelar 700, fue %s', v_pu);

  select count(*) into v_movs from public.movimiento_inventario where venta_id = v_venta.id;
  assert v_movs = 0, format('devolver una línea genérica no debió generar movimiento_inventario, generó %s', v_movs);

  -- Devolver TODO lo pendiente cancela la venta (mismo comportamiento que catálogo).
  assert (select estado from public.venta where id = v_venta.id) = 'cancelada',
    'devolver el 100% de una venta de solo línea genérica debió cancelarla';
end $$;

-- ---- (7) No rompe lo viejo: una venta/devolución de CATÁLOGO (sin
-- "generico") se comporta idéntico a antes — existencia baja y vuelve a
-- subir por la cantidad exacta, movimiento_inventario sí se genera.
do $$
declare
  v_prod   uuid;
  v_exist0 numeric;
  v_exist1 numeric;
  v_exist2 numeric;
  v_venta  public.venta;
  v_vl     uuid;
  v_movs   int;
begin
  select id, existencia into v_prod, v_exist0 from public.producto
   where tenant_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa' and codigo_barras = '7500000000006';

  select * from public.crear_venta(
    null,
    jsonb_build_array(jsonb_build_object('producto_id', v_prod, 'cantidad', 1)),
    jsonb_build_array(jsonb_build_object('forma', 'efectivo', 'monto', 10000, 'recibido', 10000)),
    'd1400000-0000-0000-0000-000000000050'::uuid
  ) into v_venta;
  select id into v_vl from public.venta_linea where venta_id = v_venta.id;

  select existencia into v_exist1 from public.producto where id = v_prod;
  assert v_exist1 = v_exist0 - 1, format('venta de catálogo debió bajar la existencia en 1 (de %s a %s), quedó %s', v_exist0, v_exist0 - 1, v_exist1);

  perform public.registrar_devolucion(
    v_venta.id,
    jsonb_build_array(jsonb_build_object('venta_linea_id', v_vl, 'cantidad', 1)));

  select existencia into v_exist2 from public.producto where id = v_prod;
  assert v_exist2 = v_exist0, format('devolver una línea de catálogo debió regresar la existencia a %s, quedó %s', v_exist0, v_exist2);

  select count(*) into v_movs from public.movimiento_inventario
   where venta_id = v_venta.id and tipo = 'devolucion';
  assert v_movs = 1, format('devolver una línea de catálogo SÍ debe generar movimiento_inventario, generó %s', v_movs);
end $$;

-- ============================================================================
-- Sprint 20 (Parte A) — PIN local + idempotencia de turno/movimiento de caja.
-- El candado del dinero NO se toca: toda escritura sigue pasando por las
-- mismas RPC SECURITY DEFINER de siempre; lo nuevo aquí es (1) que
-- perfil.pin_revocado_en queda fuera del self-edit normal (candado de
-- columna, mismo patrón que producto.existencia) y solo se mueve por RPC, y
-- (2) que abrir_turno()/cerrar_turno()/registrar_movimiento_caja() aceptan
-- una clave de reintento + hora real, para poder encolarse offline sin
-- duplicar ni perder la hora real del evento (ver
-- docs/03-tecnico/Arquitectura_Offline_Local_First.md §5.1 y Sprint_20_
-- Offline_Local_First.md §A.3).
--
-- Fixture mínimo: un perfil de Tenant B (no existía ninguno) para probar que
-- revocar_pin_local() no cruza tenants.
-- ============================================================================
reset role; -- de vuelta a owner: insertar en auth.users exige ese privilegio
insert into auth.users (id) values ('00000000-0000-0000-0000-0000000000eb') on conflict do nothing;
insert into public.perfil (id, tenant_id, nombre) values
  ('00000000-0000-0000-0000-0000000000eb', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'Usuario B')
on conflict do nothing;

-- ---- (A) Como CAJERO A: no puede revocar, ni saltarse el candado de columna
reset role;
select set_config(
  'request.jwt.claims',
  '{"role":"authenticated","sub":"00000000-0000-0000-0000-00000000000a","app_metadata":{"tenant_id":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa"}}',
  true
);
set local role authenticated;

do $$
declare v_fallo boolean := false;
begin
  -- Un cajero (sin dueno_admin) no puede revocar PIN de nadie, ni el propio.
  begin
    perform public.revocar_pin_local('00000000-0000-0000-0000-00000000000a');
  exception when insufficient_privilege then v_fallo := true; end;
  assert v_fallo, 'FUGA: un cajero pudo revocar un PIN local (revocar_pin_local debe ser solo dueño-admin)';

  -- Candado de columna (mismo patrón que producto.existencia, AGENTS.md):
  -- perfil_update_own deja el RENGLÓN (id = auth.uid()), pero pin_revocado_en
  -- quedó fuera de la lista de columnas re-otorgadas — un cajero no puede
  -- auto-revertirse una revocación por PostgREST directo.
  v_fallo := false;
  begin
    update public.perfil set pin_revocado_en = now() where id = auth.uid();
  exception when insufficient_privilege then v_fallo := true; end;
  assert v_fallo, 'FUGA: un cajero pudo escribir perfil.pin_revocado_en directo (candado de columna roto)';

  -- El resto del self-edit normal (nombre) sigue funcionando: candar la
  -- columna nueva no debió romper lo que ya existía.
  update public.perfil set nombre = nombre where id = auth.uid();
end $$;

-- ---- (B) Como DUEÑO-ADMIN A: sí puede revocar, nunca cruzando de tenant ----
reset role;
select set_config(
  'request.jwt.claims',
  '{"role":"authenticated","sub":"00000000-0000-0000-0000-0000000000da","app_metadata":{"tenant_id":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa"}}',
  true
);
set local role authenticated;

do $$
declare v_fallo boolean := false; v_revocado_en timestamptz;
begin
  perform public.revocar_pin_local('00000000-0000-0000-0000-00000000000a');
  select pin_revocado_en into v_revocado_en from public.perfil where id = '00000000-0000-0000-0000-00000000000a';
  assert v_revocado_en is not null, 'revocar_pin_local() debió marcar pin_revocado_en del cajero A';

  -- Cruzar de tenant (usuario real de B) debe tronar como "no encontrado" —
  -- NUNCA revocar/filtrar nada fuera del propio tenant.
  begin
    perform public.revocar_pin_local('00000000-0000-0000-0000-0000000000eb');
  exception when raise_exception then v_fallo := true; end;
  assert v_fallo, 'FUGA: el dueño-admin de Tienda A pudo revocar el PIN de un usuario de Tienda B';
end $$;

-- ---- (C) Como CAJERO A de nuevo: limpia su propia revocación --------------
reset role;
select set_config(
  'request.jwt.claims',
  '{"role":"authenticated","sub":"00000000-0000-0000-0000-00000000000a","app_metadata":{"tenant_id":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa"}}',
  true
);
set local role authenticated;

do $$
declare v_revocado_en timestamptz;
begin
  perform public.limpiar_revocacion_pin_propio();
  select pin_revocado_en into v_revocado_en from public.perfil where id = auth.uid();
  assert v_revocado_en is null, 'limpiar_revocacion_pin_propio() debió dejar pin_revocado_en en null tras establecer un PIN nuevo';
end $$;

-- ---- (D) abrir_turno()/cerrar_turno(): idempotencia + hora real -----------
-- Mismo cajero A, sin turno abierto (el último de la sección de movimientos
-- de caja, §6.10, ya cerró). Un reintento con la MISMA clave de idempotencia
-- debe regresar el turno tal cual (nunca chocar contra su propio resultado
-- anterior); un intento genuinamente distinto sigue respetando "un solo
-- turno abierto"/"no se reabre un turno cerrado".
do $$
declare
  v_idem_apertura uuid := gen_random_uuid();
  v_creado_en     timestamptz := now() - interval '3 days';
  v_turno1        public.turno;
  v_turno2        public.turno;
  v_fallo         boolean := false;
begin
  select * from public.abrir_turno(50000, v_idem_apertura, v_creado_en) into v_turno1;
  assert v_turno1.estado = 'abierto', 'abrir_turno() debió regresar estado abierto';
  assert v_turno1.apertura = v_creado_en,
    format('apertura debió respetar _creado_en (turno abierto offline), esperado %s, fue %s', v_creado_en, v_turno1.apertura);

  -- Reintento idempotente: MISMA clave -> el MISMO turno, sin tronar "ya hay
  -- un turno abierto" (que sería justo el que este mismo reintento ya creó).
  select * from public.abrir_turno(50000, v_idem_apertura, v_creado_en) into v_turno2;
  assert v_turno2.id = v_turno1.id,
    'un reintento de abrir_turno() con la MISMA idempotencia debió regresar el MISMO turno, no chocar ni crear otro';

  -- Un intento GENUINAMENTE distinto (otra clave) sigue respetando el
  -- candado de un-solo-turno-abierto — la idempotencia no lo debilita.
  begin
    perform public.abrir_turno(30000, gen_random_uuid());
  exception when others then v_fallo := true; end;
  assert v_fallo, 'FUGA: abrir_turno() con una clave DISTINTA pudo abrir un segundo turno mientras había uno abierto';

  -- Cerrar con clave + hora real: cierre respeta _cerrado_en, y un reintento
  -- con la MISMA clave regresa el mismo turno cerrado sin tronar "ya está
  -- cerrado". Sin ventas de por medio: esperado = fondo_inicial.
  declare
    v_idem_cierre uuid := gen_random_uuid();
    v_cerrado_en  timestamptz := v_creado_en + interval '10 hours';
    v_cerrado1    public.turno;
    v_cerrado2    public.turno;
  begin
    select * from public.cerrar_turno(v_turno1.id, 50000, v_idem_cierre, v_cerrado_en) into v_cerrado1;
    assert v_cerrado1.estado = 'cerrado', 'cerrar_turno() debió dejar el turno cerrado';
    assert v_cerrado1.cierre = v_cerrado_en,
      format('cierre debió respetar _cerrado_en (turno cerrado offline), esperado %s, fue %s', v_cerrado_en, v_cerrado1.cierre);
    assert v_cerrado1.efectivo_esperado = 50000,
      format('sin ventas, efectivo_esperado debió ser el fondo (50000), fue %s', v_cerrado1.efectivo_esperado);

    select * from public.cerrar_turno(v_turno1.id, 50000, v_idem_cierre, v_cerrado_en) into v_cerrado2;
    assert v_cerrado2.cierre = v_cerrado1.cierre,
      'un reintento de cerrar_turno() con la MISMA idempotencia de cierre debió regresar el MISMO resultado, sin tronar "ya está cerrado"';

    v_fallo := false;
    begin
      perform public.cerrar_turno(v_turno1.id, 50000, gen_random_uuid());
    exception when others then v_fallo := true; end;
    assert v_fallo, 'FUGA: cerrar_turno() con una clave DISTINTA pudo volver a cerrar un turno ya cerrado';
  end;
end $$;

-- ---- (E) registrar_movimiento_caja(): respeta _creado_en también ----------
do $$
declare
  v_turno    public.turno;
  v_creado_en timestamptz := now() - interval '2 days';
  v_mov      public.movimiento_caja;
begin
  select * from public.abrir_turno(20000, gen_random_uuid()) into v_turno;
  select * from public.registrar_movimiento_caja(v_turno.id, 'entrada', 5000, 'reposición', gen_random_uuid(), v_creado_en) into v_mov;
  assert v_mov.created_at = v_creado_en,
    format('registrar_movimiento_caja() debió respetar _creado_en (offline), esperado %s, fue %s', v_creado_en, v_mov.created_at);

  -- Deja el turno cerrado (limpio para las secciones de más abajo).
  perform public.cerrar_turno(v_turno.id, 25000, gen_random_uuid());
end $$;

-- ============================================================================
-- Auditoría 9-dic-2026 (A1 + A2) — el dinero va al turno del CAJÓN, no al de
-- quien opera, y lo que llega después del corte se marca en vez de perderse
-- (20261209000001_turno_del_cajon.sql).
--
-- Antes, todas estas pruebas usaban al MISMO usuario para abrir el turno y
-- para devolver/abonar, por eso nunca vieron el hueco. Aquí el cajero A abre
-- y el DUEÑO-ADMIN A opera dentro de su turno.
-- ============================================================================
reset role; -- owner: fixture de cliente con límite para (F) y (H)
insert into public.cliente (id, tenant_id, nombre, limite_credito, activo) values
  ('ffffffff-ffff-ffff-ffff-ffffffffff21', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Cajón Abono', null,  true),
  ('ffffffff-ffff-ffff-ffff-ffffffffff22', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Tope Reverso', 10000, true);

-- ---- (F) A1: cajero abre, el DUEÑO devuelve / cobra / abona / revierte ----
-- Paso 1 (cajero A): abre turno (fondo 10000), vende 2 piezas de "Devolución
-- test" ($100 c/u) en efectivo, y una venta a crédito de 5000 a "Cajón Abono"
-- (para que el dueño tenga algo que cobrarle).
select set_config(
  'request.jwt.claims',
  '{"role":"authenticated","sub":"00000000-0000-0000-0000-00000000000a","app_metadata":{"tenant_id":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa"}}',
  true
);
set local role authenticated;

create temporary table if not exists _cajon (clave text primary key, id uuid);
reset role;
grant all on _cajon to authenticated;
set local role authenticated;

do $$
declare
  v_turno public.turno;
  v_prod  uuid;
  v_venta public.venta;
begin
  select id into v_prod from public.producto
   where tenant_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa' and codigo_barras = '7500000000006';

  select * from public.abrir_turno(10000, gen_random_uuid()) into v_turno;
  insert into _cajon values ('turno', v_turno.id);

  select * from public.crear_venta(
    null,
    jsonb_build_array(jsonb_build_object('producto_id', v_prod, 'cantidad', 2)),
    jsonb_build_array(jsonb_build_object('forma', 'efectivo', 'monto', 20000, 'recibido', 20000))
  ) into v_venta;
  insert into _cajon values ('venta_cajero', v_venta.id);

  select * from public.crear_venta(
    null,
    jsonb_build_array(jsonb_build_object('producto_id', v_prod, 'cantidad', 1)),
    jsonb_build_array(jsonb_build_object('forma', 'credito', 'monto', 10000)),
    null, null, 'ffffffff-ffff-ffff-ffff-ffffffffff21'::uuid, false
  ) into v_venta;
end $$;

-- Paso 2 (DUEÑO-ADMIN A, mismo turno del cajero abierto).
reset role;
select set_config(
  'request.jwt.claims',
  '{"role":"authenticated","sub":"00000000-0000-0000-0000-0000000000da","app_metadata":{"tenant_id":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa"}}',
  true
);
set local role authenticated;

do $$
declare
  v_turno_id uuid := (select id from _cajon where clave = 'turno');
  v_venta_id uuid := (select id from _cajon where clave = 'venta_cajero');
  v_vl_id    uuid;
  v_prod     uuid;
  v_dev      public.devolucion;
  v_venta    public.venta;
  v_abono    public.movimiento_cuenta;
  v_rev      public.movimiento_cuenta;
  v_abono2   public.movimiento_cuenta;
begin
  select id into v_vl_id from public.venta_linea where venta_id = v_venta_id;
  select id into v_prod from public.producto
   where tenant_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa' and codigo_barras = '7500000000006';

  -- Devolución de 1 pieza ($100) hecha por el dueño → turno del CAJERO.
  select * from public.registrar_devolucion(
    v_venta_id, jsonb_build_array(jsonb_build_object('venta_linea_id', v_vl_id, 'cantidad', 1)),
    'prueba A1', gen_random_uuid()
  ) into v_dev;
  assert v_dev.turno_id = v_turno_id,
    format('A1: la devolución del dueño debió ir al turno abierto del cajero (%s), fue %s', v_turno_id, v_dev.turno_id);
  assert v_dev.usuario_id = '00000000-0000-0000-0000-0000000000da',
    'A1: la devolución debe seguir registrando QUIÉN la hizo (el dueño)';

  -- Venta en efectivo cobrada por el dueño → turno del cajero, cajero_id = dueño.
  select * from public.crear_venta(
    null,
    jsonb_build_array(jsonb_build_object('producto_id', v_prod, 'cantidad', 1)),
    jsonb_build_array(jsonb_build_object('forma', 'efectivo', 'monto', 10000, 'recibido', 10000))
  ) into v_venta;
  assert v_venta.turno_id = v_turno_id,
    format('A1: la venta del dueño debió ir al turno abierto del cajero (%s), fue %s', v_turno_id, v_venta.turno_id);
  assert v_venta.cajero_id = '00000000-0000-0000-0000-0000000000da' and not v_venta.fuera_de_corte,
    'A1: la venta del dueño registra al dueño como quien cobró y NO está fuera de corte';

  -- Abono en efectivo recibido por el dueño (3000) → turno del cajero.
  select * from public.registrar_abono(
    'ffffffff-ffff-ffff-ffff-ffffffffff21', 3000, 'efectivo', null, gen_random_uuid()
  ) into v_abono;
  assert v_abono.turno_id = v_turno_id,
    format('A1: el abono que recibe el dueño debió ir al turno abierto del cajero (%s), fue %s', v_turno_id, v_abono.turno_id);

  -- El dueño revierte ese abono → el reverso también resta en el turno del cajero.
  select * from public.revertir_abono(v_abono.id) into v_rev;
  assert v_rev.turno_id = v_turno_id,
    format('A1: el reverso de abono del dueño debió ir al turno abierto del cajero (%s), fue %s', v_turno_id, v_rev.turno_id);

  -- Segundo abono en efectivo (2000) que se queda.
  select * from public.registrar_abono(
    'ffffffff-ffff-ffff-ffff-ffffffffff21', 2000, 'efectivo', null, gen_random_uuid()
  ) into v_abono2;
  assert v_abono2.turno_id = v_turno_id, 'A1: el segundo abono del dueño debió ir al turno del cajero';
end $$;

-- Paso 3 (cajero A) cierra su turno. Cajón físico:
--   fondo 10000 + venta cajero 20000 + venta dueño 10000 + abono 3000
--   − reverso 3000 + abono 2000 − devolución 10000 = 32000.
-- El cajero cuenta 32000 → diferencia 0. Antes de este arreglo el servidor
-- esperaba 10000 + 20000 = 30000 (nada de lo del dueño) → diferencia falsa.
reset role;
select set_config(
  'request.jwt.claims',
  '{"role":"authenticated","sub":"00000000-0000-0000-0000-00000000000a","app_metadata":{"tenant_id":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa"}}',
  true
);
set local role authenticated;

do $$
declare v_cerrado public.turno;
begin
  select * from public.cerrar_turno((select id from _cajon where clave = 'turno'), 32000, gen_random_uuid())
    into v_cerrado;
  assert v_cerrado.efectivo_esperado = 32000,
    format('A1: el corte del cajero debió esperar 32000 (incluye lo que hizo el dueño), esperó %s', v_cerrado.efectivo_esperado);
  assert v_cerrado.diferencia = 0,
    format('A1: el cajero que contó bien debió salir con diferencia 0, salió con %s', v_cerrado.diferencia);
  assert v_cerrado.total_devoluciones = 10000,
    format('A1: total_devoluciones debió congelar los 10000 que devolvió el dueño, fue %s', v_cerrado.total_devoluciones);
end $$;

-- ---- (G) A2: venta/abono que llega DESPUÉS del corte --------------------
-- Turno T1 abierto hace 3 h y cerrado hace 1 h (como si ambos eventos se
-- hubieran sincronizado antes que la venta). Luego llega una venta offline
-- hecha hace 2 h (dentro de T1) y un abono de hace 90 min.
do $$
declare
  v_t1      public.turno;
  v_t1_post public.turno;
  v_prod    uuid;
  v_venta   public.venta;
  v_abono   public.movimiento_cuenta;
  v_futura  public.venta;
begin
  select id into v_prod from public.producto
   where tenant_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa' and codigo_barras = '7500000000006';

  select * from public.abrir_turno(5000, gen_random_uuid(), now() - interval '3 hours') into v_t1;
  select * from public.cerrar_turno(v_t1.id, 5000, gen_random_uuid(), now() - interval '1 hour') into v_t1;
  assert v_t1.efectivo_esperado = 5000, 'A2: T1 sin ventas debió cerrar esperando solo el fondo';

  select * from public.crear_venta(
    null,
    jsonb_build_array(jsonb_build_object('producto_id', v_prod, 'cantidad', 1)),
    jsonb_build_array(jsonb_build_object('forma', 'efectivo', 'monto', 10000, 'recibido', 10000)),
    gen_random_uuid(), now() - interval '2 hours'
  ) into v_venta;
  assert v_venta.turno_id = v_t1.id,
    'A2: la venta tardía se queda en SU turno real (su efectivo entró a ese cajón), no en el turno de hoy';
  assert v_venta.fuera_de_corte,
    'A2: una venta que llega a un turno YA CERRADO debe quedar marcada fuera_de_corte (antes se perdía en silencio)';

  select * from public.registrar_abono(
    'ffffffff-ffff-ffff-ffff-ffffffffff21', 1000, 'efectivo', now() - interval '90 minutes', gen_random_uuid()
  ) into v_abono;
  assert v_abono.turno_id = v_t1.id and v_abono.fuera_de_corte,
    'A2: un abono offline que llega después del corte también se marca fuera_de_corte';

  -- El corte congelado NO se reescribe (gana lo que el cajero contó y firmó).
  select * into v_t1_post from public.turno where id = v_t1.id;
  assert v_t1_post.efectivo_esperado = 5000 and v_t1_post.diferencia = 0,
    'A2: el corte ya cerrado no se reescribe en silencio';

  -- Venta normal (sin _creado_en) con turno abierto → NO fuera de corte.
  -- (Se cubre en (F) con el dueño; aquí el borde del reloj adelantado:)
  -- _creado_en en el FUTURO se recorta a now(): un reloj adelantado no
  -- fecha ventas a mañana.
  select * from public.crear_venta(
    null,
    jsonb_build_array(jsonb_build_object('producto_id', v_prod, 'cantidad', 1)),
    jsonb_build_array(jsonb_build_object('forma', 'efectivo', 'monto', 10000, 'recibido', 10000)),
    gen_random_uuid(), now() + interval '1 day'
  ) into v_futura;
  assert v_futura.created_at = now(),
    format('A2: _creado_en en el futuro debió recortarse a now(), quedó %s', v_futura.created_at);
end $$;

-- fuera_de_corte vive bajo el candado: ni el cajero puede apagarla por PostgREST.
do $$
declare v_fallo boolean := false;
begin
  begin
    update public.venta set fuera_de_corte = false where fuera_de_corte;
  exception when insufficient_privilege then v_fallo := true; end;
  assert v_fallo, 'FUGA: un usuario pudo apagar venta.fuera_de_corte directo (escondería una venta tardía)';
  v_fallo := false;
  begin
    update public.movimiento_cuenta set fuera_de_corte = false where fuera_de_corte;
  exception when insufficient_privilege then v_fallo := true; end;
  assert v_fallo, 'FUGA: un usuario pudo apagar movimiento_cuenta.fuera_de_corte directo';
end $$;

-- ---- (H) Tope de crédito: un reverso_abono SUBE el saldo -----------------
-- "Tope Reverso" (límite 10000): fiado 6000, abona 6000, el dueño revierte el
-- abono → debe 6000 de verdad. Un fiado nuevo de 5000 lo pondría en 11000 >
-- 10000 y debe TRONAR. Antes crear_venta restaba el reverso (saldo -6000) y lo
-- dejaba pasar.
do $$
declare
  v_t     public.turno;
  v_prod  uuid;
  v_abono public.movimiento_cuenta;
begin
  select id into v_prod from public.producto
   where tenant_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa' and codigo_barras = '7500000000001'; -- Frijol $30
  select * from public.abrir_turno(0, gen_random_uuid()) into v_t;
  insert into _cajon values ('turno_h', v_t.id);

  perform public.crear_venta(
    null,
    jsonb_build_array(jsonb_build_object('producto_id', v_prod, 'cantidad', 2)),
    jsonb_build_array(jsonb_build_object('forma', 'credito', 'monto', 6000)),
    null, null, 'ffffffff-ffff-ffff-ffff-ffffffffff22'::uuid, false
  );
  select * from public.registrar_abono(
    'ffffffff-ffff-ffff-ffff-ffffffffff22', 6000, 'efectivo', null, gen_random_uuid()
  ) into v_abono;
  insert into _cajon values ('abono_h', v_abono.id);
end $$;

reset role;
select set_config(
  'request.jwt.claims',
  '{"role":"authenticated","sub":"00000000-0000-0000-0000-0000000000da","app_metadata":{"tenant_id":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa"}}',
  true
);
set local role authenticated;

do $$
declare v_prod uuid; v_fallo boolean := false; v_msg text;
begin
  perform public.revertir_abono((select id from _cajon where clave = 'abono_h'));

  select id into v_prod from public.producto
   where tenant_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa' and codigo_barras = '7500000000001';
  begin
    perform public.crear_venta(
      null,
      jsonb_build_array(jsonb_build_object('producto_id', v_prod, 'cantidad', 1)),
      jsonb_build_array(jsonb_build_object('forma', 'credito', 'monto', 3000)),
      null, null, 'ffffffff-ffff-ffff-ffff-ffffffffff22'::uuid, false
    );
    perform public.crear_venta(
      null,
      jsonb_build_array(jsonb_build_object('producto_id', v_prod, 'cantidad', 1)),
      jsonb_build_array(jsonb_build_object('forma', 'credito', 'monto', 3000)),
      null, null, 'ffffffff-ffff-ffff-ffff-ffffffffff22'::uuid, false
    );
  exception when raise_exception then
    get stacked diagnostics v_msg = message_text;
    v_fallo := v_msg like '%límite de crédito%';
  end;
  assert v_fallo, 'Tope de crédito: tras revertir un abono, el saldo real (6000) + 6000 nuevos excede el límite 10000 y debió tronar';

  -- Deja el turno cerrado para las secciones de abajo (el dueño puede cerrarlo).
  perform public.cerrar_turno((select id from _cajon where clave = 'turno_h'), 0, gen_random_uuid());
end $$;

-- ---- Como usuario del TENANT B ---------------------------------------------
reset role;
select set_config(
  'request.jwt.claims',
  '{"role":"authenticated","sub":"00000000-0000-0000-0000-0000000000bb","app_metadata":{"tenant_id":"bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb"}}',
  true
);
set local role authenticated;

do $$
declare
  v_propias int; v_de_a int; v_prods int; v_prods_a int;
  v_ventas int; v_ventas_a int; v_lineas int; v_lineas_a int; v_pagos int; v_pagos_a int;
  v_provs int; v_provs_a int; v_compras int; v_compras_a int;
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

  -- proveedor / compra (Sprint 9): Tenant B ve 1 proveedor propio y 0 compras
  -- propias (nunca recibió mercancía), cero de A en ambas tablas.
  select count(*) into v_provs from public.proveedor;
  assert v_provs = 1, format('Tenant B debería ver 1 proveedor propio, vio %s', v_provs);

  select count(*) into v_provs_a from public.proveedor
   where tenant_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
  assert v_provs_a = 0, format('FUGA: Tenant B vio %s proveedor(es) del Tenant A', v_provs_a);

  select count(*) into v_compras from public.compra;
  assert v_compras = 0, format('Tenant B no debería tener compras propias, vio %s', v_compras);

  select count(*) into v_compras_a from public.compra
   where tenant_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
  assert v_compras_a = 0, format('FUGA: Tenant B vio %s compra(s) del Tenant A', v_compras_a);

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

-- ---- cliente / movimiento_cuenta: Tenant B aislado del A (Sprint 7) ---------
do $$
declare v_cli int; v_mov int;
begin
  select count(*) into v_cli from public.cliente;
  assert v_cli = 1, format('Tenant B debería ver 1 cliente propio, vio %s', v_cli);

  -- Tenant A generó varios movimientos de cuenta; B no debe ver ninguno.
  select count(*) into v_mov from public.movimiento_cuenta;
  assert v_mov = 0, format('FUGA: Tenant B vio %s movimiento(s) de cuenta (ninguno es suyo)', v_mov);
end $$;

-- ---- devolucion / devolucion_linea: Tenant B aislado del A (Sprint 10A) ------
do $$
declare v_dev int; v_devl int;
begin
  -- Tenant A registró varias devoluciones arriba; B no debe ver ninguna.
  select count(*) into v_dev from public.devolucion;
  assert v_dev = 0, format('FUGA: Tenant B vio %s devolución(es) (ninguna es suya)', v_dev);
  select count(*) into v_devl from public.devolucion_linea;
  assert v_devl = 0, format('FUGA: Tenant B vio %s línea(s) de devolución del Tenant A', v_devl);
end $$;

-- ---- movimiento_caja: Tenant B aislado del A (Sprint 13) --------------------
do $$
declare v_mc int;
begin
  -- Tenant A registró varios movimientos de caja arriba; B no debe ver ninguno.
  select count(*) into v_mc from public.movimiento_caja;
  assert v_mc = 0, format('FUGA: Tenant B vio %s movimiento(s) de caja (ninguno es suyo)', v_mc);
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

-- ---- Default ACL endurecido: tabla nueva nace SIN escritura para ----------
-- authenticated/anon (arreglo de raíz, 20260703000003_default_acl_lock.sql).
-- Se crea una tabla nueva COMO postgres (el rol de la conexión de prueba, el
-- mismo que aplica las migraciones): hereda el default ACL ya endurecido. Sin
-- RLS de por medio — el bloqueo es a nivel de privilegio de tabla (GRANT), no
-- de política. ANTES del ALTER estos INSERT pasaban en silencio.
reset role;
create table public._zz_default_acl_test (id int);

set local role authenticated;
do $$
begin
  begin
    insert into public._zz_default_acl_test (id) values (1);
    raise exception 'FUGA: authenticated pudo insertar en una tabla nueva de public (el default ACL no cerró la escritura)';
  exception
    when insufficient_privilege then null; -- esperado
  end;
end $$;

reset role;
set local role anon;
do $$
begin
  begin
    insert into public._zz_default_acl_test (id) values (1);
    raise exception 'FUGA: anon pudo insertar en una tabla nueva de public (el default ACL no cerró la escritura)';
  exception
    when insufficient_privilege then null; -- esperado
  end;
end $$;

-- Tampoco TRUNCATE (no pasa por RLS) ni, para anon, ninguna escritura
-- (auditoría 9-dic-2026, hallazgos bajos).
reset role;
do $$
begin
  assert not has_table_privilege('authenticated', 'public._zz_default_acl_test', 'truncate'),
    'FUGA: una tabla nueva de public nació con TRUNCATE para authenticated';
  assert not has_table_privilege('anon', 'public._zz_default_acl_test', 'truncate'),
    'FUGA: una tabla nueva de public nació con TRUNCATE para anon';
end $$;

-- Se borra ya: en Supabase el event trigger `ensure_rls` le prende RLS a toda
-- tabla nueva, y la revisión del final ("toda tabla con RLS lleva el candado
-- de bajas") la contaría como hueco. En la base de CI no existe ese trigger.
reset role;
drop table public._zz_default_acl_test;

-- ============================================================================
-- reporte_periodo(): el reporte se calcula en la base (auditoría 9-dic-2026,
-- A5). Escenario fijo en un día de 2099 que ninguna otra prueba toca, con
-- cuentas conocidas a mano — incluidos los redondeos de medio centavo.
-- ============================================================================
reset role;
select set_config('request.jwt.claims', '{}', true); -- sin usuario: el trigger de bajas no aplica al armado

-- Producto propio del escenario, con costo actual conocido (1500).
insert into public.producto (tenant_id, codigo_barras, nombre, precio, costo, existencia) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '7500000000A51', 'Arroz reporte', 2500, 1500, 0);

insert into public.venta (id, tenant_id, folio, estado, subtotal, total, created_at) values
  ('a5a5a5a5-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'RP-1', 'cobrada',   1000, 1000, '2099-01-01 12:00-07'),
  ('a5a5a5a5-0000-0000-0000-000000000002', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'RP-2', 'cancelada', 9999, 9999, '2099-01-01 13:00-07'),
  ('a5a5a5a5-0000-0000-0000-000000000003', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'RP-3', 'cobrada',   5555, 5555, '2099-01-01 14:00-07');

insert into public.pago (venta_id, tenant_id, forma, monto) values
  ('a5a5a5a5-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'efectivo', 600),
  ('a5a5a5a5-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'tarjeta',  100),
  ('a5a5a5a5-0000-0000-0000-000000000002', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'efectivo', 9999),
  ('a5a5a5a5-0000-0000-0000-000000000003', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'efectivo', 5555);

-- Líneas de RP-1: (101−100)×0.5 = +0.5 → 1 · (100−101)×0.5 = −0.5 → 0 (como
-- Math.round, NO −1) · Arroz sin costo congelado → costo actual 1500, aprox.
-- · línea sin producto ni costo → excluida. Ganancia = 1 + 0 + 1000 = 1001.
insert into public.venta_linea (venta_id, tenant_id, producto_id, nombre, precio_unitario, cantidad, importe, costo_unitario)
select 'a5a5a5a5-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', x.producto_id, x.nombre, x.precio, x.cantidad, x.importe, x.costo
from (values
  ((select id from public.producto where codigo_barras = '7500000000003' and tenant_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'), 'Aceite 1L',  101, 0.5, 51,   100),
  ((select id from public.producto where codigo_barras = '7500000000003' and tenant_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'), 'Aceite 1L',  100, 0.5, 50,   101),
  ((select id from public.producto where codigo_barras = '7500000000A51' and tenant_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'), 'Arroz 1kg', 2500, 1,   2500, null),
  (null::uuid,                                                                                                                       'Genérico',   700, 1,   700,  null)
) as x(producto_id, nombre, precio, cantidad, importe, costo);
-- La línea de la venta cancelada no debe contar.
insert into public.venta_linea (venta_id, tenant_id, producto_id, nombre, precio_unitario, cantidad, importe)
values ('a5a5a5a5-0000-0000-0000-000000000002', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', null, 'Cancelado', 9999, 1, 9999);

-- Abono de 400 y su reverso de 100 en el mismo día: neto 300 en efectivo.
insert into public.movimiento_cuenta (id, tenant_id, cliente_id, tipo, monto, forma, created_at) values
  ('a5a5a5a5-0000-0000-0000-0000000000a1', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'ffffffff-ffff-ffff-ffff-fffffffffff1', 'abono', 400, 'efectivo', '2099-01-01 15:00-07');
insert into public.movimiento_cuenta (tenant_id, cliente_id, tipo, monto, forma, revierte_a, created_at) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'ffffffff-ffff-ffff-ffff-fffffffffff1', 'reverso_abono', 100, 'efectivo', 'a5a5a5a5-0000-0000-0000-0000000000a1', '2099-01-01 16:00-07');

-- Lo que el inventario y las cuentas por cobrar deben dar, calculado aquí
-- directo de las tablas de la tienda A.
create temporary table _rp_esperado as
select
  (select coalesce(sum(round(existencia * costo)), 0) from public.producto
    where tenant_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa' and costo is not null)::bigint as valor_total,
  (select count(*) from public.producto
    where tenant_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa' and costo is null and existencia > 0) as sin_costo,
  (select count(*) from public.producto
    where tenant_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa' and activo and stock_minimo is not null
      and existencia <= stock_minimo) as stock_bajo,
  (select coalesce(sum(saldo), 0) from public.saldo_cliente
    where tenant_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa' and saldo > 0)::bigint as por_cobrar;
grant select on _rp_esperado to authenticated;

-- Dueño A: cifras exactas del día, sin nada de la tienda B.
select set_config('request.jwt.claims',
  '{"role":"authenticated","sub":"00000000-0000-0000-0000-0000000000da","app_metadata":{"tenant_id":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa"}}', true);
set local role authenticated;
do $$
declare
  r jsonb := public.reporte_periodo('2099-01-01 00:00-07', '2099-01-02 00:00-07', 10);
  e record;
begin
  select * into e from _rp_esperado;
  assert (r ->> 'numTickets')::int = 1, format('reporte: numTickets %s, esperaba 1 (sin cancelada ni tienda B)', r ->> 'numTickets');
  assert (r ->> 'ventasIngreso')::int = 1000, format('reporte: ventasIngreso %s', r ->> 'ventasIngreso');
  assert (r ->> 'creditoOtorgado')::int = 300, format('reporte: creditoOtorgado %s', r ->> 'creditoOtorgado');
  assert r -> 'desglosePagos' = '{"efectivo": 600, "tarjeta": 100}'::jsonb, format('reporte: desglosePagos %s', r -> 'desglosePagos');
  assert r -> 'desgloseAbonos' = '{"efectivo": 300}'::jsonb, format('reporte: abonos netos de reversos %s', r -> 'desgloseAbonos');
  assert r -> 'ganancia' = '{"monto": 1001, "totalLineas": 4, "lineasAproximadas": 1, "lineasSinCosto": 1}'::jsonb,
    format('reporte: ganancia %s', r -> 'ganancia');
  assert jsonb_array_length(r -> 'masVendidos') = 3, format('reporte: masVendidos %s', r -> 'masVendidos');
  assert r -> 'masVendidos' -> 0 ->> 'nombre' = 'Arroz 1kg' and (r -> 'masVendidos' -> 0 ->> 'importe')::int = 2500,
    format('reporte: el más vendido debía ser Arroz %s', r -> 'masVendidos' -> 0);
  assert r -> 'masVendidos' -> 1 ->> 'nombre' = 'Genérico' and r -> 'masVendidos' -> 1 -> 'productoId' = 'null'::jsonb,
    format('reporte: la línea sin producto va por nombre %s', r -> 'masVendidos' -> 1);
  assert (r -> 'masVendidos' -> 2 ->> 'cantidad')::numeric = 1 and (r -> 'masVendidos' -> 2 ->> 'importe')::int = 101,
    format('reporte: Aceite debía sumar sus dos líneas %s', r -> 'masVendidos' -> 2);
  assert (r -> 'inventario' ->> 'valorTotal')::bigint = e.valor_total,
    format('reporte: valorTotal %s, esperaba %s', r -> 'inventario' ->> 'valorTotal', e.valor_total);
  assert (r -> 'inventario' ->> 'productosSinCosto')::int = e.sin_costo, 'reporte: productosSinCosto no cuadra';
  assert jsonb_array_length(r -> 'inventario' -> 'stockBajo') = e.stock_bajo, 'reporte: stockBajo no cuadra';
  assert (r ->> 'cuentasPorCobrarTotal')::bigint = e.por_cobrar,
    format('reporte: cuentasPorCobrar %s, esperaba %s', r ->> 'cuentasPorCobrarTotal', e.por_cobrar);

  -- _top recorta.
  r := public.reporte_periodo('2099-01-01 00:00-07', '2099-01-02 00:00-07', 1);
  assert jsonb_array_length(r -> 'masVendidos') = 1, 'reporte: _top = 1 debía dejar un solo producto';

  -- Un periodo al revés no es "cero ventas": es un error.
  begin
    perform public.reporte_periodo('2099-01-02 00:00-07', '2099-01-01 00:00-07');
    raise exception 'reporte: aceptó un periodo con fin antes del inicio';
  exception when invalid_parameter_value then null;
  end;
end $$;

-- El cajero no ve reportes (traen costos y ganancias).
reset role;
select set_config('request.jwt.claims',
  '{"role":"authenticated","sub":"00000000-0000-0000-0000-00000000000a","app_metadata":{"tenant_id":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa"}}', true);
set local role authenticated;
do $$
begin
  begin
    perform public.reporte_periodo('2099-01-01 00:00-07', '2099-01-02 00:00-07');
    raise exception 'FUGA: un cajero pudo leer reporte_periodo()';
  exception when insufficient_privilege then null;
  end;
end $$;

-- anon ni siquiera puede ejecutarla.
reset role;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
set local role anon;
do $$
begin
  begin
    perform public.reporte_periodo('2099-01-01 00:00-07', '2099-01-02 00:00-07');
    raise exception 'FUGA: anon pudo ejecutar reporte_periodo()';
  exception when insufficient_privilege then null;
  end;
end $$;

-- ============================================================================
-- Precios y costos (auditoría 9-dic-2026, A6 y M1): candado de datos, solo
-- el dueño cambia precios/costos y niveles, bitácora, y costos ocultos a la
-- cajera.
-- ============================================================================
reset role;
select set_config('request.jwt.claims', '{}', true);

-- (1) CHECKs: precio > 0, costo >= 0 (vacíos se permiten).
do $$
begin
  begin
    insert into public.producto (tenant_id, nombre, precio) values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Precio cero', 0);
    raise exception 'FUGA: se aceptó un producto con precio 0';
  exception when check_violation then null;
  end;
  begin
    insert into public.producto (tenant_id, nombre, precio, costo) values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Costo negativo', 100, -1);
    raise exception 'FUGA: se aceptó un costo negativo';
  exception when check_violation then null;
  end;
  begin
    update public.producto set precio = -500 where codigo_barras = '7500000000A51';
    raise exception 'FUGA: se aceptó un precio negativo';
  exception when check_violation then null;
  end;
end $$;

-- Producto del escenario + un cambio hecho por "script" (sin usuario): pasa
-- y queda en bitácora con usuario null.
insert into public.producto (id, tenant_id, codigo_barras, nombre, precio, costo) values
  ('a6a6a6a6-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '75000000A601', 'Galletas A6', 1500, 900);
update public.producto set precio = 1600 where id = 'a6a6a6a6-0000-0000-0000-000000000001';
do $$
begin
  assert (select count(*) from public.cambio_precio
           where producto_id = 'a6a6a6a6-0000-0000-0000-000000000001' and usuario_id is null) = 3,
    'bitácora: el alta (precio y costo) y el cambio de precio por script debían quedar con usuario null';
end $$;

-- (2) y (5) Cajera A.
select set_config('request.jwt.claims',
  '{"role":"authenticated","sub":"00000000-0000-0000-0000-00000000000a","app_metadata":{"tenant_id":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa"}}', true);
set local role authenticated;
do $$
declare
  v_id uuid;
  v_n  int;
  v_x  int;
begin
  -- No cambia precio ni costo de un producto existente.
  begin
    update public.producto set precio = 1 where id = 'a6a6a6a6-0000-0000-0000-000000000001';
    raise exception 'FUGA: la cajera cambió un precio';
  exception when insufficient_privilege then null;
  end;
  begin
    update public.producto set costo = 1 where id = 'a6a6a6a6-0000-0000-0000-000000000001';
    raise exception 'FUGA: la cajera cambió un costo';
  exception when insufficient_privilege then null;
  end;
  -- Sí edita lo demás (y eso no llena la bitácora).
  update public.producto set nombre = 'Galletas A6 (caja)' where id = 'a6a6a6a6-0000-0000-0000-000000000001';
  get diagnostics v_n = row_count;
  assert v_n = 1, 'la cajera debía poder renombrar un producto';

  -- Da de alta con precio (queda en bitácora a su nombre), pero no con costo.
  insert into public.producto (tenant_id, nombre, precio)
  values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Alta de cajera', 2200)
  returning id into v_id;
  begin
    insert into public.producto (tenant_id, nombre, precio, costo)
    values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Alta con costo', 2200, 1000);
    raise exception 'FUGA: la cajera capturó un costo';
  exception when insufficient_privilege then null;
  end;

  -- No lee costos: ni la columna, ni `*`, ni la RPC, ni compras, ni bitácora.
  begin
    select costo into v_x from public.producto where id = 'a6a6a6a6-0000-0000-0000-000000000001';
    raise exception 'FUGA: la cajera leyó producto.costo';
  exception when insufficient_privilege then null;
  end;
  begin
    perform * from public.producto limit 1;
    raise exception 'FUGA: la cajera leyó producto con *';
  exception when insufficient_privilege then null;
  end;
  begin
    select costo_unitario into v_x from public.venta_linea limit 1;
    raise exception 'FUGA: la cajera leyó venta_linea.costo_unitario';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.costos_productos();
    raise exception 'FUGA: la cajera llamó costos_productos()';
  exception when insufficient_privilege then null;
  end;
  select count(*) into v_n from public.compra;
  assert v_n = 0, format('FUGA: la cajera vio %s compra(s) de proveedor', v_n);
  select count(*) into v_n from public.compra_linea;
  assert v_n = 0, format('FUGA: la cajera vio %s línea(s) de compra', v_n);
  select count(*) into v_n from public.cambio_precio;
  assert v_n = 0, format('FUGA: la cajera leyó %s renglón(es) de la bitácora', v_n);

  -- Sí lee lo que necesita para vender.
  select count(*) into v_n from public.producto where precio is not null;
  assert v_n > 0, 'la cajera debía leer precios';

  -- Niveles de precio: no los crea, cambia ni borra.
  begin
    insert into public.precio_nivel (tenant_id, producto_id, nombre, precio, orden)
    values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'a6a6a6a6-0000-0000-0000-000000000001', 'mayoreo', 1400, 0);
    raise exception 'FUGA: la cajera creó un nivel de precio';
  exception when insufficient_privilege then null;
  end;

  -- Sprint 21 · D: no saca productos del catálogo (ni los regresa).
  begin
    update public.producto set activo = false where id = 'a6a6a6a6-0000-0000-0000-000000000001';
    raise exception 'FUGA: la cajera desactivó un producto';
  exception when insufficient_privilege then null;
  end;
end $$;

reset role;
do $$
begin
  assert exists (select 1 from public.cambio_precio
                  where usuario_id = '00000000-0000-0000-0000-00000000000a'
                    and campo = 'precio' and antes is null and despues = 2200),
    'bitácora: el alta de la cajera debía quedar a su nombre';
end $$;

-- (2), (3) y (4) Dueño A.
select set_config('request.jwt.claims',
  '{"role":"authenticated","sub":"00000000-0000-0000-0000-0000000000da","app_metadata":{"tenant_id":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa"}}', true);
set local role authenticated;
do $$
declare
  v_costos jsonb;
  v_nivel  uuid;
  v_n      int;
begin
  update public.producto set precio = 1700, costo = 950 where id = 'a6a6a6a6-0000-0000-0000-000000000001';
  get diagnostics v_n = row_count;
  assert v_n = 1, 'el dueño debía poder cambiar precio y costo';

  v_costos := public.costos_productos(array['a6a6a6a6-0000-0000-0000-000000000001'::uuid]);
  assert v_costos = '{"a6a6a6a6-0000-0000-0000-000000000001": 950}'::jsonb,
    format('costos_productos(_ids): %s', v_costos);
  v_costos := public.costos_productos();
  assert v_costos ? 'a6a6a6a6-0000-0000-0000-000000000001' and jsonb_typeof(v_costos) = 'object',
    'costos_productos(): debía traer el catálogo de la tienda';
  assert not exists (select 1 from public.producto p where p.tenant_id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'),
    'FUGA: el dueño A vio productos de B';

  -- Bitácora: el dueño la lee, con antes y después.
  assert exists (select 1 from public.cambio_precio
                  where producto_id = 'a6a6a6a6-0000-0000-0000-000000000001'
                    and campo = 'precio' and antes = 1600 and despues = 1700
                    and usuario_id = '00000000-0000-0000-0000-0000000000da'),
    'bitácora: falta el cambio de precio 1600 → 1700 del dueño';
  assert exists (select 1 from public.cambio_precio
                  where producto_id = 'a6a6a6a6-0000-0000-0000-000000000001'
                    and campo = 'costo' and antes = 900 and despues = 950),
    'bitácora: falta el cambio de costo 900 → 950';

  -- Niveles: el dueño sí, y cada cambio queda en bitácora.
  insert into public.precio_nivel (tenant_id, producto_id, nombre, precio, orden)
  values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'a6a6a6a6-0000-0000-0000-000000000001', 'mayoreo', 1400, 0)
  returning id into v_nivel;
  update public.precio_nivel set precio = 1350 where id = v_nivel;
  delete from public.precio_nivel where id = v_nivel;
  select count(*) into v_n from public.cambio_precio where precio_nivel_id = v_nivel and campo = 'nivel';
  assert v_n = 3, format('bitácora: alta, cambio y baja del nivel debían ser 3 renglones, hay %s', v_n);

  -- Nadie escribe la bitácora a mano.
  begin
    insert into public.cambio_precio (tenant_id, producto_id, campo, antes, despues)
    values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'a6a6a6a6-0000-0000-0000-000000000001', 'precio', 1, 2);
    raise exception 'FUGA: se escribió la bitácora a mano';
  exception when insufficient_privilege then null;
  end;
  begin
    delete from public.cambio_precio where producto_id = 'a6a6a6a6-0000-0000-0000-000000000001';
    raise exception 'FUGA: se borró la bitácora';
  exception when insufficient_privilege then null;
  end;

  -- Compras: el dueño sí las ve.
  select count(*) into v_n from public.compra;
  assert v_n > 0, 'el dueño debía ver las compras de su tienda';

  -- Sprint 21 · D: el dueño desactiva y reactiva (en lote: varias filas).
  update public.producto set activo = false
   where id = 'a6a6a6a6-0000-0000-0000-000000000001';
  get diagnostics v_n = row_count;
  assert v_n = 1, 'el dueño debía poder desactivar un producto';
  update public.producto set activo = true
   where id = 'a6a6a6a6-0000-0000-0000-000000000001';
  assert (select activo from public.producto where id = 'a6a6a6a6-0000-0000-0000-000000000001'),
    'el dueño debía poder reactivar el producto';
end $$;

-- ============================================================================
-- Cola offline (auditoría 9-dic-2026, M4, B10 y B3): una venta offline se
-- cobra con los precios de su hora real, lo atorado tiene salida registrada,
-- y la sucursal debe ser de la tienda.
-- ============================================================================
reset role;
select set_config('request.jwt.claims', '{}', true);

-- Producto con historia: hace 3 h se dio de alta a $10.00 (costo $6.00) con
-- nivel mayoreo a $9.00; hace 1 h subió a $12.00 (costo $7.00) y el nivel a
-- $9.50. Las horas de la bitácora se mueven a mano (en la prueba todo pasa en
-- una sola transacción).
insert into public.producto (id, tenant_id, codigo_barras, nombre, precio, costo) values
  ('c4c4c4c4-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '75000000M401', 'Frijol M4', 1000, 600);
insert into public.precio_nivel (id, tenant_id, producto_id, nombre, precio, orden) values
  ('c4c4c4c4-0000-0000-0000-000000000002', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'c4c4c4c4-0000-0000-0000-000000000001', 'mayoreo', 900, 0);
update public.producto set precio = 1200, costo = 700 where id = 'c4c4c4c4-0000-0000-0000-000000000001';
update public.precio_nivel set precio = 950 where id = 'c4c4c4c4-0000-0000-0000-000000000002';
update public.cambio_precio set created_at = now() - interval '3 hours'
 where producto_id = 'c4c4c4c4-0000-0000-0000-000000000001' and antes is null;
update public.cambio_precio set created_at = now() - interval '1 hour'
 where producto_id = 'c4c4c4c4-0000-0000-0000-000000000001' and antes is not null;
select set_config('prueba.sucursal_b',
  (select id::text from public.sucursal where tenant_id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb' limit 1), true);

-- Cajera A.
select set_config('request.jwt.claims',
  '{"role":"authenticated","sub":"00000000-0000-0000-0000-00000000000a","app_metadata":{"tenant_id":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa"}}', true);
set local role authenticated;
do $$
declare
  v       public.venta;
  v_n     int;
  linea   constant jsonb := '[{"producto_id":"c4c4c4c4-0000-0000-0000-000000000001","cantidad":2}]';
  mayoreo constant jsonb := '[{"producto_id":"c4c4c4c4-0000-0000-0000-000000000001","cantidad":1,"nivel_id":"c4c4c4c4-0000-0000-0000-000000000002"}]';
begin
  -- (1) Venta offline de hace 2 h, cobrada a $10.00: entra con ese precio.
  v := public.crear_venta(null, linea, '[{"forma":"efectivo","monto":2000,"recibido":2000}]',
                          gen_random_uuid(), now() - interval '2 hours');
  assert v.total = 2000, format('M4: la venta offline debía cobrarse a $10.00 c/u, total %s', v.total);
  perform set_config('prueba.venta_vieja', v.id::text, true);

  -- (2) Nivel de precio: el de esa hora ($9.00).
  v := public.crear_venta(null, mayoreo, '[{"forma":"efectivo","monto":900,"recibido":900}]',
                          gen_random_uuid(), now() - interval '2 hours');
  assert v.total = 900, format('M4: el nivel debía cobrarse a $9.00, total %s', v.total);

  -- (3) En línea: el precio de ahora; el viejo ya no cuadra.
  begin
    perform public.crear_venta(null, linea, '[{"forma":"efectivo","monto":2000,"recibido":2000}]', gen_random_uuid(), null);
    raise exception 'FUGA: una venta en línea se cobró con el precio viejo';
  exception when raise_exception then
    if sqlerrm not like 'El pago%no coincide%' then raise; end if;
  end;
  v := public.crear_venta(null, linea, '[{"forma":"efectivo","monto":2400,"recibido":2400}]', gen_random_uuid(), null);
  assert v.total = 2400, format('M4: en línea debía cobrar $12.00 c/u, total %s', v.total);
  perform set_config('prueba.venta_nueva', v.id::text, true);

  -- (4) Reloj de la caja atrasado: la hora dice "antes del cambio" pero la
  -- cajera cobró el precio nuevo que veía en pantalla. Cuadra con el de ahora.
  v := public.crear_venta(null, linea, '[{"forma":"efectivo","monto":2400,"recibido":2400}]',
                          gen_random_uuid(), now() - interval '2 hours');
  assert v.total = 2400, format('M4: con reloj atrasado debía aceptar el precio actual, total %s', v.total);

  -- (5) Ni el precio de entonces ni el de ahora: truena como siempre.
  begin
    perform public.crear_venta(null, linea, '[{"forma":"efectivo","monto":2100,"recibido":2100}]',
                               gen_random_uuid(), now() - interval '2 hours');
    raise exception 'FUGA: se aceptó un monto que no es ningún precio del catálogo';
  exception when raise_exception then
    if sqlerrm not like 'El pago%no coincide%' then raise; end if;
  end;

  -- (6) B3: sucursal de otra tienda.
  begin
    perform public.crear_venta(current_setting('prueba.sucursal_b')::uuid, linea,
                               '[{"forma":"efectivo","monto":2400,"recibido":2400}]', gen_random_uuid(), null);
    raise exception 'FUGA: crear_venta aceptó una sucursal de otra tienda';
  exception when raise_exception then
    if sqlerrm <> 'Sucursal inválida.' then raise; end if;
  end;

  -- (7) La historia de precios/costos no se lee directo.
  begin
    perform public.valor_en('costo', 'c4c4c4c4-0000-0000-0000-000000000001', null, 0, now() - interval '2 hours');
    raise exception 'FUGA: la cajera llamó valor_en() (expone costos)';
  exception when insufficient_privilege then null;
  end;

  -- (8) Resoluciones: solo el dueño las escribe y las lee.
  begin
    perform public.registrar_resolucion_offline(gen_random_uuid(), 'venta', 'descartada', 'me equivoqué');
    raise exception 'FUGA: la cajera descartó una operación offline';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.resolucion_offline (tenant_id, idempotencia, tipo, accion, resuelto_por, motivo)
    values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', gen_random_uuid(), 'venta', 'descartada',
            '00000000-0000-0000-0000-00000000000a', 'a mano');
    raise exception 'FUGA: se escribió resolucion_offline directo';
  exception when insufficient_privilege then null;
  end;
end $$;

-- El costo congelado también es el de la hora de la venta.
reset role;
do $$
declare v_costo int;
begin
  select costo_unitario into v_costo from public._t_venta_linea where venta_id = current_setting('prueba.venta_vieja')::uuid;
  assert v_costo = 600, format('M4: la venta vieja debía congelar el costo de entonces ($6.00), quedó %s', v_costo);
  select costo_unitario into v_costo from public._t_venta_linea where venta_id = current_setting('prueba.venta_nueva')::uuid;
  assert v_costo = 700, format('M4: la venta en línea debía congelar el costo actual ($7.00), quedó %s', v_costo);
end $$;

-- Dueño A: registra una resolución; repetirla no duplica.
select set_config('request.jwt.claims',
  '{"role":"authenticated","sub":"00000000-0000-0000-0000-0000000000da","app_metadata":{"tenant_id":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa"}}', true);
set local role authenticated;
do $$
declare
  k  constant uuid := 'c4c4c4c4-0000-0000-0000-0000000000f1';
  r1 public.resolucion_offline;
  r2 public.resolucion_offline;
  v_n int;
begin
  r1 := public.registrar_resolucion_offline(k, 'venta', 'descartada', '  El cliente devolvió todo  ',
          '00000000-0000-0000-0000-00000000000a', 'El pago no coincide',
          '{"folio_local":"LOCAL-000001","total":2000}', now() - interval '1 hour');
  assert r1.resuelto_por = '00000000-0000-0000-0000-0000000000da' and r1.motivo = 'El cliente devolvió todo',
    format('resolución mal guardada: %s', row_to_json(r1));
  r2 := public.registrar_resolucion_offline(k, 'venta', 'descartada', 'otra vez');
  assert r2.id = r1.id, 'repetir la misma resolución debía regresar la ya guardada';
  select count(*) into v_n from public.resolucion_offline where idempotencia = k;
  assert v_n = 1, format('el dueño debía ver 1 resolución, ve %s', v_n);

  begin
    perform public.registrar_resolucion_offline(gen_random_uuid(), 'venta', 'descartada', 'no');
    raise exception 'FUGA: se aceptó un motivo vacío';
  exception when raise_exception then null;
  end;
  begin
    perform public.registrar_resolucion_offline(gen_random_uuid(), 'venta', 'subida_por_otro', 'Lupita ya no trabaja aquí',
                                                '00000000-0000-0000-0000-0000000000bb');
    raise exception 'FUGA: se aceptó un usuario original de otra tienda';
  exception when raise_exception then null;
  end;
end $$;

-- ============================================================================
-- Nombre de la tienda (Configuración, 9-dic-2026): el dueño cambia el nombre
-- de SU tienda y nada más de esa fila; la cajera no cambia nada.
-- ============================================================================
reset role;
select set_config('request.jwt.claims',
  '{"role":"authenticated","sub":"00000000-0000-0000-0000-00000000000a","app_metadata":{"tenant_id":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa"}}', true);
set local role authenticated;
do $$
declare
  v_n int;
begin
  update public.tenant set nombre = 'Tienda de la cajera' where id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
  get diagnostics v_n = row_count;
  assert v_n = 0, 'FUGA: la cajera cambió el nombre de la tienda';
end $$;

reset role;
select set_config('request.jwt.claims',
  '{"role":"authenticated","sub":"00000000-0000-0000-0000-0000000000da","app_metadata":{"tenant_id":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa"}}', true);
set local role authenticated;
do $$
declare
  v_n      int;
  v_nombre text;
begin
  update public.tenant set nombre = 'Abarrotes Prueba' where id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
  get diagnostics v_n = row_count;
  assert v_n = 1, 'el dueño debía poder cambiar el nombre de su tienda';
  select nombre into v_nombre from public.tenant where id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
  assert v_nombre = 'Abarrotes Prueba', format('nombre de la tienda: %s', v_nombre);

  -- Otra tienda: RLS la esconde (0 filas, sin error).
  update public.tenant set nombre = 'Robada' where id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';
  get diagnostics v_n = row_count;
  assert v_n = 0, 'FUGA: el dueño A cambió el nombre de la tienda B';

  -- Plan, suscripción, módulos y giro no son columnas del dueño.
  begin
    update public.tenant set plan = 'completo' where id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
    raise exception 'FUGA: el dueño cambió su plan directo';
  exception when insufficient_privilege then null;
  end;
  begin
    update public.tenant set estado_suscripcion = 'activa' where id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
    raise exception 'FUGA: el dueño cambió su estado de suscripción';
  exception when insufficient_privilege then null;
  end;
  begin
    update public.tenant set modulos_activos = '{}'::jsonb where id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
    raise exception 'FUGA: el dueño cambió sus módulos directo';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.tenant (id, nombre, tipo_negocio, familia) values (gen_random_uuid(), 'Nueva', 'abarrotes', 'comercio');
    raise exception 'FUGA: un usuario creó una tienda directo';
  exception when insufficient_privilege then null;
  end;

  -- Nombre vacío o demasiado largo: el CHECK lo rechaza.
  begin
    update public.tenant set nombre = '   ' where id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
    raise exception 'FUGA: el nombre de la tienda quedó vacío';
  exception when check_violation then null;
  end;
  begin
    update public.tenant set nombre = repeat('x', 61) where id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
    raise exception 'FUGA: el nombre de la tienda pasó de 60 caracteres';
  exception when check_violation then null;
  end;
end $$;

-- ============================================================================
-- Latido de caja (observabilidad, 9-dic-2026): la cajera reporta el resumen de
-- su cola solo por la RPC; solo el dueño lo lee; tope de 20 cajas por tienda.
-- ============================================================================
reset role;
select set_config('request.jwt.claims',
  '{"role":"authenticated","sub":"00000000-0000-0000-0000-00000000000a","app_metadata":{"tenant_id":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa"}}', true);
set local role authenticated;
do $$
declare
  v_n int;
  i   int;
begin
  perform public.registrar_latido_caja('1a71d000-0000-0000-0000-000000000001'::uuid, 3, 1, 0,
                                       now() - interval '2 hours', 'Windows · Chrome', 'v-prueba');
  -- Un segundo latido del mismo dispositivo actualiza, no duplica.
  perform public.registrar_latido_caja('1a71d000-0000-0000-0000-000000000001'::uuid, 2, 1, 0,
                                       now() - interval '2 hours', 'Windows · Chrome', 'v-prueba');

  select count(*) into v_n from public.latido_caja;
  assert v_n = 0, format('FUGA: la cajera leyó %s latido(s) de caja', v_n);
  begin
    insert into public.latido_caja (tenant_id, dispositivo_id, pendientes)
    values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', gen_random_uuid(), 0);
    raise exception 'FUGA: la cajera escribió latido_caja directo';
  exception when insufficient_privilege then null;
  end;

  -- Tope: 25 dispositivos más dejan la tienda en 20 renglones.
  for i in 1..25 loop
    perform public.registrar_latido_caja(gen_random_uuid(), 0, 0, 0);
  end loop;
end $$;

reset role;
select set_config('request.jwt.claims',
  '{"role":"authenticated","sub":"00000000-0000-0000-0000-0000000000da","app_metadata":{"tenant_id":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa"}}', true);
set local role authenticated;
do $$
declare
  v_n int;
  v_l public.latido_caja;
begin
  select count(*) into v_n from public.latido_caja;
  assert v_n = 20, format('latido: el tope debía dejar 20 cajas, hay %s', v_n);
  assert not exists (select 1 from public.latido_caja
                      where dispositivo_id = '1a71d000-0000-0000-0000-000000000001'),
    'latido: la caja más vieja debía salir al pasar el tope';

  perform public.registrar_latido_caja('1a71d000-0000-0000-0000-0000000000d1'::uuid, 4, 0, 1,
                                       now() + interval '1 day', null, null);
  select * into v_l from public.latido_caja where dispositivo_id = '1a71d000-0000-0000-0000-0000000000d1';
  assert v_l.pendientes = 4 and v_l.en_espera = 1 and v_l.usuario_id = '00000000-0000-0000-0000-0000000000da',
    format('latido del dueño: %s', row_to_json(v_l));
  assert v_l.mas_viejo_en <= clock_timestamp(), 'latido: una hora futura debía recortarse a ahora';
  assert v_l.tenant_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'latido: la tienda la pone el servidor';
end $$;

-- ============================================================================
-- Hallazgos bajos (auditoría 9-dic-2026, B1, B2, B5 y TRUNCATE).
-- ============================================================================
reset role;
do $$
declare
  v_lista text;
begin
  -- B1: ninguna función nuestra de public se puede llamar sin sesión.
  select string_agg(p.oid::regprocedure::text, ', ') into v_lista
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public'
     and not exists (select 1 from pg_depend d where d.classid = 'pg_proc'::regclass and d.objid = p.oid and d.deptype = 'e')
     and has_function_privilege('anon', p.oid, 'execute');
  assert v_lista is null, format('FUGA (B1): anon puede ejecutar %s', v_lista);

  -- Las que la app llama siguen abiertas para authenticated.
  assert has_function_privilege('authenticated', 'public.crear_venta(uuid, jsonb, jsonb, uuid, timestamptz, uuid, boolean)', 'execute'),
    'B1: authenticated perdió crear_venta()';
  assert has_function_privilege('authenticated', 'public.mi_sesion()', 'execute'),
    'B1: authenticated perdió mi_sesion()';
  assert has_function_privilege('authenticated', 'public.current_tenant_id()', 'execute'),
    'B1: authenticated perdió current_tenant_id() (la usan las políticas)';
  -- Y las internas siguen cerradas.
  assert not has_function_privilege('authenticated', 'public.valor_en(text, uuid, uuid, integer, timestamptz)', 'execute'),
    'FUGA (B1): authenticated puede llamar valor_en()';

  -- TRUNCATE no pasa por RLS: nadie con sesión (ni sin ella) lo tiene.
  select string_agg(format('%s:%s', g, c.relname), ', ') into v_lista
    from pg_class c join pg_namespace n on n.oid = c.relnamespace
    cross join unnest(array['anon', 'authenticated']) as g
   where n.nspname = 'public' and c.relkind in ('r', 'p')
     and has_table_privilege(g, c.oid, 'truncate');
  assert v_lista is null, format('FUGA: TRUNCATE en %s', v_lista);

  -- anon no escribe en ninguna tabla.
  select string_agg(c.relname, ', ') into v_lista
    from pg_class c join pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'public' and c.relkind in ('r', 'p')
     and (has_table_privilege('anon', c.oid, 'insert') or has_table_privilege('anon', c.oid, 'update')
          or has_table_privilege('anon', c.oid, 'delete'));
  assert v_lista is null, format('FUGA: anon puede escribir en %s', v_lista);

  -- B5: las tablas de dinero no tienen escritura directa para authenticated,
  -- ni por GRANT de tabla ni de columna.
  select string_agg(t, ', ') into v_lista
    from unnest(array['venta', 'venta_linea', 'pago', 'folio_contador', 'turno', 'movimiento_inventario',
                      'movimiento_cuenta', 'movimiento_caja', 'devolucion', 'devolucion_linea', 'compra',
                      'compra_linea', 'cambio_precio', 'resolucion_offline']) as t
   where has_table_privilege('authenticated', 'public.' || t, 'insert')
      or has_table_privilege('authenticated', 'public.' || t, 'update')
      or has_table_privilege('authenticated', 'public.' || t, 'delete')
      or has_any_column_privilege('authenticated', 'public.' || t, 'insert')
      or has_any_column_privilege('authenticated', 'public.' || t, 'update');
  assert v_lista is null, format('FUGA (B5): authenticated puede escribir directo en %s', v_lista);
end $$;

-- B2: un tenant_id en la raíz del JWT (no en app_metadata) no cuenta.
select set_config('request.jwt.claims',
  '{"role":"authenticated","sub":"00000000-0000-0000-0000-00000000000a","tenant_id":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa"}', true);
set local role authenticated;
do $$
declare v_n int;
begin
  assert public.current_tenant_id() is null, 'FUGA (B2): current_tenant_id() aceptó un tenant_id fuera de app_metadata';
  select count(*) into v_n from public.venta;
  assert v_n = 0, format('FUGA (B2): con el tenant en la raíz del JWT se leyeron %s venta(s)', v_n);
end $$;
reset role;

-- ============================================================================
-- Sesión ligada al JWT y bajas de empleados (auditoría 9-dic-2026, A7 y M3).
-- ============================================================================

-- (1) mi_sesion(): la identidad sale del JWT, no de un parámetro.
reset role;
select set_config('request.jwt.claims',
  '{"role":"authenticated","sub":"00000000-0000-0000-0000-00000000000a","email":"cajero.a@prueba.mx","app_metadata":{"tenant_id":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa"}}', true);
set local role authenticated;
do $$
declare v jsonb := public.mi_sesion();
begin
  assert v ->> 'id' = '00000000-0000-0000-0000-00000000000a', format('mi_sesion: id equivocado %s', v);
  assert (v ->> 'activo')::boolean, 'mi_sesion: el cajero A debía salir activo';
  assert v ->> 'email' = 'cajero.a@prueba.mx', 'mi_sesion: el correo debe salir del JWT';
  assert v -> 'tenant' ->> 'id' = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'mi_sesion: tienda equivocada';
  assert v -> 'roles' = '["cajero"]'::jsonb, format('mi_sesion: roles equivocados %s', v -> 'roles');
end $$;

-- Un JWT de otra tienda no "presta" el perfil: 000a no es miembro de B.
reset role;
select set_config('request.jwt.claims',
  '{"role":"authenticated","sub":"00000000-0000-0000-0000-00000000000a","app_metadata":{"tenant_id":"bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb"}}', true);
set local role authenticated;
do $$
declare v_n int;
begin
  assert public.mi_sesion() is null, 'mi_sesion: un perfil de A no debe servir con un JWT de B';
  select count(*) into v_n from public.producto;
  assert v_n = 0, format('FUGA: alguien sin perfil en B leyó %s producto(s) de B', v_n);
end $$;

-- anon no puede ni preguntar.
reset role;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
set local role anon;
do $$
begin
  begin
    perform public.mi_sesion();
    raise exception 'FUGA: anon pudo ejecutar mi_sesion()';
  exception when insufficient_privilege then null;
  end;
end $$;

-- (2) Nadie se reactiva (ni se desactiva) solo: de su perfil solo edita el nombre.
reset role;
select set_config('request.jwt.claims',
  '{"role":"authenticated","sub":"00000000-0000-0000-0000-00000000000c","app_metadata":{"tenant_id":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa"}}', true);
set local role authenticated;
do $$
begin
  begin
    update public.perfil set activo = true where id = '00000000-0000-0000-0000-00000000000c';
    raise exception 'FUGA: un usuario pudo cambiar su propio perfil.activo';
  exception when insufficient_privilege then null;
  end;
  update public.perfil set nombre = 'Cajero B' where id = '00000000-0000-0000-0000-00000000000c';
  assert found, 'el usuario debe poder editar su propio nombre';

  -- Un cajero no da de baja a nadie.
  begin
    perform public.cambiar_activo_usuario('00000000-0000-0000-0000-00000000000a', false);
    raise exception 'FUGA: un cajero pudo dar de baja a otro usuario';
  exception when insufficient_privilege then null;
  end;
end $$;

-- (3) El dueño da de baja al Cajero B; no puede darse de baja a sí mismo.
reset role;
select set_config('request.jwt.claims',
  '{"role":"authenticated","sub":"00000000-0000-0000-0000-0000000000da","app_metadata":{"tenant_id":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa"}}', true);
set local role authenticated;
do $$
begin
  begin
    perform public.cambiar_activo_usuario('00000000-0000-0000-0000-0000000000da', false);
    raise exception 'el dueño no debe poder darse de baja a sí mismo';
  exception when raise_exception then
    if sqlerrm not like 'No puedes darte de baja%' then raise; end if;
  end;
  -- Un usuario de otra tienda no se encuentra.
  begin
    perform public.cambiar_activo_usuario('00000000-0000-0000-0000-0000000000bb', false);
    raise exception 'FUGA: el dueño de A pudo dar de baja a un usuario de B';
  exception when raise_exception then
    if sqlerrm not like 'Usuario no encontrado%' then raise; end if;
  end;

  perform public.cambiar_activo_usuario('00000000-0000-0000-0000-00000000000c', false);
end $$;

reset role;
do $$
begin
  assert (select not activo and pin_revocado_en is not null from public.perfil
           where id = '00000000-0000-0000-0000-00000000000c'),
    'la baja debe dejar activo = false y revocar el PIN local';
end $$;

-- (4) Dado de baja: no lee, no escribe, no tiene rol, no reactiva su PIN.
select set_config('request.jwt.claims',
  '{"role":"authenticated","sub":"00000000-0000-0000-0000-00000000000c","app_metadata":{"tenant_id":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa"}}', true);
set local role authenticated;
do $$
declare
  v_n int;
  v jsonb := public.mi_sesion();
begin
  assert v is not null and not (v ->> 'activo')::boolean and v -> 'roles' = '[]'::jsonb,
    format('mi_sesion de un usuario dado de baja debe decir activo=false sin roles: %s', v);
  assert not public.has_rol('cajero'), 'FUGA: un usuario dado de baja conserva su rol';

  select count(*) into v_n from public.producto;
  assert v_n = 0, format('FUGA: un usuario dado de baja leyó %s producto(s)', v_n);
  select count(*) into v_n from public.venta;
  assert v_n = 0, format('FUGA: un usuario dado de baja leyó %s venta(s)', v_n);

  begin
    update public.cliente set telefono = '0' where tenant_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
    raise exception 'FUGA: un usuario dado de baja pudo escribir clientes';
  exception when insufficient_privilege then null;
  end;

  -- La RPC de cobro no exige rol y salta RLS: la frena el trigger.
  begin
    perform public.crear_venta(
      null,
      jsonb_build_array(jsonb_build_object('producto_id', 'a5000000-0000-0000-0000-000000000005', 'cantidad', 1)),
      jsonb_build_array(jsonb_build_object('forma', 'efectivo', 'monto', 3000, 'recibido', 3000)),
      'dddddddd-dddd-dddd-dddd-0000000000c1'::uuid
    );
    raise exception 'FUGA: un usuario dado de baja pudo cobrar con crear_venta()';
  exception when insufficient_privilege then null;
  end;

  begin
    perform public.limpiar_revocacion_pin_propio();
    raise exception 'FUGA: un usuario dado de baja pudo reactivar su PIN local';
  exception when insufficient_privilege then null;
  end;
end $$;

-- (5) El dueño lo reactiva y vuelve a operar.
reset role;
select set_config('request.jwt.claims',
  '{"role":"authenticated","sub":"00000000-0000-0000-0000-0000000000da","app_metadata":{"tenant_id":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa"}}', true);
set local role authenticated;
select public.cambiar_activo_usuario('00000000-0000-0000-0000-00000000000c', true);

reset role;
select set_config('request.jwt.claims',
  '{"role":"authenticated","sub":"00000000-0000-0000-0000-00000000000c","app_metadata":{"tenant_id":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa"}}', true);
set local role authenticated;
do $$
declare v_n int;
begin
  select count(*) into v_n from public.producto;
  assert v_n > 0, 'el usuario reactivado debe volver a ver el catálogo';
  assert public.has_rol('cajero'), 'el usuario reactivado debe recuperar su rol';
end $$;

-- (6) Estructural: TODA tabla de public con RLS lleva la policy restrictiva
--     y el trigger de usuario activo. Una tabla nueva sin ellos truena aquí.
reset role;
do $$
declare v_faltan text;
begin
  select string_agg(c.relname, ', ' order by c.relname) into v_faltan
  from pg_class c
  join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and c.relkind = 'r' and c.relrowsecurity
    and (
      not exists (select 1 from pg_policies p
                  where p.schemaname = 'public' and p.tablename = c.relname
                    and p.policyname = 'usuario_activo' and p.permissive = 'RESTRICTIVE')
      or not exists (select 1 from pg_trigger t
                     where t.tgrelid = c.oid and t.tgname = 'trg_exigir_usuario_activo')
    );
  assert v_faltan is null,
    format('Tablas sin policy usuario_activo o sin trigger trg_exigir_usuario_activo: %s', v_faltan);
end $$;

-- ============================================================================
-- Alta con código (9-dic-2026, 20261209000010_alta_con_codigo.sql): el dueño
-- crea su cuenta y su tienda con un código de un solo uso, y da de alta a sus
-- empleados con códigos que genera él.
-- ============================================================================
reset role;
select set_config('request.jwt.claims', '', true);
do $$
declare
  v_cod      text;
  v_dueno    uuid := 'c0de0000-0000-4000-8000-0000000000d1';
  v_cajera   uuid := 'c0de0000-0000-4000-8000-0000000000c1';
  v_id       uuid;
  v_app      jsonb;
  v_user     jsonb;
  v_tenant   uuid;
  v_n        int;
begin
  -- El código sale con su formato y solo se guarda su huella.
  v_cod := brasa_alta.crear_codigo_tienda('prueba', 14);
  assert v_cod ~ '^T[A-HJKMNP-Z2-9]{3}-[A-HJKMNP-Z2-9]{4}-[A-HJKMNP-Z2-9]{4}-[A-HJKMNP-Z2-9]{4}$',
    format('alta: formato de código inesperado: %s', v_cod);
  assert not exists (select 1 from brasa_alta.codigo where huella ilike '%' || replace(v_cod, '-', '') || '%'),
    'FUGA: el código de alta se guardó en claro';

  -- Registro del dueño: minúsculas y sin guiones también vale.
  insert into auth.users (id, email, raw_user_meta_data) values
    (v_dueno, 'duena@nueva.test',
     jsonb_build_object('codigo_alta', lower(replace(v_cod, '-', '')), 'tienda', '  Abarrotes Nueva ', 'nombre', 'Dueña Nueva'));
  select raw_app_meta_data, raw_user_meta_data into v_app, v_user from auth.users where id = v_dueno;
  v_tenant := (v_app ->> 'tenant_id')::uuid;
  assert v_tenant is not null and v_app ->> 'rol' = 'dueno_admin', 'alta: el dueño debe quedar con tienda y rol en app_metadata';
  assert not (v_user ? 'codigo_alta') and not (v_user ? 'tienda'), 'FUGA: el código se quedó en los metadatos del usuario';
  assert (select nombre from public.tenant where id = v_tenant) = 'Abarrotes Nueva', 'alta: la tienda debe llamarse como la escribió (sin espacios al borde)';
  assert (select count(*) from public.sucursal where tenant_id = v_tenant) = 1, 'alta: la tienda nueva lleva una sucursal';
  assert (select count(*) from public.rol where tenant_id = v_tenant) = 2, 'alta: la tienda nueva lleva sus dos roles';
  assert exists (select 1 from public.perfil where id = v_dueno and tenant_id = v_tenant and nombre = 'Dueña Nueva' and activo),
    'alta: falta el perfil del dueño';
  assert exists (select 1 from public.usuario_rol ur join public.rol r on r.id = ur.rol_id
                  where ur.perfil_id = v_dueno and r.clave = 'dueno_admin' and r.tenant_id = v_tenant),
    'alta: el dueño debe tener el rol dueno_admin';

  -- El mismo código no sirve dos veces.
  begin
    insert into auth.users (id, email, raw_user_meta_data) values
      (gen_random_uuid(), 'otra@nueva.test', jsonb_build_object('codigo_alta', v_cod, 'tienda', 'Otra', 'nombre', 'Otra'));
    raise exception 'FUGA: un código de alta se usó dos veces';
  exception when sqlstate '22023' then null;
  end;

  -- Lo que hace Supabase Auth en el mismo registro (signup.go): guarda la
  -- identidad con los metadatos del registro y luego reescribe user_metadata
  -- y app_metadata con lo que trae en memoria (sin tienda ni rol). La tienda,
  -- el rol y el perfil deben sobrevivir, y el código no debe volver.
  insert into auth.identities (provider_id, user_id, identity_data, provider) values
    (v_dueno::text, v_dueno, jsonb_build_object('sub', v_dueno, 'email', 'duena@nueva.test',
       'codigo_alta', v_cod, 'tienda', 'Abarrotes Nueva', 'nombre', 'Dueña Nueva'), 'email');
  assert not exists (select 1 from auth.identities where user_id = v_dueno
                      and (identity_data ? 'codigo_alta' or identity_data ? 'tienda')),
    'FUGA: el código se quedó en la identidad';
  update auth.users
     set raw_user_meta_data = jsonb_build_object('sub', v_dueno, 'email', 'duena@nueva.test',
           'codigo_alta', v_cod, 'tienda', 'Abarrotes Nueva', 'nombre', 'Dueña Nueva'),
         raw_app_meta_data  = '{"provider":"email","providers":["email"]}'
   where id = v_dueno;
  select raw_app_meta_data, raw_user_meta_data into v_app, v_user from auth.users where id = v_dueno;
  assert (v_app ->> 'tenant_id')::uuid = v_tenant and v_app ->> 'rol' = 'dueno_admin' and v_app ->> 'provider' = 'email',
    format('alta: Supabase Auth borró la tienda del dueño al reescribir app_metadata: %s', v_app);
  assert not (v_user ? 'codigo_alta') and not (v_user ? 'tienda') and v_user ->> 'nombre' = 'Dueña Nueva',
    'FUGA: el código regresó a los metadatos del usuario';
  assert (select count(*) from public.perfil where id = v_dueno) = 1
     and (select count(*) from public.usuario_rol where perfil_id = v_dueno) = 1,
    'alta: reescribir los metadatos no debe duplicar perfil ni rol';
  assert (select count(*) from public.tenant where nombre = 'Abarrotes Nueva') = 1,
    'alta: reescribir los metadatos no debe crear otra tienda';

  -- Un código nuevo después no cambia al dueño de tienda ni se gasta.
  v_cod := brasa_alta.crear_codigo_tienda('no se gasta', 14);
  update auth.users set raw_user_meta_data = raw_user_meta_data
      || jsonb_build_object('codigo_alta', v_cod, 'tienda', 'Segunda')
   where id = v_dueno;
  assert ((select raw_app_meta_data from auth.users where id = v_dueno) ->> 'tenant_id')::uuid = v_tenant,
    'FUGA: un segundo código cambió de tienda a un usuario';
  assert (select usado_en from brasa_alta.codigo where huella = brasa_alta.huella(v_cod)) is null,
    'alta: un código mandado por quien ya tiene tienda no debe gastarse';

  -- Cuenta sin confirmar que se registró SIN código: Supabase Auth reusa la
  -- fila (UPDATE, no INSERT) cuando vuelve a registrarse con código.
  insert into auth.users (id, email, raw_user_meta_data) values
    ('c0de0000-0000-4000-8000-0000000000e1', 'tarde@nueva.test', '{"nombre":"Sin código"}');
  assert not exists (select 1 from public.perfil where id = 'c0de0000-0000-4000-8000-0000000000e1'),
    'alta: sin código no hay perfil';
  update auth.users
     set raw_user_meta_data = jsonb_build_object('codigo_alta', v_cod, 'tienda', 'Forrajes Tarde', 'nombre', 'Tardío'),
         raw_app_meta_data  = '{"provider":"email","providers":["email"]}'
   where id = 'c0de0000-0000-4000-8000-0000000000e1';
  select raw_app_meta_data, raw_user_meta_data into v_app, v_user from auth.users where id = 'c0de0000-0000-4000-8000-0000000000e1';
  assert v_app ->> 'rol' = 'dueno_admin'
     and (select nombre from public.tenant where id = (v_app ->> 'tenant_id')::uuid) = 'Forrajes Tarde',
    'alta: la cuenta sin confirmar debe quedar con su tienda al registrarse con código';
  assert not (v_user ? 'codigo_alta'), 'FUGA: el código se quedó en los metadatos (cuenta reusada)';
  assert exists (select 1 from public.perfil where id = 'c0de0000-0000-4000-8000-0000000000e1' and nombre = 'Tardío'),
    'alta: falta el perfil de la cuenta reusada';
  assert (select usado_por from brasa_alta.codigo where huella = brasa_alta.huella(v_cod)) = 'c0de0000-0000-4000-8000-0000000000e1',
    'alta: el código debe quedar gastado por la cuenta reusada';

  -- Ni uno inventado, ni uno vencido.
  begin
    insert into auth.users (id, email, raw_user_meta_data) values
      (gen_random_uuid(), 'x@nueva.test', jsonb_build_object('codigo_alta', 'TAAA-BBBB-CCCC-DDDD', 'tienda', 'X', 'nombre', 'X'));
    raise exception 'FUGA: un código inventado creó una tienda';
  exception when sqlstate '22023' then null;
  end;
  v_cod := brasa_alta.crear_codigo_tienda('vencido', 1);
  update brasa_alta.codigo set expira_en = now() - interval '1 second' where huella = brasa_alta.huella(v_cod);
  begin
    insert into auth.users (id, email, raw_user_meta_data) values
      (gen_random_uuid(), 'y@nueva.test', jsonb_build_object('codigo_alta', v_cod, 'tienda', 'Y', 'nombre', 'Y'));
    raise exception 'FUGA: un código vencido creó una tienda';
  exception when sqlstate '22023' then null;
  end;

  -- Sin código no pasa nada (los usuarios que crean los scripts).
  insert into auth.users (id, email) values ('c0de0000-0000-4000-8000-0000000000f1', 'script@nueva.test');
  assert not coalesce((select raw_app_meta_data from auth.users where id = 'c0de0000-0000-4000-8000-0000000000f1') ? 'tenant_id', false),
    'alta: un usuario sin código no debe recibir tienda';

  -- Un usuario de los scripts (ya trae tienda) que manda un código no lo gasta.
  v_cod := brasa_alta.crear_codigo_tienda('script', 14);
  insert into auth.users (id, email, raw_app_meta_data, raw_user_meta_data) values
    ('c0de0000-0000-4000-8000-0000000000f2', 'script2@nueva.test',
     jsonb_build_object('tenant_id', v_tenant, 'rol', 'cajero'),
     jsonb_build_object('codigo_alta', v_cod, 'tienda', 'Nunca', 'nombre', 'Script'));
  assert (select usado_en from brasa_alta.codigo where huella = brasa_alta.huella(v_cod)) is null
     and not exists (select 1 from public.tenant where nombre = 'Nunca'),
    'alta: un usuario que ya tiene tienda no debe gastar códigos';

  -- Nadie con sesión ve los códigos.
  assert not has_schema_privilege('authenticated', 'brasa_alta', 'usage'), 'FUGA: authenticated puede entrar a brasa_alta';
  assert not has_schema_privilege('anon', 'brasa_alta', 'usage'), 'FUGA: anon puede entrar a brasa_alta';

  -- El dueño nuevo genera un código de empleado...
  perform set_config('request.jwt.claims', jsonb_build_object('role', 'authenticated', 'sub', v_dueno,
    'app_metadata', jsonb_build_object('tenant_id', v_tenant))::text, true);
  set local role authenticated;
  v_cod := public.crear_codigo_empleado('Cajera Ana') ->> 'codigo';
  assert v_cod like 'E%', 'alta: el código de empleado empieza con E';
  select count(*) into v_n from public.codigos_empleado_pendientes();
  assert v_n = 1, 'alta: el dueño debe ver su código pendiente';
  begin
    perform public.crear_codigo_empleado('   ');
    raise exception 'alta: un código de empleado sin nota no debería crearse';
  exception when sqlstate '22023' then null;
  end;
  reset role;
  perform set_config('request.jwt.claims', '', true);

  -- ...y la cajera lo usa: entra a ESA tienda como cajero (la tienda que
  -- escriba se ignora).
  insert into auth.users (id, email, raw_user_meta_data) values
    (v_cajera, 'ana@nueva.test', jsonb_build_object('codigo_alta', v_cod, 'tienda', 'Ignorada', 'nombre', 'Ana'));
  select raw_app_meta_data into v_app from auth.users where id = v_cajera;
  assert (v_app ->> 'tenant_id')::uuid = v_tenant and v_app ->> 'rol' = 'cajero', 'alta: la cajera debe quedar en la tienda del dueño';
  assert not exists (select 1 from public.tenant where nombre = 'Ignorada'), 'FUGA: un código de empleado creó una tienda';
  assert exists (select 1 from public.usuario_rol ur join public.rol r on r.id = ur.rol_id
                  where ur.perfil_id = v_cajera and r.clave = 'cajero' and r.tenant_id = v_tenant),
    'alta: la cajera debe tener el rol cajero';

  -- La cajera no genera códigos.
  perform set_config('request.jwt.claims', jsonb_build_object('role', 'authenticated', 'sub', v_cajera,
    'app_metadata', jsonb_build_object('tenant_id', v_tenant))::text, true);
  set local role authenticated;
  begin
    perform public.crear_codigo_empleado('Otro');
    raise exception 'FUGA: una cajera generó un código de empleado';
  exception when insufficient_privilege then null;
  end;
  reset role;

  -- El dueño de OTRA tienda no ve ni cancela los códigos de ésta.
  perform set_config('request.jwt.claims', jsonb_build_object('role', 'authenticated', 'sub', v_dueno,
    'app_metadata', jsonb_build_object('tenant_id', v_tenant))::text, true);
  set local role authenticated;
  perform public.crear_codigo_empleado('Para cancelar');
  reset role;
  select id into v_id from brasa_alta.codigo where nota = 'Para cancelar';
  perform set_config('request.jwt.claims', '{"role":"authenticated","sub":"00000000-0000-0000-0000-0000000000da","app_metadata":{"tenant_id":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa"}}', true);
  set local role authenticated;
  select count(*) into v_n from public.codigos_empleado_pendientes();
  assert v_n = 0, 'FUGA: el dueño de otra tienda ve códigos ajenos';
  begin
    perform public.cancelar_codigo_empleado(v_id);
    raise exception 'FUGA: el dueño de otra tienda canceló un código ajeno';
  exception when sqlstate '22023' then null;
  end;
  reset role;

  -- Cancelar un código lo deja inservible.
  perform set_config('request.jwt.claims', jsonb_build_object('role', 'authenticated', 'sub', v_dueno,
    'app_metadata', jsonb_build_object('tenant_id', v_tenant))::text, true);
  set local role authenticated;
  perform public.cancelar_codigo_empleado(v_id);
  select count(*) into v_n from public.codigos_empleado_pendientes();
  assert v_n = 0, 'alta: el código cancelado ya no debe estar pendiente';
  reset role;
  perform set_config('request.jwt.claims', '', true);
end $$;

reset role;
rollback;
-- Si llegó aquí sin EXCEPTION, el aislamiento RLS multi-tenant funciona.
