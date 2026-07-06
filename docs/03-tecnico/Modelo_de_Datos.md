# ENSOULVE Brasa — Modelo de Datos

**Entidades y relaciones del sistema.** Acompaña a `Arquitectura_Tecnica.md`.
*Documento técnico de planeación. Fecha: 25 de junio de 2026.*

---

## 0. Reglas generales

> 📐 **Plataforma multi-giro:** el modelo de abajo describe el **vertical Restaurante** (el primero). El `tenant` lleva **`tipo_negocio`/`familia`** (ver §1) que determina qué módulos y entidades aplican. Las entidades específicas de **Comercio** (abarrotes/forrajes/retail) se listan en **§12** y se diseñan extensibles desde ya. Marco: [../02-producto/Plataforma_y_Verticales.md](../02-producto/Plataforma_y_Verticales.md).

- **Todo lleva `tenant_id`** (el negocio: restaurante, tienda, etc.) → aislamiento multi-tenant por Row-Level Security.
- **Todo lleva** `id`, `created_at`, `updated_at`; las entidades operativas llevan `sucursal_id`.
- **Borrado lógico** (`activo`/`deleted_at`) en catálogos, no borrado físico (historial fiscal/operativo).
- **Dinero** en enteros (centavos) o decimal exacto; nunca float.
- Nomenclatura familiar a Soft Restaurant (cuenta, comanda, turno, folio, corte) para coherencia con la Especificación.

---

## 1. Tenant y organización

| Entidad | Campos clave | Relaciones |
|---|---|---|
| **tenant** (negocio) | nombre, rfc, logo, marca, contacto, plan, estado_suscripción, **`tipo_negocio`** (giro: abarrotes, forrajes, restaurante…), **`familia`** (restaurante/comercio/servicios), **`modulos_activos`** (flags: mesas, KDS, fiado, peso, citas…) | 1—N sucursales, usuarios, todo |
| **sucursal** | nombre, dirección, teléfono, zona_horaria | pertenece a tenant; 1—N estaciones, áreas, mesas |
| **suscripción** | plan, fecha_inicio, mes_gratis, estado, permanencia | 1—1 con tenant |

---

## 2. Usuarios, roles y seguridad

| Entidad | Campos clave | Relaciones |
|---|---|---|
| **usuario** | nombre, email/usuario, hash_contraseña, pin, webauthn, activo | N—N con rol; 1—N turnos, acciones |
| **rol** | nombre (cajero, mesero, gerente, admin, dueño, cocina, repartidor) | N—N con permiso |
| **permiso** | clave (p. ej. `cobrar`, `cancelar`, `descuento`, `ver_reportes`, `editar_menu`) | — |
| **bitacora** (log) | usuario_id, acción, entidad, antes/después, timestamp | referencia a usuario |

*(Matriz rol×permiso se detalla en el doc de roles/permisos.)*

---

## 3. Configuración y catálogos base

| Entidad | Campos clave | Relaciones |
|---|---|---|
| **area_venta** | nombre (comedor, terraza, barra, para llevar), cargo_automático | 1—N mesas |
| **area_impresion** | nombre (cocina, barra, parrilla) | referida por productos/comandas |
| **estacion** | nombre, tipo (caja/comandero), periféricos | 1—N impresoras |
| **impresora** | nombre, tipo (ticket/comanda), conexión, area_impresion_id | — |
| **forma_pago** | nombre (efectivo, tarjeta, transferencia, vale), prioridad, agrupador | usada en pagos |
| **folio_serie** | tipo (venta/factura), serie, consecutivo | numeración de cuentas/folios |
| **impuesto** | nombre (IVA, IEPS), tasa | aplicado a productos |

---

## 4. Productos, modificadores e insumos

