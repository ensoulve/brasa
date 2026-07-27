# Investigación — Eleventa (el incumbente del vertical Comercio)

*Investigación de mercado. Fecha: 26 de junio de 2026.*
**Para qué:** Eleventa es el **Soft Restaurant de las tiendas**. Es el sistema que usa el **papá de Abraham** (abarrotes y forrajes) y el más popular en abarrotes de México. Este documento es al **vertical Comercio** lo que `Investigacion_Soft_Restaurant.md` es al vertical Restaurante: la **referencia de familiaridad** (qué ya saben usar) y el **mapa de huecos** (dónde ganamos). Marco: [../02-producto/Plataforma_y_Verticales.md](../02-producto/Plataforma_y_Verticales.md).

> **No es para copiarlo ni piratearlo.** Es para que nuestro POS de tiendas se sienta **igual de familiar** (cero curva) pero sea **nuevo, en la nube, móvil y con soporte local** — la misma jugada que con Soft Restaurant.

---

## 1. Qué es Eleventa

- **Antes se llamaba "Abarrotes Punto de Venta" (APV);** desde hace años es **eleventa®**. Mismo programa, nuevo nombre ("elevar + venta").
- Lo hace **Bambú Code S.A.P.I. de C.V.** (Chihuahua, México). En el mercado desde **2007**.
- Nació para **abarrotes**, pero hoy se usa en **miles de giros**: abarrotes, papelería, farmacias, dulcerías, ferreterías, vinaterías, etc. (justo nuestro vertical Comercio).
- Posicionamiento: **"el punto de venta más fácil de usar"** — su bandera es la simplicidad ("las 3B": bueno, bonito, barato).

---

## 2. Modelo de producto y precio (clave para nuestra estrategia)

| Aspecto | Eleventa | Implicación para nosotros |
|---|---|---|
| **Plataforma** | **Software de escritorio para Windows** (instalado local). | Igual que SR: atado a una PC con Windows. Nuestra nube/PWA corre en cualquier dispositivo. |
| **Datos** | **Locales** en la PC. Respaldo manual. | Si se daña la compu, hay riesgo. Nuestro respaldo continuo en la nube es un argumento fuerte. |
| **Licencia** | **Pago único "de por vida"** + **12 meses** de actualizaciones y soporte incluidos; luego se renueva para seguir actualizando. | **Objeción central:** el tendero está acostumbrado a **pagar una vez**, no mensual. Hay que justificar la suscripción con valor que Eleventa no da (ver §6). |
| **Versiones** | **MonoCaja** ≈ **$1,499 MXN** (una sola caja/PC) · **MultiCaja** ≈ **$3,499 MXN** (varias cajas en **red local**). | Precios de referencia 2026. Nuestra propuesta compite en valor, no en "pago único barato". |
| **App móvil** | **"Pulso eleventa"** — app para **ver** ventas/reportes del negocio a distancia (complemento, no opera la venta). | Nosotros operamos **todo** desde el celular, no solo monitorear. |

*Precios y versiones según el sitio oficial y distribuidores (2026); confirmar el día de cotizar porque cambian.*

---

## 3. Funciones clave (lo que el tendero YA sabe usar → familiaridad a respetar)

- **Venta rápida de mostrador** con **lector de código de barras** (escanear y cobrar al instante).
- **Catálogo precargado con +7,500 productos** comunes de abarrotes/papelería/farmacia → arranca sin capturar todo desde cero. *(Ventaja de onboarding que debemos igualar.)*
- **Venta por peso / granel** (báscula): kilo, gramo, fracción.
- **Crédito de clientes / fiado** ("la libreta"): cuenta por cliente, cargos y abonos.
- **Recargas electrónicas** (tiempo aire) y **pago de servicios** (luz, etc.) — ingreso típico e importante en abarrotes; lo esperan.
- **Facturación electrónica CFDI 4.0** integrada.
- **Control de inventario:** entradas/salidas, existencias, **alertas de stock bajo**, valor de inventario.
- **Cortes de caja** y **reportes** (más vendidos, ganancias, etc.).
- **Tickets personalizables**; manejo de varias formas de pago.
- **MultiCaja:** varias cajas comparten información por **red local** (LAN), no por internet.

---

## 4. Flujo de venta típico (mostrador)

