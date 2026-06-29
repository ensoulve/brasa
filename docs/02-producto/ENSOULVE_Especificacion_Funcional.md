# ENSOULVE Brasa — Especificación Funcional del Sistema de Restaurante

**Objetivo:** construir un sistema de restaurante **nuevo, moderno y en la nube** para Lalo's Birria (y futuros clientes), que se sienta **familiar desde el primer día** —como el sistema que ya usan— pero sea más fácil, bonito y poderoso, con cosas que el software tradicional ni siquiera tiene.
*Documento interno de construcción. Fecha: 25 de junio de 2026.*

---

## 0. Principio rector: familiar pero nuevo y mejor

Lalo's Birria y la mayoría de los restaurantes en México **ya saben usar Soft Restaurant**. Lo tomamos **como referencia de familiaridad**, no como algo a copiar: el objetivo es **vender un producto nuevo**, no clonar ni piratear el de nadie.

> **Mismos nombres, mismos flujos, sistema nuevo y mejor.** Respetamos su lógica y su vocabulario (turno, comanda, corte X/Z, mesa, folio) para que la curva de aprendizaje sea **de una tarde**, y lo construimos de cero en la nube: más rápido, más bonito, multi-dispositivo, y con módulos modernos (menú digital con pedidos, IA de voz, WhatsApp) que su sistema de siempre no tiene.

Cuatro compromisos:
1. **Cero sorpresas:** quien ya usó un POS tradicional encuentra cada función donde la espera y con el mismo nombre.
2. **Nuevo y mejor, no una copia:** es software propio de ENSOULVE, moderno y a la medida — se *siente* familiar, pero es claramente superior.
3. **Lo nuevo es opcional y obvio:** las mejoras (WhatsApp, tablero en vivo, iPhone, menú digital, IA de voz) se sienten como "ah, qué bueno", no como "¿y esto cómo se usa?".
4. **Capacitación de 1 sesión** + guía rápida + soporte local en Mazatlán.

Este documento recorre **todo** el sistema, módulo por módulo, con la terminología familiar del POS tradicional y, en cada punto, **cómo lo mejoramos (➕)**.

---

## 1. Acceso, usuarios y seguridad

**Como en SR:**
- Inicio de sesión por **usuario y contraseña**.
- **Perfiles de seguridad** (permisos por rol: cajero, mesero, gerente, administrador).
- **Cambiar contraseña** y **asignar huella digital** para autorizaciones (cancelaciones, descuentos, cortesías).
- Bitácora del sistema (quién hizo qué).

**➕ Mejora ENSOULVE:**
- Acceso rápido por **PIN** o **biometría del dispositivo** (huella/Face ID del cel o tablet) — más rápido que teclear contraseña.
- Permisos finos por rol, configurables desde el panel sin instalar nada.
- Bitácora consultable desde el celular del dueño.

---

## 2. Configuración (instalación inicial)

Replicamos toda la configuración de SR, pero la hacemos desde un **panel web** guiado (no archivos ni red local).

### 2.1 Configuración general (equivalente a "CONFIGURACIÓN GENERAL" de SR)
- **Datos de la empresa** (nombre, logo, dirección, RFC).
- **Punto de Venta I y II** (comportamiento de la venta, propinas sugeridas, redondeos).
- **Meseros / repartidores** (alta, claves).
- **Impuestos** (IVA, IEPS), **Caja**, **Propinas**, **Horario de turnos**.
- **Nomenclatura** (cómo se llaman las cosas: "mesa", "cuenta", "folio").
- **Encuestas**, **Inventarios**, **Facturación**, **Seguridad**.

### 2.2 Estaciones (equivalente a "CONFIGURACIÓN DE ESTACIONES")
- **Impresoras de punto de venta** (tickets) e **impresoras de comandas** (cocina).
- **Periféricos** (cajón de dinero, lector de código de barras, báscula).
- **Aspecto** (imagen de fondo, tema).

### 2.3 Catálogos base de configuración
- **Áreas de venta** (comedor, terraza, barra, para llevar).
- **Áreas de impresión de comandas** (cocina, parrilla, barra).
- **Formas de pago** (efectivo, tarjeta, transferencia, vales) con **prioridad** y **agrupador**.
- **Folios y series** de punto de venta y de facturación.
- **Formatos de impresión** (ticket, comanda de producción, factura).

