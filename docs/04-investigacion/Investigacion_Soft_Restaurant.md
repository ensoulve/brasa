# Investigación: Soft Restaurant

**Para:** ENSOULVE — definición de alcance y precios de nuestros sistemas
**Fecha:** 23 de junio de 2026
**Todos los precios en MXN y, salvo que se indique, NO incluyen IVA.**

---

## 1. Resumen ejecutivo

Soft Restaurant (de National Soft) es el sistema de punto de venta para restaurantes más usado en México. Es el "estándar" que conocen casi todos los restauranteros, por eso lo usamos como referencia.

Tres cosas clave que conviene tener claras:

1. **Es software de Windows que se instala localmente** (una computadora "servidor" + estaciones conectadas en red dentro del local). No nació en la nube.
2. **Ya casi no se vende "para siempre"**: el modelo fuerte es renta (mensual o anual) de la licencia. La licencia permanente existe pero empujan la renta y recomiendan actualizar cada año.
3. **El precio que anuncian es SOLO la licencia.** La instalación, la capacitación, el soporte, los módulos extra, la facturación y el hardware se pagan aparte. El costo real es bastante más alto que el número de la publicidad.

---

## 2. Cómo funciona

- **Plataforma:** solo Windows (Windows 10/11 Pro o Windows Server). **No funciona en Mac ni Linux.**
- **Arquitectura:** un equipo **servidor** + **estaciones** (cajas/comanderos) conectadas en **red local**. Funciona offline dentro del local.
- **Nodos = estaciones simultáneas.** La edición Lite permite 2; la Pro hasta 10 (más estaciones se compran por separado).
- **Licencia por sucursal:** una licencia es válida para un solo establecimiento a la vez.
- **Hardware lo pone el cliente:** PCs Windows, pantallas touch, impresoras térmicas y la red. No viene incluido.
- **Productos/insumos:** sin límite de cantidad. Imágenes en botones, lector de código de barras, cualquier impresora con driver de Windows.

### Requerimientos mínimos (los pone el restaurante)

| | Servidor | Estación (caja/comandero) |
|---|---|---|
| Procesador | Intel Core i3 (i5 recomendado) | Intel Dual Core 2 GHz |
| RAM | 4 GB (8 GB recomendado) | 4 GB (8 GB recomendado) |
| Disco | 64 GB (128 GB recomendado) | 20 GB |
| Sistema | Windows 10/11 Pro, Enterprise/LTSC o Windows Server 2022 | Windows 10/11 Pro |

---

## 3. Ediciones: Lite vs Professional

| | **Lite** | **Professional** |
|---|---|---|
| Para quién | Establecimientos pequeños | Mayor seguridad/rendimiento |
| Estaciones (nodos) | Hasta 2 | Hasta 10 |
| Punto de venta (comedor, rápido, domicilio) | Sí | Sí |
| Inventarios | Sí | Sí |
| Facturación electrónica | Sí | Sí |
| Reservaciones, fidelización, monitor de producción | Sí | Sí |
| **Mapa de mesas** | No | **Sí** |
| **AutoFactura** (el cliente factura desde casa) | No | **Sí** |
| **Corte de caja automático por correo** | No | **Sí** |

---

## 4. Qué incluye (funciones y módulos)

**Punto de venta**
- Modalidades: comedor, comida rápida, drive-thru y servicio a domicilio
- Abrir cuenta de mesa, dividir cuenta entre comensales, descuentos, promociones, cancelaciones
- Mapa de mesas (solo Pro)
- Cargos automáticos/adicionales por área de venta; varias áreas de venta configurables

**Inventarios y administración**
- Compras, ventas, proveedores, clientes, costos
- Insumos con stock mínimo/máximo, recetas, producción y explosión de insumos
- Almacenes: traspasos, mermas
- **Cuentas por pagar** a proveedores

**Reportes**
- Más de 50 reportes (ventas, caja, almacén, administración)
- Reporte de corte de caja automático por correo (solo Pro)
- Analytics: ventas en tiempo real + 16 reportes gerenciales (add-on)

**Facturación electrónica (CFDI)**
- El sistema está listo, pero **requiere contratar paquetes de timbres (CFDI) aparte**
- AutoFactura: el cliente genera su factura solo (solo Pro)

**Seguridad**
- Usuarios, permisos y contraseñas
- **Alertas antifraude** (incluso por WhatsApp en planes con notificaciones)

**Otros**
- Reservaciones y comisionistas
- Fidelización: monederos electrónicos, tarjetas de prepago, gift cards, bonificaciones
- Encuestas de satisfacción automáticas
- Notificaciones por WhatsApp (corte de caja, alertas, productos más vendidos)
- Tipo de cambio (dólar u otra moneda)

---

## 5. Add-ons (módulos que se pagan aparte)