| Entidad | Campos clave | Relaciones |
|---|---|---|
| **grupo_producto** | nombre, prioridad, visible | 1—N productos |
| **producto** | nombre, clave, precio, area_impresion_id, imagen, compuesto?, favorito? | N—N modificadores; 1—N presentaciones; 1—N receta |
| **presentacion** | nombre (pieza, media, kg), precio | pertenece a producto |
| **grupo_modificador** | nombre (tipo de queso, extras), min/max, obligatorio? | 1—N modificadores |
| **modificador** | nombre, precio_extra | pertenece a grupo_modificador |
| **producto_compuesto** | producto_padre_id, componente_id, cantidad | combos/paquetes |
| **insumo** | nombre, unidad, stock_min/max, costo | usado en recetas |
| **receta** | producto_id, insumo_id, cantidad | descuenta inventario al vender |
| **almacen** | nombre | 1—N existencias/movimientos |
| **movimiento_almacen** | tipo (compra/traspaso/merma/producción), insumo, cantidad, costo | inventario |

---

## 5. Operación: turnos, cuentas, comandas, cobro

| Entidad | Campos clave | Relaciones |
|---|---|---|
| **turno** | usuario_id (cajero), fondo, apertura, cierre, estado | 1—N cuentas, movimientos_efectivo, cortes |
| **mesa** | número, área_venta_id, tipo, estado (libre/ocupada/impresa), x/y (mapa) | 1—N cuentas |
| **cuenta** | tipo (comedor/rápido/domicilio), mesa_id?, mesero_id, comensales, estado, subtotal, descuento, propina, total, folio | 1—N comandas, pagos |
| **comanda** | cuenta_id, area_impresion_id, hora, estado (enviada/en_prep/listo) | 1—N líneas |
| **linea_comanda** | producto_id, presentacion_id, cantidad, precio, comentario | N—N modificador_linea |
| **modificador_linea** | linea_id, modificador_id, precio | — |
| **pago** | cuenta_id, forma_pago_id, monto, cambio, referencia | pertenece a cuenta |
| **propina** | cuenta_id / mesero_id, monto, forma | — |
| **movimiento_efectivo** | turno_id, tipo (retiro/depósito), monto, motivo | — |
| **corte** | turno_id, tipo (X/Z), totales por forma_pago, faltante/sobrante, pdf | — |

---

## 6. Clientes, domicilio y Central de Pedidos (CRM)

| Entidad | Campos clave | Relaciones |
|---|---|---|
| **cliente** | nombre, teléfono (clave de búsqueda), tipo, notas | 1—N direcciones, pedidos |
| **direccion** | cliente_id, calle, colonia, zona_id, referencia, lat/lng | — |
| **zona** | nombre, cargo_envío, polígono/cobertura | 1—N direcciones |
| **repartidor** | nombre, estado (disponible/en_ruta) | 1—N pedidos |
| **pedido_domicilio** | cuenta_id, cliente_id, direccion_id, repartidor_id, estado (recibido→cocina→en_camino→entregado), origen (call center / menú / IA voz) | liga a cuenta |
| **estado_pedido_log** | pedido_id, estado, timestamp | trazabilidad |

---

## 7. Menú digital y pedidos en línea

| Entidad | Campos clave | Relaciones |
|---|---|---|
| **menu_publico** | tenant_id, slug/link, branding, activo | refleja productos/grupos |
| **sesion_qr** | mesa_id, token, abierta | liga pedido del comensal a su mesa |
| **pedido_online** | cliente?, tipo (mesa/domicilio/recoger), items, total, pago (contra entrega v1), estado | crea cuenta/pedido en el sistema |

---

## 8. Agente de IA de voz

| Entidad | Campos clave | Relaciones |
|---|---|---|
| **llamada_ia** | numero, cliente_id?, inicio/fin, resultado (pedido/escalada/colgó), grabación?, transcripción | puede generar pedido_domicilio |
| **config_agente** | voz, nombre, horarios_activo, reglas (zonas, mínimos), productos_agotados | por tenant |
| **metrica_ia** | fecha, llamadas, pedidos_sin_humano, perdidas, conversión | reporting |

---

## 9. Fidelización, reservaciones, encuestas (Fase 2)