**➕ Mejora ENSOULVE:**
- Toda la configuración desde un **asistente web**; el dueño cambia el menú o precios **desde el celular**.
- **Impresión sin red local complicada:** puente de impresión / impresoras de red ESC-POS, configurado por nosotros.
- Plantillas de ticket y comanda con el **branding del restaurante**.

---

## 3. Catálogos del sistema

### 3.1 Productos
- **Grupos y subgrupos de productos** (con prioridad y visualización en pantalla).
- **Productos para venta**, con:
  - Datos principales y **varios** (clave, precio, área de impresión).
  - **Comentarios de preparación** y **paquetes**.
  - **Producto compuesto** (combos / productos que arman otros).
  - **Receta** (insumos que descuenta del inventario).
  - **Almacén para ventas** (de dónde descuenta).
  - **Precios de promoción** y **monitor de producción**.
  - **Puntos para monedero electrónico**.
  - **Imagen del artículo**.
- **Motivos de cancelación de productos**.
- **Aumentos de precios** masivos y **captura masiva de recetas**.

### 3.2 Personas
- **Meseros y repartidores**.
- **Clientes:** tipos de cliente, clientes, **colonias** y **zonas de servicio a domicilio**.
- **Proveedores:** tipos de proveedor, proveedores, bancos.
- **Comisionistas externos** y **tipos de reservaciones**.

### 3.3 Insumos e inventario (materia prima)
- **Unidades de medida**, **clasificación**, **grupos de insumos**, **insumos**.
- **Presentaciones** (pieza, caja, kilo).
- **Insumos elaborados** (sub-recetas).
- **Almacenes** y **conceptos de movimientos de almacén**.

### 3.4 Mesas
- **Tipos de mesas** y **mesas** (para armar el mapa).

**➕ Mejora ENSOULVE:**
- Misma estructura, pero edición **en vivo** y búsqueda instantánea.
- Carga inicial del menú la hacemos nosotros en la instalación (el cliente llega con todo cargado).
- **Foto real** en cada producto y **favoritos** para los más vendidos (birria, consomé, tacos).

---

## 4. Módulo de Ventas (la operación de todos los días)

Esta es la pantalla donde vive el cajero/mesero. Replicamos exactamente las operaciones de SR.

### 4.1 Caja (manejo del turno y el efectivo)
- **Apertura de turno** (con fondo de caja).
- **Cierre de turno**.
- **Registrar / modificar propina en efectivo** y **pagar propinas de mesero**.
- **Retiros y depósitos de efectivo**.
- **Corte de caja X** (parcial, no cierra el turno).
- **Corte de caja Z** (diario, cierra el turno).
- **Cierre diario**.
- **Abrir cajón de dinero**.

**➕ Mejora:** corte X/Z en pantalla **+ PDF**, envío automático por **WhatsApp/correo**, desglose por forma de pago y detección de **faltante/sobrante**. El dueño ve el corte desde su casa.

### 4.2 Servicio comedor (mesas)
Flujo idéntico al de SR:
1. **Mapa de mesas** con colores por estado (libre / ocupada / cuenta impresa) y, por mesa, **consumo, tiempo desde apertura y desde la última orden**.
2. **Abrir mesa** → asignar mesero y número de comensales.
3. **Capturar orden:** grupo → producto → **cantidad, modificadores y comentarios de preparación**.
4. **Enviar comanda** a la(s) área(s) de impresión / cocina.
5. **Opciones de la cuenta:**
   - **Dividir cuenta** (por partes iguales o por producto).
   - **Juntar mesas**.
   - **Cambiar de mesa** / **transferir**.
   - **Cambio de mesero**.
   - **Descuentos, cancelaciones y cortesías** (con autorización / huella).
   - **Propina** (cargo a la cuenta).
6. **Imprimir nota de consumo**.
7. **Cobrar:** seleccionar **forma(s) de pago** (efectivo, tarjeta, combinado), calcular **cambio**, registrar **propina**.
8. **Facturar** (opcional).