- **Comandero Móvil (SR Móvil):** tomar comandas en tablet desde la mesa. **Es licencia adicional, se vende por separado.**
- **Monitor de Cocina (KDS):** ver órdenes en pantalla; la versión Pro divide y enruta a distintas áreas de cocina.
- **Delivery Hub / E-Delivery:** centraliza pedidos de apps de reparto y channel managers.
- **Analytics:** ventas en tiempo real y reportes gerenciales.

> Es común contratar paquetes de add-ons (ej. Analytics + Móvil + Delivery Hub). La instalación, capacitación y configuración de los add-ons se cotiza aparte.

---

## 6. Precios

### 6.1 Licencia del software (solo la licencia, + IVA)

| Edición | Renta mensual | Renta anual |
|---|---|---|
| **Lite** (2 nodos) | $650 / mes | $7,150 / año |
| **Professional** (10 nodos) | $950 / mes | $10,450 / año |

### 6.2 Paquetes de implementación (instalación + configuración, + IVA)

| Paquete | Incluye | Precio |
|---|---|---|
| **Básico** | Instalación en servidor + estación, drivers de impresoras, configuración general (hasta 2 equipos) | **$5,980** |
| **Estándar** | Lo del Básico + bolsa de 5 horas (hasta 4 equipos) | **$10,980** |
| **Profesional** | Lo del Estándar con bolsa de 10 horas (hasta 5 equipos) | **$19,890** |

### 6.3 Servicios individuales (+ IVA)

| Servicio | Precio |
|---|---|
| Instalación en equipo servidor | $980 |
| Instalación por estación "comandero" | $680 |
| Instalación de drivers de impresoras | $680 |
| Configuración general del sistema | $4,080 |
| SR Móvil: enlace con servidor | $1,740 |
| SR Móvil: enlace por tableta (c/u) | $680 |
| SR Móvil: configuración de access point | $780 |
| SR Móvil: capacitación en tablets | $1,160 |
| Bolsa 5 horas de soporte | $3,900 |
| Bolsa 10 horas de soporte | $7,500 |
| Bolsa 25 horas de soporte | $17,500 |
| Consultoría control de inventarios (25 h) | $24,500 |

### 6.4 Lo que NO está en esos precios

- **Hardware:** PCs Windows, pantallas touch, impresoras térmicas y red (lo pone el cliente).
- **Timbres CFDI:** se contratan aparte para poder facturar.
- **Add-ons:** SR Móvil, Delivery Hub, Analytics, etc.
- **Soporte continuo:** se cobra por bolsa de horas.

---

## 7. Costo real estimado (primer año)

**Restaurante chico con versión Lite:**

| Concepto | Costo |
|---|---|
| Licencia Lite (anual) | $7,150 |
| Implementación Básica | $5,980 |
| **Total primer año** | **≈ $13,130 + IVA** |
| Renovación cada año siguiente | ≈ $7,150 / año |

*(Aparte: sus computadoras Windows, impresoras, red, timbres CFDI y soporte por horas.)*

**Con versión Pro + más equipos/módulos**, el primer año sube fácil a **$21,000–$30,000 + IVA**, y la renovación a ≈ $10,450/año.

A 3 años, un restaurante con Lite termina pagando **alrededor de $27,000+ MXN** solo en licencia e implementación, sin contar hardware, soporte y add-ons.

---

## 8. Limitaciones clave (= nuestras oportunidades)

| Soft Restaurant | Oportunidad para ENSOULVE |
|---|---|
| Solo Windows, instalación local | Nube + multi-dispositivo (tablet, PC, **celular**) |
| App comandero **solo Android** (sin iOS), add-on de pago | Corre en navegador: **iPhone, iPad**, Android y PC, sin app que instalar |
| Cobra por "nodos"/estaciones | Sin límite artificial de estaciones |
| Soporte por bolsa de horas | Soporte **local en Mazatlán incluido** |
| Add-ons (móvil, delivery, analytics) cuestan extra | Paquete integrado, hecho a la medida |
| Hardware y red por cuenta del cliente | Corre en lo que ya tienen |
| Genérico para cualquier restaurante | **A la medida de una birria** (domicilio fuerte + call center) |

**Donde ellos nos ganan hoy (a cuidar en nuestro alcance):**
- **Funciona sin internet** (es local). Nuestro sistema en la nube debe aguantar cortes de internet.
- **Facturación CFDI** ya integrada. Para nosotros es lo más pesado → conviene ofrecerla como complemento.
- **Inventario con recetas y explosión de insumos** muy profundo. El nuestro arranca "básico" y crece después.

---

### 8.1 ¿Tienen app en App Store / Play Store?