```
Cliente llega → escanea/teclea productos (o por peso en báscula)
   → ¿fiado? carga a la cuenta del cliente   → cobra (efectivo/tarjeta/transferencia)
   → imprime ticket   → (opcional) recarga/pago de servicio   → corte de caja al cierre
```

Sin mesas, sin cocina, sin comandas: es **rápido, de pieza por pieza, en el mostrador.** Por eso el vertical Comercio cambia la **pantalla principal** (cobro con escáner) y **apaga** todo lo de restaurante.

---

## 5. Por qué lo aman (fortalezas a igualar)

1. **Facilísimo de usar** — cualquiera lo aprende en minutos. *(Nuestro norte también: cero curva.)*
2. **Barato de entrada** — pago único accesible.
3. **Catálogo precargado** — no captura miles de productos a mano.
4. **Recargas y pago de servicios** — funciones que dan dinero al tendero.
5. **Estable y probado** — 15+ años en el mercado, mucha base instalada y comunidad.

---

## 6. Huecos de Eleventa = nuestra oportunidad (qué MEJORAMOS)

| Hueco de Eleventa | Lo que ofrecemos (vertical Comercio) |
|---|---|
| **Solo Windows, instalado local** | **Nube + PWA:** corre en PC, tablet o **celular**, sin instalar nada de tienda. |
| **Datos locales, respaldo manual; si se daña la PC, peligro** | **Respaldo continuo en la nube** (RPO ≤5 min). La info nunca se pierde. |
| **Sin acceso remoto real** (la app solo monitorea) | El **dueño opera y ve todo desde el celular**, en cualquier lugar. |
| **Multi-sucursal limitado** (MultiCaja = red local) | **Multi-tenant + multi-sucursal nativo** por internet (varias tiendas en un panel). |
| **Sin WhatsApp / catálogo online / ventas a distancia** | **Ticket y avisos por WhatsApp**, y base lista para **pedidos/catálogo online**. |
| **Fiado básico (libreta digital)** | **Fiado con recordatorios automáticos por WhatsApp** y estado de cuenta del cliente. |
| **Soporte remoto / por bolsa** | **Soporte local en Mazatlán** — el sello de ENSOULVE. |

**El pitch de una línea (igual que con SR):** *"Lo mismo que ya usas en Eleventa, pero en la nube, desde tu celular, con respaldo que no se pierde y soporte aquí en Mazatlán."*

---

## 7. La objeción de precio (importante para el vertical Comercio)

El abarrotero está acostumbrado a **pagar una sola vez** (~$1,499). Nuestra suscripción mensual debe sentirse **justificada**, no cara. Argumentos:
- **Sin compra de hardware caro ni licencias por caja** — corre en lo que ya tiene (celular/tablet).
- **Respaldo y actualizaciones incluidas** (Eleventa cobra renovación de actualizaciones tras 12 meses).
- **Funciones que Eleventa no da:** WhatsApp, fiado con recordatorios, dueño a distancia, multi-sucursal por internet.
- **Soporte local** que va a la tienda, no soporte remoto.

> Pendiente comercial: **definir precio del vertical Comercio** (probablemente por debajo del de Restaurante, porque la tienda es más simple). Registrar en `../01-negocio/Lista_de_Precios.md` cuando se active el vertical.

---

## 8. Cómo aterriza en nuestra planeación