| Entidad | Campos clave | Relaciones |
|---|---|---|
| **monedero** | cliente_id, saldo, puntos | 1—N movimientos_puntos |
| **movimiento_puntos** | tipo (acumula/canjea), monto | — |
| **gift_card** | código, saldo, estado | — |
| **reservacion** | cliente_id, mesa/área, fecha, personas, estado | — |
| **encuesta** | cuenta_id/cliente_id, respuestas, calificación | — |

---

## 10. Facturación CFDI (Fase 3)

| Entidad | Campos clave | Relaciones |
|---|---|---|
| **factura_cfdi** | cuenta_id/folio, uuid, pac (Facturapi), pdf/xml, estado, global? | liga a cuenta(s) |
| **datos_fiscales_cliente** | cliente_id, rfc, razón_social, régimen, cp, uso_cfdi | autofactura |
| **csd** | tenant_id, certificado_sello (seguro) | timbrado |

---

## 11. Mapa de relaciones (resumen)

```
tenant ─┬─ sucursal ─┬─ area_venta ── mesa ── cuenta ─┬─ comanda ── linea_comanda ── modificador_linea
        │            ├─ estacion ── impresora          ├─ pago
        │            └─ area_impresion                 └─ propina
        ├─ usuario ── rol ── permiso                   cuenta ── factura_cfdi (F3)
        ├─ turno ──┬─ cuenta                            cuenta ── pedido_domicilio ── repartidor
        │          ├─ movimiento_efectivo                         pedido_domicilio ── cliente ── direccion ── zona
        │          └─ corte (X/Z)                       cliente ── monedero / reservacion / datos_fiscales
        ├─ grupo_producto ── producto ─┬─ presentacion   producto ── receta ── insumo ── almacen ── movimiento_almacen
        │                              └─ grupo_modificador ── modificador
        ├─ menu_publico ── pedido_online                 llamada_ia ── pedido_domicilio
        └─ config_agente ── llamada_ia ── metrica_ia
```

---

## 12. Vertical Comercio (retail) — entidades específicas *(futuro: abarrotes, forrajes, ferretería…)*

> Solo aplican cuando `tenant.familia = comercio`. Reutilizan **tenant, sucursal, usuario, rol, turno, corte, forma_pago, folio_serie, impuesto, cliente, factura_cfdi** del núcleo. Se diseñan ahora para que el modelo nazca extensible; se construyen tras el vertical Restaurante.

| Entidad | Campos clave | Relaciones |
|---|---|---|
| **producto** *(extensión)* | + `codigo_barras` (SKU/EAN), `vendido_por` ('unidad' o 'peso'), `unidad_venta` (pieza/kg/gramo/metro/caja/saco/bulto), `precio_por_unidad`, `costo` | reusa producto del núcleo; sin receta/modificadores |
| **variante_producto** | producto_id, atributos (talla, color), codigo_barras propio, stock | ropa/boutique |
| **lote** | producto_id, lote, caducidad, cantidad | farmacia/perecederos; PEPS |
| **cuenta_credito** (fiado) | cliente_id, limite, saldo, estado | "la libreta" — abarrotes/forrajes |
| **movimiento_credito** | cuenta_credito_id, tipo (cargo/abono), monto, venta_id?, fecha | abonos y cargos del fiado |
| **proveedor** | nombre, contacto, rfc, condiciones_pago | 1—N compras |
| **compra** (entrada) | proveedor_id, folio, items, total, estado, fecha | suma a inventario; cuenta por pagar |
| **báscula** *(periférico)* | estacion_id, modelo, conexión | entrada de peso al cobro |

*Pantalla principal del vertical = cobro con **escáner/búsqueda** (no mapa de mesas). Detalle funcional pendiente de redactar cuando se active el vertical Comercio (ver Plataforma_y_Verticales.md §6).*

---

## Documentos relacionados
- `../02-producto/Plataforma_y_Verticales.md` — marco de verticales (qué entidad aplica a cada giro).
- `Arquitectura_Tecnica.md` — cómo se implementa (stack, multi-tenant, offline).
- `ENSOULVE_Especificacion_Funcional.md` — qué hace cada módulo (vocabulario SR).
- (Próximo) `Sitemap_y_Roles_Permisos.md` — pantallas y matriz rol×permiso.