- **Comandero para tablet (Soft Restaurant Móvil):** solo **Android** (Google Play / APK). **No hay versión para iPhone ni iPad.** Es un add-on que se paga aparte y empujan venderte sus propias tablets Android ya configuradas.
- **App de cliente para pedir a domicilio** (`com.nationalsoft.srapp`): existe en Android, pero se ve abandonada (última versión 0.0.2.0, de 2023).
- **SR Admin** (reportes para el dueño): disponible en Google Play (Android).

#### ¿Es bueno o malo no tener app (ir por navegador/nube, como nosotros)?

Para herramientas del personal (POS, comandero, call center), **ir por web/PWA es lo mejor**. Es bueno, no malo.

**A favor de la web/PWA:**
- Funciona en **cualquier dispositivo**: iPhone, iPad, Android, PC — sin instalar nada.
- Se **actualiza sola**; no hay que aprobar versiones en las tiendas ni pedirle al cliente que actualice.
- **Un solo desarrollo** (más barato de hacer y mantener) y **sin comisión** del 15–30% de App/Play Store.
- Se puede **anclar a la pantalla de inicio** (PWA) y se siente como app.

**A cuidar:**
- Hay que construirla como **PWA con modo offline** para que aguante cortes de internet (como hace Soft Restaurant al ser local).
- **Percepción:** alguien puede preguntar "¿no tienen app?". Respuesta: corre en el navegador y se ancla a la pantalla de inicio; funciona incluso en iPhone, donde el de ellos no.
- Una app **nativa** solo valdría la pena para algo de cara al comensal (cliente final); el **menú QR** ya cubre eso sin obligar a nadie a descargar nada.

## 9. Detalle pantalla por pantalla — para imitar y mejorar

Este es nuestro **mapa de construcción**: cada pantalla y flujo de Soft Restaurant, qué hace, y **cómo lo replicamos y lo mejoramos**. No es para copiar — es para igualar lo bueno y superar lo malo.

### 9.1 Acceso y turnos (cajero)
- **SR:** login por usuario/contraseña; cada cajero **abre turno** con fondo de caja; cortes **X** (parcial, no cierra turno) y **Z** (cierre de turno).
- **Mejora ENSOULVE:** acceso rápido por **PIN** o biometría del dispositivo, multi-usuario y multi-dispositivo; apertura de turno con fondo; corte X/Z desde cualquier pantalla; todo respaldado en la nube.

### 9.2 Mapa de mesas
- **SR:** mesas agrupadas por área; **colores por estado** (libre / ocupada / cuenta impresa); muestra **consumo por mesa**, tiempo desde que se abrió la cuenta y desde la última orden.
- **Mejora:** mapa táctil, mesas arrastrables; mismo semáforo de estados **+ alerta de "mesa olvidada"** (mucho tiempo sin orden); tiempos en vivo; se ve igual en tablet o celular.

### 9.3 Captura de orden (comanda)
- **SR:** pantalla de venta; **grupos → productos** (con imágenes en los botones) → cantidad y comentarios; **modificadores** y grupos de modificadores; **modificadores incluidos** (productos compuestos que ya traen sus partes); productos en varias **presentaciones** (pieza, media orden, docena); botón **enviar a cocina**.
- **Mejora:** misma lógica con interfaz moderna; **búsqueda rápida**; modificadores **guiados** paso a paso (como su menú digital); **favoritos y combos** de birria; foto del producto.

### 9.4 Cuenta y manejo de mesa
- **SR:** ver consumo; **dividir cuenta** (partes iguales o por producto); **juntar mesas**; **cambio de mesero**; transferir; **propinas** (cargo a la cuenta y pago a meseros).
- **Mejora:** lo mismo + dividir **por comensal arrastrando productos**, propina sugerida en %, historial de la mesa.

### 9.5 Cobro / formas de pago
- **SR:** efectivo, tarjeta o **combinado**; calcula cambio; **descuentos, cancelaciones y cortesías con huella digital** (permiso de gerente); terminal **SR Payments** integrada.
- **Mejora:** efectivo / tarjeta / **transferencia** / combinado; cobro con terminal o **link de pago**; permisos por PIN o biometría; **ticket digital por WhatsApp**.

### 9.6 Servicio rápido / mostrador / drive-thru
- **SR:** pantalla de captura pensada para **servicio rápido** (sin mesa).
- **Mejora:** modo mostrador de **un toque** para birria para llevar; fila de pedidos numerada; ideal para mucho volumen.

### 9.7 Servicio a domicilio
- **SR:** registrar **repartidores** y definir **zonas de cobertura** con **cargo adicional automático**.
- **Mejora:** se conecta con nuestra **Central de Pedidos (Call Center)**; mapa de zonas; **estado del pedido en vivo** (en cocina → en camino → entregado); aviso al cliente por WhatsApp; asignación a repartidor.