- **Modelo de datos:** todo esto ya está contemplado en [../03-tecnico/Modelo_de_Datos.md](../03-tecnico/Modelo_de_Datos.md) **§12 (vertical Comercio)** — producto con `codigo_barras`/`unidad_venta`, `cuenta_credito`/`fiado`, `lote`/caducidad, proveedor, báscula.
- **Funciones extra a sumar al backlog del vertical Comercio:** catálogo precargado de arranque, **recargas electrónicas** y **pago de servicios** (vía proveedor/integración), venta por peso con báscula.
- **Orden:** se construye **después** del vertical Restaurante (Lalo's), con el papá de Abraham como **cliente ancla** del vertical Comercio.

---

---

## 9. Anexo — Paridad para producción (operación por teclado, devoluciones, matriz)

*Añadido el 7-jul-2026. **Para qué:** el criterio de Abraham para pasar a producción real es que su papá **no sienta que se fue para atrás** desde Eleventa — que tenga lo que ya usa y se sienta igual de rápido (o mejor). Esto es el detalle función-por-función que el §3 no tenía. Fuente: manual oficial de Eleventa (`eleventa.com/aprender`).*

### 9.1 Operación por teclado — la especificación de "se siente igual"

Eleventa es un programa de escritorio que el tendero maneja **de memoria, sin mouse**. Ese ritmo es tan importante como las funciones: aunque tengamos todo, si obliga a hacer clics para cobrar, se siente más lento. Las teclas:

| Tecla | Acción |
|---|---|
| **F1** | Ir a Ventas (pantalla principal) |
| **F2** | Clientes a crédito |
| **F3** | Productos (catálogo) |
| **F4** | Inventario |
| **F9** | Verificador de precios |
| **F10** | Buscar producto por nombre/descripción |
| **F11** | Activar **precio de mayoreo** en la línea |
| **F12** | **Cobrar** (inicia el cobro) |
| **CTRL+D** | Descuento (por producto o al total; % o monto) |
| **ESC** | Cancelar el cobro y volver al ticket |

**Flujo de una venta (puro teclado):** escanea o teclea el código → **Enter** lo agrega · para varias piezas teclea **`cantidad*código`** (ej. `5*7501...`) · **F11** cambia a precio mayoreo · **F12** para cobrar → elige forma de pago → teclea el **monto recibido** (calcula el cambio) → **F1** cobra e imprime (**F2** cobra sin imprimir · **F4** notas · **ESC** cancela).

**Formas de pago de Eleventa:** efectivo · crédito (fiado) · tarjeta · transferencia · mixto · dólares · vale · cheque. *(Nosotros cubrimos las relevantes al piloto: efectivo, tarjeta, transferencia, crédito y mixto; dólares/vale/cheque no aplican a esta tienda.)*

### 9.2 Devoluciones y cancelaciones

Desde "Ventas del día y Devoluciones" se busca el ticket por folio (o `%` para listar todas). Dos niveles:

- **Devolver artículo seleccionado** — devolución **parcial**: regresa unidades específicas (ej. 2 de 5 refrescos), que **vuelven al inventario**.
- **Cancelar venta** — anula el **ticket completo**, regresa todo al inventario y queda registrado en el **turno actual**.
- Regla operativa: devoluciones de tarjeta/transferencia se hacen **en efectivo desde caja**, para que la salida cuadre en el corte. También hay **Imprimir copia** (reimprimir ticket).

### 9.3 Entradas y salidas de caja

Eleventa registra **retiros y entradas de efectivo** fuera de las ventas (ej. pagar a un proveedor del cajón, sacar efectivo), con su motivo, y lo refleja en el corte.

### 9.4 Matriz de paridad — Eleventa vs. lo que tenemos (estado al 7-jul-2026)

Estado: ✅ tenemos · ⚠️ parcial · ❌ falta · ⛔ fuera de alcance (decidido).

| Función de Eleventa | Estado | Nota |
|---|---|---|
| Venta de mostrador con escáner | ✅ | `/cobro`, agregar por código + Enter, auto-refoco |
| Venta por peso / granel | ✅ | `vendido_por='peso'`, cobro en kg |
| Fiado / crédito de clientes | ✅ (mejor) | Saldo, abonos, límite, estado de cuenta + recordatorio WhatsApp |
| Inventario (existencias, stock bajo, valor) | ✅ | Con candado de escritura por RPC |
| Compras y proveedores | ✅ | Recibir mercancía sube existencia + costo; cuentas por pagar |
| Cortes y turnos | ✅ | Corte por forma de pago, congelado al cerrar |
| Reportes (más vendidos, ganancia) | ✅ | `/reportes`, ganancia honesta con costo congelado |
| Pago mixto (efectivo + otra forma) | ✅ | Soportado en `crear_venta` (varios pagos) |
| Ver el negocio a distancia | ✅ (mejor) | `/panel` opera y ve; el "Pulso" de Eleventa solo monitorea |
| **Precio de mayoreo** (2º precio + F11) | 📋 planeado — **lo superamos** (Sprint 9) | **Confirmado: el papá lo usa.** No lo copiamos: en vez del único mayoreo manual de Eleventa, haremos **N niveles definibles + automático por cantidad**. Plan: [Sprint_9_Precio_Mayoreo.md](../06-entrega/Sprint_9_Precio_Mayoreo.md) |
| **Operación por teclado** (F12 cobrar, `n*código`, pago con flechas, dropdown y carrito por teclado) | ✅ Sprint 8 cerrado ([PR #24](https://github.com/ensoulve/brasa/pull/24) + `feat/teclado-etiquetas`) | `n*código`, F12/F8 cobrar, flechas+Enter en forma de pago, F1/F3 remapeados (mapa final: F2/F4/F7/F8/F12/Enter/Esc), dropdown de producto y de cliente y carrito operables por teclado (↑/↓/Enter/Esc/Supr/+/−) |
| **Descubribilidad — cada función con su tecla a la vista** | ✅ Sprint 8 cerrado | Cada acción con atajo (nav, Cobrar, forma de pago, dropdown de sugerencias, carrito) muestra su tecla en pantalla (`KeyHint`), más una barra de atajos sobria junto al carrito y a cada dropdown |
| **Devoluciones / cancelar venta** (Ventas del día) | ❌ | **Requerida.** Ventas inmutables sin flujo de devolución al inventario/corte |
| **Ventas pendientes / varios tickets** (F6 + pestañas Ticket 13/15) | ❌ **gap real (foto tienda)** | Dejar una venta en espera y atender a otro cliente; Eleventa maneja varios tickets a la vez |
| **Producto común / "Varios"** (INS, CTRL+P) | ❌ **gap real (foto tienda)** | Vender algo sin registrar, tecleando el precio al vuelo |
| **Entradas / salidas de efectivo** (F7/F8) | ❌ **gap real (foto tienda)** | Meter/sacar dinero del cajón fuera de ventas; afecta el corte |
| **Verificador de precios** (F9) | ❌ **gap real (foto tienda)** | Consultar precio sin agregar a la venta |
| **Reimprimir último ticket** | ❌ **gap real (foto tienda)** | Reimpresión rápida del último comprobante |
| Descuentos (CTRL+D) | ⚠️ | No marcado como crítico por Abraham; evaluar |
| Catálogo precargado grande (~7,500) | ⚠️ | 200 semilla OFF; se resuelve importando el catálogo real del papá |
| Actualizador masivo de precios | ⚠️ | Tenemos edición de precio en lote en `/catalogo` |
| Recargas electrónicas / pago de servicios / tarjetas virtuales | ⛔ | **El papá no las usa** (confirmado). Requerirían integración con proveedor; fuera del piloto |
| Facturación CFDI | ⛔ | El dueño prefiere el portal del SAT (decidido) |
| MultiCaja (varias cajas por LAN) | ⛔ | Una sola caja en el piloto; nuestro multi-sucursal es por nube |

**Lo paridad-crítico para producción — actualizado 8-jul con la foto real de la tienda.** Comparar la Eleventa **en vivo** del papá (no el manual) destapó funciones de mostrador que **no teníamos en el radar** y que usa a diario. La lista paridad-crítica creció a: **teclado + descubribilidad/etiquetas (Sprint 8, ✅ cerrado)** · mayoreo (Sprint 9) · devoluciones · **ventas pendientes / varios tickets** · **producto común/Varios** · **entradas/salidas de efectivo** · **verificador** · **reimprimir**. El plan por sprints está en el [Backlog](../06-entrega/Backlog_Piloto_Comercio.md). Lo demás sigue cubierto, opcional, o fuera por decisión.

> **Fuente primaria (8-jul-2026): foto de la Eleventa REAL de la tienda del papá.** Aprendizaje clave: la **densidad** de Eleventa (todo a la vista, con su tecla) **es una función, no ruido** — en un POS, la descubribilidad y la velocidad pesan más que la minimalidad. Conservamos nuestra estética limpia, pero en las pantallas de operación adoptamos una **barra de acciones visible y etiquetada**, y cerramos los gaps de función de arriba antes del arranque. Esto valida por qué la **visita a la tienda** importa: ver la pantalla real muestra lo que el manual no.

> **Cómo funciona el mayoreo en Eleventa (re-investigado 7-jul-2026, doc oficial) — y por qué lo superamos.** Eleventa tiene **un solo segundo precio** por producto ("Precio al mayoreo"), activado **solo a mano con F11** (la línea se resalta en amarillo), **sin umbral automático por cantidad**. Dos cosas que su propia gente exige y Eleventa **no** tiene: (1) **varios niveles** (menudeo/medio mayoreo/mayoreo — de las peticiones más votadas en su foro), y (2) **que baje solo por cantidad** (por caja/saco). **Decisión de Abraham (7-jul):** no copiamos, superamos donde hay demanda real → el [Sprint 9](../06-entrega/Sprint_9_Precio_Mayoreo.md) construye **N niveles definibles por el dueño + automático por cantidad-umbral + F11 para forzar**, aplicando también a peso (forrajes del papá). Fuente: [Descuentos y precios de mayoreo — eleventa.com](https://eleventa.com/aprender/descuentos-precio-mayoreo) · [foro: "más niveles de precio"](https://puntodeventa.uservoice.com/forums/13335-sugerencias-para-eleventa-punto-de-venta/suggestions/296969-manejar-mas-niveles-de-precio-menudeo-medio-mayo).

### 9.5 Navegación visual — la barra de botones, más allá de las teclas

*Añadido el 27-jul-2026, para fundamentar el rediseño del navbar propio ([Sprint 19](../06-entrega/Sprint_19_Navbar_Administracion.md)). Fuente: [Conociendo Eleventa — eleventa.com](https://eleventa.com/aprender/conociendo-eleventa).*

Eleventa muestra una fila plana de botones etiquetados: **Ventas · Inventario · Reportes · Clientes · Configuración**. De ésos, 4 tienen una tecla F asociada de uso constante (F1 Ventas, F2 Clientes/crédito, F3 Productos, F4 Inventario — ver §9.1); **Configuración, Corte y Facturación se alcanzan solo con clic, sin F-key**. No usa menús de Windows tradicionales ni un sidebar — es una ventana con chrome propio (minimizar/cerrar personalizados).

**El patrón real:** Eleventa ya separa por frecuencia de uso, solo que lo hace con la tecla (F-key vs. solo-clic) en vez de con jerarquía visual — los 9 botones de nuestro navbar actual, en cambio, no hacen ninguna distinción, ni por tecla ni por peso visual.

**Comparación con POS web modernos** (no es paridad con Eleventa — es de escritorio y no resuelve esto — sino contexto para diseñar bien un navbar *web*): Shopify POS v10 usa una barra lateral con solo 3 ítems sueltos (Órdenes, Productos, Clientes) y el resto (Analítica, Caja, Personal, Configuración, Soporte, Conectividad, Bloquear pantalla) detrás de un botón "More". Lightspeed Retail S-Series y Clover usan un solo botón de menú principal que despliega categorías. Loyverse deja la pantalla de venta casi sin nav (un botón de menú en la esquina). Toast hace su navegación contextual a la mesa/área de servicio activa, no una barra fija.

Esto fundamentó la Opción B del [Sprint 19](../06-entrega/Sprint_19_Navbar_Administracion.md) (elegida por Abraham): agrupar Ventas/Panel/Reportes/Configuración detrás de un único punto de entrada ("Administración"), separando lo operativo (uso constante) de lo administrativo (uso ocasional) — mismo espíritu que el F-key/solo-clic de Eleventa, llevado a jerarquía visual en vez de atajo de teclado.

---

## Documentos relacionados
[../02-producto/Plataforma_y_Verticales.md](../02-producto/Plataforma_y_Verticales.md) · [Investigacion_Soft_Restaurant.md](Investigacion_Soft_Restaurant.md) · [../03-tecnico/Modelo_de_Datos.md](../03-tecnico/Modelo_de_Datos.md) · [../01-negocio/Brief_Competitivo.md](../01-negocio/Brief_Competitivo.md)

## Fuentes
- [Eleventa — sitio oficial](https://eleventa.com/) · [¿Qué es eleventa? (antes Abarrotes Punto de Venta)](https://eleventa.com/abarrotes-punto-de-venta) · [Beneficios](https://eleventa.com/punto-de-venta)
- [Eleventa en Capterra (precios/opiniones 2026)](https://www.capterra.com/p/197855/Eleventa/) · [Eleventa en ComparaSoftware](https://www.comparasoftware.com/eleventa-punto-de-venta)
- [Comparativa SICAR vs Eleventa — Pulpos](https://pulpos.com/blog/sicar-vs-eleventa/) · [Distribuidor (precios MonoCaja/MultiCaja)](https://www.oemsoftware.com.mx/producto/eleventa-abarrotes-monocaja/)