**➕ Mejora:**
- **Alerta de "mesa olvidada"** (mucho tiempo sin orden o sin cobrar).
- Dividir cuenta **por comensal arrastrando productos**.
- Propina **sugerida** en %.
- **Ticket digital por WhatsApp** además del impreso.
- Todo en **tiempo real**: si dos meseros tocan la misma mesa, no se pisan.

### 4.3 Servicio a domicilio
Como en SR:
- Captura de **cliente** (con su historial), **dirección** y **colonia/zona**.
- **Zonas de servicio a domicilio** con **cargo adicional automático**.
- Asignación a **repartidor**.

**➕ Mejora:** se conecta con nuestra **Central de Pedidos (Call Center)**; **estados en vivo** (recibido → cocina → en camino → entregado); **aviso al cliente por WhatsApp**; mapa de la zona.

### 4.4 Servicio rápido (mostrador / para llevar)
- **Pantalla de captura para servicio rápido** (sin mesa), pensada para volumen.

**➕ Mejora:** modo mostrador de **un toque**, fila de pedidos numerada (ideal para birria para llevar en hora pico).

### 4.5 Facturación (desde ventas)
- **Facturas**, **factura rápida de 1 folio**, **facturar 1 folio en varias facturas**, **folios pendientes por facturar**.
- **Cuentas por cobrar**, **imprimir/reimprimir notas de consumo**.
- **Abonar saldo a monedero electrónico**.

**➕ Mejora:** **autofactura por QR** en el ticket; facturación vía **PAC**. *(Fase 3.)*

---

## 5. Cocina — Comandero y Monitor (KDS)

**Como en SR (módulo Comandero):**
- **Pantalla principal** y **pantalla de captura**: abrir mesa, **consultar precios**, **"mi venta"**, **opciones de cuenta** desde la tablet del mesero.
- Las comandas llegan a las **áreas de impresión / monitor de producción** de cocina.

**➕ Mejora:**
- **Comandero web** en **iPhone, iPad, Android o el cel del mesero** (SR solo es Android).
- **Monitor de cocina (KDS)** en cualquier pantalla, con **tiempos por platillo**, **alertas de demora**, marcar "listo" y enrutar a cocina/barra/parrilla.

---

## 6. Operaciones, compras e inventario

Replicamos el módulo de operaciones de SR completo:

### 6.1 Gastos y cuentas
- **Tipos de gastos** y **gastos**.
- **Cuentas por cobrar** (consulta).
- **Cuentas por pagar:** saldos por proveedor, **abonar a compra**, consulta de abonos.
- **Pago de comisiones de agentes**.
- **Cortesías con tarjetas de monedero** (catálogo y administración).

### 6.2 Compras e inventario
- **Pedidos** (consultar / autorizar).
- **Órdenes de compra** y **compras**.
- **Movimientos de almacén** y **traspasos entre almacenes**.
- **Inventario físico** y reimpresión de movimientos.
- **Elaboración de insumos** (insumos elaborados / sub-recetas).
- **Desperdicios** (de productos y de insumos elaborados).
- **Explosión de insumos** (cuánta materia prima consume la venta).
- **Costos de insumo por proveedor** y proveedores bloqueados.
- **Inventario pendiente por descargar**.

**➕ Mejora:** **alertas de reabasto al celular**, **costeo por platillo en vivo**, **sugerencia de compra** según lo que se vendió, y recosteo automático. Mismo poder que SR, sin que sea un dolor de cabeza.

---

## 7. Monitores y consultas (en vivo)

**Como en SR:**
- **Monitor de ventas**, **consultar precios**, **consultar turnos abiertos**, **consulta de cuentas**, **consulta de facturas**, **consulta de retiros y depósitos**, **saldo de tarjetas**.

**➕ Mejora:** un **tablero en vivo** (estilo Analytics, que en SR es add-on de pago) con ventas del día, productos top, horas pico y ticket promedio — **visible desde el celular del dueño** en cualquier momento.

---

## 8. Facturación electrónica y fiscal (CFDI)

**Como en SR:**
- **Facturas** y **notas de crédito**, reportes de nota de crédito.
- **Finalizar boletas incompletas**, impresora fiscal.
- **AutoFactura** (en SR solo Pro): el cliente se factura solo.