### 9.8 Monitor de cocina (KDS)
- **SR:** pantalla de producción con las comandas; la versión Pro **rutea por área** (cocina, barra).
- **Mejora:** KDS en **cualquier pantalla** (web); **tiempos por platillo** y **alertas de demora**; marcar "listo"; enrutar a cocina/barra/parrilla.

### 9.9 Corte de caja
- **SR:** corte de cajero, **X y Z**, reporte de productos monitoreados, costos (promedio o último), **corte automático por correo** o a una hora fija.
- **Mejora:** corte en pantalla **+ PDF**, envío automático por **WhatsApp/correo**, desglose por forma de pago, **faltantes/sobrantes** y retiros/entradas de efectivo.

### 9.10 Back office — catálogos y configuración
- **SR:** catálogos de **grupos y productos**, **modificadores** y grupos de modificadores, **áreas**, **estaciones**, **meseros/usuarios**, **perfiles y permisos**, clientes, proveedores e **impresoras**.
- **Mejora:** panel web ordenado; el **dueño edita el menú desde el celular**; permisos finos por rol; sin instalar nada, desde cualquier lado.

### 9.11 Inventarios y compras
- **SR:** compras, proveedores, **cuentas por pagar**, insumos con **stock mínimo/máximo**, **recetas**, producción, **explosión de insumos**, almacenes (**traspasos, mermas**), existencias/kardex.
- **Mejora:** mismo control + **alertas de reabasto al celular**, costeo por platillo en vivo y **sugerencia de compra** según ventas.

### 9.12 Reportes (más de 50)
- **SR:** ventas por **área, servicio y horario**, **producto más vendido**, **ticket promedio**, inventario físico, por mesero, por forma de pago, cancelaciones, descuentos, propinas, costos, kardex.
- **Mejora:** **tablero en vivo** + todos esos reportes; filtros; **exportar** a Excel/PDF; verlos desde el celular; comparativos y tendencias (semana vs semana).

### 9.13 Facturación electrónica (CFDI)
- **SR:** facturación lista pero con **timbres aparte**; **AutoFactura** (solo Pro) para que el cliente se facture solo.
- **Mejora:** facturación vía **PAC** integrado; **autofactura por QR** impreso en el ticket. *(Fase 3.)*

### 9.14 Add-ons de SR que nosotros volvemos estándar
Todo esto, que en Soft Restaurant se paga por separado, en nuestro plan **va incluido**: comandero móvil, monitor de cocina (KDS), Analytics, Delivery Hub, fidelización, reservaciones, encuestas, menú digital con QR y notificaciones por WhatsApp.

### 9.15 Pantallas que SR NO tiene y nosotros SÍ
- **Central de Pedidos / Call Center:** toma de pedido telefónico, identificación del cliente, CRM con direcciones, asignación de repartidor y seguimiento.
- **Todo en la nube + offline**, multi-dispositivo, incluyendo **iPhone y iPad**.

---

## 10. Conclusión sobre nuestros precios

> ⚠️ **Nota (actualizado jun-2026):** el esquema de dos planes "$790 / $1,090" de este párrafo era una idea **temprana, ya superada**. El modelo vigente es una **escalera de 3 planes** (Básico $89 · Negocio · Completo); un restaurante full va en **Completo** (Lalo's = Completo fundador $1,090). Precios y matriz en [../01-negocio/Lista_de_Precios.md](../01-negocio/Lista_de_Precios.md). Se conserva el texto original solo como registro histórico.

Comparado con Soft Restaurant, nuestra propuesta de **suscripción todo incluido** está **bien posicionada y es competitiva**: ellos cobran ~$650–950/mes **solo de licencia**, y encima el cliente paga instalación, hardware, soporte y add-ons por separado. Nosotros damos más (nube, multi-dispositivo, soporte local, a la medida) dentro de la mensualidad. **No estamos cobrando de menos.**

---

## Fuentes

- [Soft Restaurant — Módulos](https://softrestaurant.com.mx/modulos)
- [Soft Restaurant — Precios (oficial)](https://softrestaurant.com/soft-restaurant-precio)
- [Planes y precios Soft Restaurant 11 — SYCA Consultores](https://syca.com.mx/servicios/planes-soft-restaurant-11/)
- [Soft Restaurant — Add-ons / Comandero Móvil](https://softrestaurant.com/addons/movil)
- [Tienda oficial National Soft](https://www.nationalsoft.store/productos/softrestaurant-11-lite/5266)
- [Soft Restaurant — Manuales](https://softrestaurant.com/manuales)
- [Guía para cajeros: ventas, turnos y cortes X/Z](https://www.techblog.mx/blog/softrestaurant-cajero-ventas)
- [9 funciones de Soft Restaurant](https://softrestaurant.com/blog-restaurantero/9-funciones-que-soft-restaurant-le-ofrece-a-tu-restaurante)