**➕ Mejora:** integración con un **PAC** (Facturapi/Facturama), **autofactura por QR** en el ticket. *(Va en Fase 3; el cliente paga sus timbres SAT.)*

---

## 9. Reportes (más de 50, como SR)

Replicamos las familias de reportes de SR:
- **Reportes de ventas** (por área, servicio, horario, producto, mesero, forma de pago, ticket promedio).
- **Reportes de caja** (cortes, retiros/depósitos, propinas).
- **Reportes de compras**.
- **Reportes de almacén** (existencias, kardex, inventario físico).
- **Reportes de costos**.
- **Reportes de cuentas por pagar**.
- **Reportes de contabilidad** (cuentas contables, departamentos de ventas, pólizas).

**➕ Mejora:** además del listado clásico, **tablero visual en vivo**, **filtros**, **exportar a Excel/PDF**, comparativos (semana vs semana) y acceso **desde el celular**.

---

## 10. Administración del sistema

**Como en SR:**
- **Usuarios** y **perfiles de seguridad**, cambiar contraseña, asignar huella.
- **Base de datos:** respaldar, recuperar, reindexar/compactar, arreglar base dañada.
- **Exportar / importar** catálogos y ventas.
- **Herramientas para administradores:** exportar movimientos, recosteo, corregir turnos, bitácora, recálculo de totales.
- **Soporte técnico** e información del sistema.

**➕ Mejora:** **respaldos automáticos diarios en la nube** (nada de respaldar a mano ni miedo a que se dañe la base local). Soporte **local en Mazatlán** incluido, no por bolsa de horas.

---

## 11. Módulo extra que SR NO tiene: Central de Pedidos (Call Center)

Nuestro diferenciador, pensado para birria con mucho domicilio:
- Captura del pedido telefónico/WhatsApp en **una sola pantalla**.
- **Identificación del cliente** al teclear el teléfono (nombre, dirección, pedidos frecuentes).
- **CRM** con direcciones guardadas y clientes recurrentes.
- **Asignación a repartidor** y estados en vivo.
- **Tablero de pedidos del día**.
- **Conectado** al Punto de Venta y a la cocina (no es un sistema aparte).

---

## 11.1 Menú Digital con pedidos (cara al cliente)

Un menú en línea con la marca del restaurante, **con fotos**, que el cliente abre desde su celular sin instalar nada. Dos modos, mismo sistema:

**En la mesa (QR):**
- El comensal escanea el QR de la mesa, ve el menú con fotos, descripciones y precios.
- **Pide desde su celular**; la orden entra a la **cuenta de su mesa** y a la cocina (KDS), con sus modificadores (con/sin, extras).
- Puede **llamar al mesero** o pedir la cuenta desde el menú.

**En línea (domicilio / para recoger):**
- El cliente arma su pedido, elige **zona de entrega** (con cargo automático) u opción "paso por él".
- Paga en línea (tarjeta/transferencia/link) o contra entrega.
- El pedido cae en la **Central de Pedidos** y en la cocina **ya capturado** (nadie lo recaptura).

**Administración (dueño):**
- Edita menú, precios, fotos y "agotado" **desde el celular**; el cambio es instantáneo.
- Catálogo, modificadores e inventario son **los mismos** del POS (un solo lugar, sin duplicar).
- **Link propio** y QR para compartir en redes/WhatsApp.

**➕ Mejora ENSOULVE:** vender más sin contratar más gente; el cliente se autoatiende y el pedido llega listo a cocina. *(Base en Fase 1 —menú QR—; pedidos en línea y pago en Fase 2.)*

---

## 11.2 Agente de IA de voz (contesta llamadas y toma pedidos solo)

El módulo más moderno: una **IA de voz** que **atiende el teléfono del restaurante** y **toma el pedido conversando** en español natural, 24/7. Es el "siguiente nivel" de la Central de Pedidos: lo que un humano hace en una pantalla, aquí lo hace la IA hablando con el cliente.

**Qué hace:**
- **Contesta toda llamada** (hora pica, noche, cerrado) — **ninguna llamada/pedido se pierde**.
- **Identifica al cliente por su número** (mismo CRM): lo saluda por su nombre, ya conoce su dirección y sus pedidos frecuentes ("¿le mando lo de siempre?").
- **Toma el pedido**: entiende lenguaje natural, **sugiere extras** (consomé, tortillas, bebida), maneja modificadores, confirma **dirección, total y tiempo estimado**.
- **Crea el pedido en el sistema**: entra al **tablero de la Central de Pedidos**, a la cocina (KDS) y al POS, ya capturado y asignable a repartidor.
- **Confirma por WhatsApp** al cliente (resumen + estados: recibido → cocina → en camino → entregado).
- **Atiende varias llamadas a la vez** y **escala a una persona** cuando el caso se complica (reclamo, algo fuera de menú).

**Configuración (dueño):**
- Voz, nombre y "personalidad" del agente; horarios en que contesta (siempre, o solo cuando nadie toma la llamada).
- Reglas: zonas que atiende, mínimos de pedido, productos agotados (toma del mismo inventario).
- **Tablero de llamadas**: escucha/lee transcripción, pedidos generados por IA, tasa de conversión, motivos de escalamiento.

**Arquitectura (técnico):** telefonía (número/SIP o WhatsApp Business) → **speech-to-text** → modelo conversacional con las herramientas del sistema (consultar menú, CRM, crear pedido) → **text-to-speech**. Se aísla en un **adaptador** para poder cambiar de proveedor de voz/telefonía sin tocar el resto.

**➕ Mejora ENSOULVE:** *"como una recepcionista que nunca se cansa, nunca se equivoca con la dirección y atiende a diez personas a la vez."* El **costo de minutos/telefonía** del proveedor corre como consumo del cliente (igual que los timbres del SAT); el módulo va incluido. *(Va en Fase 2–3.)*

---

## 12. Lo que mejoramos sobre Soft Restaurant (resumen)

| Tema | Soft Restaurant | ENSOULVE |
|---|---|---|
| Plataforma | Windows local, servidor + estaciones | **Nube**, desde cualquier lado |
| Dispositivos | PC Windows; comandero solo Android | **iPhone, iPad, Android, PC** en navegador |
| Estaciones | Cobra por nodos (2 o 10) | **Sin límite** |
| Módulos extra | Móvil, KDS, Analytics, Delivery, etc. **se pagan** | **Todo incluido** |
| Respaldos | Manuales / locales | **Automáticos en la nube** |
| Soporte | Bolsa de horas | **Local incluido** |
| Internet | Local (offline) | **Nube + modo offline** |
| Avisos | Correo | **WhatsApp + correo** |
| Tablero en vivo | Add-on (Analytics) | **Incluido** |
| Call Center | No existe | **Incluido** |
| Menú digital con pedidos | No / muy básico | **Incluido** (QR en mesa + en línea, con fotos y marca) |
| IA de voz que toma llamadas | **No existe** | **Incluida** (contesta y toma pedidos sola, 24/7) |
| Hardware | PCs y servidor propios | **Corre en lo que ya tienen** |

---

## 13. Familiaridad y curva de aprendizaje (clave para Lalo's Birria)

Cómo logramos que **no batallen ni un día**:

1. **Mismo vocabulario:** turno, comanda, corte X/Z, folio, mesa, cuenta, área de impresión, monedero. Nada se llama distinto.
2. **Mismos flujos:** abrir mesa → capturar → comanda → cuenta → cobrar. Igual que ya lo hacen.
3. **Mismo orden de menús:** ventas, catálogos, operaciones, reportes, configuración — en los mismos lugares.
4. **Migración de su menú actual:** llegamos con todos sus productos, precios y áreas ya cargados (idealmente importados de su Soft Restaurant).
5. **Capacitación de 1 sesión** + **guía rápida ilustrada** + **soporte local** en Mazatlán.
6. **Lo nuevo, escondido hasta que se necesita:** WhatsApp, tablero, iPhone y alertas se activan solos; no estorban a quien solo quiere cobrar rápido.

> En una frase para el cliente: **"Es tu Soft Restaurant de siempre, pero en la nube, en tu celular, más bonito y sin pagar extras — y si algo falla, estamos aquí mismo en Mazatlán."**

---

## Fuentes

- Manual de referencia Soft Restaurant (índice y módulos).
- Ver también: `Investigacion_Soft_Restaurant.md` y `ENSOULVE_Plan_Todo_Incluido.md`.
