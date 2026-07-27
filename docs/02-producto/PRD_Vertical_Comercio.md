# PRD — Vertical Comercio (MVP del piloto) 🛒

*Especificación del primer vertical que se construye. Fecha: 28 de junio de 2026 · nota de vigencia añadida 20-jul-2026.*
**Para qué:** define el **alcance del MVP de mostrador** para el **piloto en la tienda del papá de Abraham** (abarrotes/forrajes, hoy en Eleventa). Es el primer producto que ENSOULVE Brasa construye, sobre el **núcleo común** + el vertical **Comercio**.

> ⚠️ **Vigencia (20-jul-2026): este documento describe el alcance del v1/v1.1 tal como se pensó el 28-jun-2026 y ya quedó atrás.** Desde entonces se construyeron y mergearon 5 sprints más allá de este alcance (mayoreo automático, devoluciones/notas de crédito, agente de impresión con auto-actualización, ventas en espera, movimientos de caja) — ver el detalle real en [../06-entrega/Backlog_Piloto_Comercio.md](../06-entrega/Backlog_Piloto_Comercio.md) y en [../_meta/ESTADO_DEL_PROYECTO.md](../_meta/ESTADO_DEL_PROYECTO.md). **El backlog es la fuente de alcance vigente; este PRD queda como el razonamiento original (problema, objetivos, historias) — sigue siendo válido como marco, pero su §3/§8 (no-objetivos y fases) ya NO reflejan qué está construido.**

> **Contexto de decisión (28-jun-2026):** el orden de construcción se invirtió — **Comercio primero**, con el papá como **cliente real + piloto de bajo riesgo**; Restaurante/Lalo's pasa a segundo (sigue siendo la meta comercial). Ver [../_meta/ESTADO_DEL_PROYECTO.md](../_meta/ESTADO_DEL_PROYECTO.md) y [Plataforma_y_Verticales.md](Plataforma_y_Verticales.md) §8.
>
> **Base de familiaridad y huecos:** [../04-investigacion/Investigacion_Eleventa.md](../04-investigacion/Investigacion_Eleventa.md). **Entidades de datos:** [../03-tecnico/Modelo_de_Datos.md](../03-tecnico/Modelo_de_Datos.md) §12.

---

## 1. Problema

La tienda del papá opera hoy en **Eleventa**: software de **escritorio para Windows**, con **datos locales** y **respaldo manual**. Si se daña la PC, hay riesgo real de perder la información del negocio; el dueño **no puede ver ni operar a distancia**, y no hay WhatsApp ni continuidad si falla el equipo. El costo de no resolverlo es doble: para la tienda (riesgo de datos, atado a una PC) y para ENSOULVE (sin un piloto real no podemos endurecer el producto antes de salir a vender al mundo de las tiendas).

**A quién afecta:** el **cajero** (vende todo el día en el mostrador), el **dueño/papá** (quiere ver ventas y cortes sin estar parado en la caja) y **ENSOULVE** (necesita un entorno real para pulir cobro, inventario y offline).

---

## 2. Objetivos (medibles)

1. **La tienda opera un día completo en ENSOULVE Brasa** sin volver a Eleventa para vender (sustitución real, no demo).
2. **Cobro de mostrador igual o más rápido que Eleventa:** escanear → cobrar → ticket en **≤ 8 segundos** por venta típica.
3. **Catálogo listo desde el arranque:** la tienda empieza a vender con un **catálogo precargado** (no captura miles de productos a mano).
4. **Cero pérdida de datos:** respaldo continuo (RPO ≤ 5 min); ninguna venta se pierde aunque se caiga internet o la PC.
5. **La venta nunca se detiene:** el cobro funciona **offline** y sincroniza solo al volver la conexión.
6. **Aprendizajes capturados:** una lista priorizada de ajustes del producto antes de pasar al lanzamiento comercial.

---

## 3. No-objetivos (fuera del v1, a propósito)

| No-objetivo en v1 | Por qué / cuándo |
|---|---|
| **Venta por peso/granel (báscula)** | **CONSTRUIDO (v1.1)**. Se diseñó el dato (`vendido_por`) y se integró el ingreso con decimales manual; la integración automática con la báscula física será en P2. |
| **Fiado / libreta** | Diferenciador clave (con recordatorio por WhatsApp); **fast-follow (v1.1)**. El modelo (`cuenta_credito`) se deja listo. |
| **Facturación CFDI** | El dueño del piloto **casi no factura** y prefiere el **portal del SAT** (no quiere pagar timbres). Fuera del piloto; la capacidad sigue en la plataforma para clientes que sí la pidan. |
| **Recargas y pago de servicios** | Da dinero al tendero, pero requiere **integrar un proveedor externo** (comercial + técnico). Va a **v2**. |
| **Variantes (talla/color) y lotes/caducidad** | Para ropa/farmacia, no para esta tienda. **v2+**. |
| **Multi-sucursal** | Una sola tienda en el piloto. El multi-tenant ya lo soporta; no se construye UI de varias sucursales aún. |
| **Catálogo/pedidos en línea** | Fuera del mostrador; **futuro**. |
| **Módulos de Restaurante** (mesas, KDS, comandero, IA de voz) | Apagados por `familia = comercio`. Pertenecen al vertical Restaurante. |

> **Regla de scope:** cualquier cosa que se quiera agregar al v1 debe **quitar otra** o **mover la fecha**. Las buenas ideas que no entran van al "estacionamiento" (§8/§9), no al v1.

---

## 4. Usuarios e historias

**Cajero (mostrador)**
- Como **cajero**, quiero **escanear productos y cobrar** rápido para no hacer fila en hora pico.
- Como **cajero**, quiero **cobrar aunque se caiga el internet** para que la venta nunca se detenga.
- Como **cajero**, quiero **imprimir el ticket** (y poder mandarlo por WhatsApp) al terminar la venta.
- Como **cajero**, quiero **hacer mi corte de caja** al cerrar turno para cuadrar el efectivo.

**Dueño (papá)**
- Como **dueño**, quiero **ver las ventas y el corte desde mi celular** para no estar parado en la caja.
- Como **dueño**, quiero que **mi información esté respaldada** para no perder el negocio si se daña la PC.
- Como **dueño**, quiero **saber qué se está acabando** (stock bajo) para resurtir a tiempo.

**Administrador / alta (Abraham al instalar)**
- Como quien instala, quiero **un catálogo precargado** para que la tienda venda desde el día 1.
- Como quien instala, quiero **dar de alta un producto nuevo escaneando su código** para sumar lo que no venga precargado.

---

## 5. Requisitos

### P0 — Must-have (sin esto el piloto no arranca)

**5.1 Catálogo de arranque (semilla real desde Open Food Facts)**
- El sistema arranca con un **catálogo semilla de ~200 productos reales** comunes en México (Coca, Sabritas, Bimbo, Maseca…), con **código de barras, nombre, marca y presentación reales**, tomados de **Open Food Facts** (base abierta ODbL, gratuita, mantenida por la comunidad). Generado por `scripts/build-catalog-seed.mjs` → `supabase/seeds/catalogo_comercio.csv`.
- **Sin precio en la semilla** (el precio NO vive en el código de barras; lo fija la tienda). Se ajusta en el alta o se fija al vender.
- **El catálogo se construye solo al vender (clave):** al escanear un código que no está, el sistema **autocompleta nombre/marca desde Open Food Facts** y el cajero solo pone el precio **una vez** → queda guardado. Así el catálogo real de la tienda se arma con lo que de verdad vende, siempre exacto. (Ver 5.2.)
- **Importar el catálogo del papá: después.** Cuando esté a bordo, se importa su export de Eleventa (1000+ productos) para cobertura instantánea. No bloquea el piloto/demo.
- Criterio: el demo **funciona escaneando productos reales de un estante** sin pedirle nada al papá.

> **Por qué así (estrategia + ventaja vs. Eleventa):** Eleventa **vende el catálogo como extra de paga** y los tenderos dudan ("¿estará actualizado?"). Nosotros lo damos **gratis** y, sobre todo, el catálogo de cada tienda **se autoconstruye al escanear** (siempre exacto porque el dueño confirma el precio). El catálogo deja de ser una promesa dudosa y pasa a ser un subproducto de vender. Ver [../04-investigacion/Investigacion_Eleventa.md](../04-investigacion/Investigacion_Eleventa.md) §6.

**5.2 Alta/edición rápida de producto (con autocompletar desde Open Food Facts)**
- Dado un producto que no está en el catálogo, Cuando el cajero lo **escanea**, Entonces el sistema **busca el código en Open Food Facts** y **autocompleta nombre/marca/presentación**; el cajero solo **confirma el precio** y queda guardado — sin salir del cobro.
- Si el código no está en Open Food Facts, se crea a mano (código + nombre + precio). *(Funciona offline: si no hay internet, se captura el nombre y se completa al reconectar.)*

**5.3 Cobro de mostrador con escáner**
- Dado un carrito de venta, Cuando el cajero **escanea** un artículo, Entonces se agrega al ticket con su precio y el **total se actualiza al instante**.
- Soporta cantidad (varias piezas), borrar línea y cancelar venta.
- Meta de desempeño: venta típica **≤ 8 s** de escaneo a ticket.

**5.4 Formas de pago**
- Efectivo (con **cálculo de cambio**), tarjeta y transferencia. Registro de **recibido** y **cambio**.
- **IVA incluido:** los precios ya traen IVA (confirmado en el levantamiento); el ticket lo refleja así. Mantener **configurable por tenant** (otros giros podrían sumar IVA aparte).

**5.5 Ticket impreso + WhatsApp**
- Dado el cobro, Cuando se confirma, Entonces se **imprime el ticket** (impresora ESC-POS existente) y opcionalmente se **envía por WhatsApp**.
- Ver [../03-tecnico/Hardware_Perifericos_e_Impresion.md](../03-tecnico/Hardware_Perifericos_e_Impresion.md).

**5.6 Turnos y corte de caja**
- Apertura/cierre de turno por cajero; **corte** con total de ventas, desglose por forma de pago y diferencias.

**5.7 Inventario base**
- Cada venta **descuenta existencias**; **alerta de stock bajo**; ajuste manual de inventario (entrada/merma).

**5.8 Offline + sincronización**
- Dado que no hay internet, Cuando el cajero cobra, Entonces la venta se **registra localmente** con un **indicador visible de "modo offline"** y se **sincroniza automáticamente** al reconectar, **sin duplicar** ni perder ventas.

**5.9 Respaldo continuo**
- Datos en la nube con **RPO ≤ 5 min, RTO ≤ 1 h**. Ver [../03-tecnico/Confiabilidad_y_Soporte.md](../03-tecnico/Confiabilidad_y_Soporte.md).

**5.10 Usuarios y roles**
- Al menos **cajero** (vende, corta su turno) y **dueño/admin** (ve todo, configura). Ver [Sitemap_y_Roles_Permisos.md](Sitemap_y_Roles_Permisos.md).

**5.11 Dueño a distancia (consulta)**
- El dueño ve, desde su **celular**, ventas del día y corte en tiempo casi real (PWA, sin instalar app de tienda).

**5.12 Modo claro por defecto**
- La caja arranca en **modo claro** (tienda con mucha luz); el tema es elegible **por dispositivo**. Ver [Sistema_de_Diseno.md](Sistema_de_Diseno.md) §8.

### P1 — Nice-to-have (fast-follow, apenas estable el v1)

- [x] **Venta por peso/granel** con ingreso manual (`vendido_por` = 'peso'). *(Prioridad alta para forrajes - integración de báscula física en P2.)*
- **Fiado / libreta:** cuenta por cliente con saldo, cargos y abonos, y **recordatorio por WhatsApp**.
- **Reportes**: más vendidos, ganancias, inventario valorizado.
- **Proveedores y compras (entradas)**: registrar entradas que suman a inventario.

### P2 — Futuro (no se construye, pero se diseña sin cerrarle la puerta)

- **Recargas electrónicas y pago de servicios** (integración con proveedor externo).
- **Variantes** (talla/color) y **lotes/caducidad** (otros giros de Comercio).
- **Multi-sucursal** por internet en un solo panel.
- **Catálogo/pedidos en línea** y **autofactura** del cliente.
- **Auto-onboarding "elige tu giro"** para que cualquier tienda se dé de alta sola.

---

## 6. Métricas de éxito

**Indicadores tempranos (días–semanas):**
- **Tiempo de cobro** por venta típica: meta **≤ 8 s** (stretch ≤ 6 s).
- **% de ventas offline que sincronizan sin error:** meta **100%** (cero pérdidas/duplicados).
- **Días seguidos operando** sin volver a Eleventa: meta **≥ 5** en la primera semana.
- **Adopción del cajero:** ventas hechas en ENSOULVE vs. total, meta **≥ 95%** tras la primera semana.

**Indicadores tardíos (semanas–meses):**
- **El papá apaga Eleventa** (sustitución completa).
- **Reducción de incidencias** de "se trabó/cerró la caja" vs. la operación previa.
- **Primeros referidos de tenderos** (la mina de oro del vertical Comercio).
- **Lista de aprendizajes** convertida en mejoras de producto antes del lanzamiento comercial.

*Medición: telemetría de producto (ver [../03-tecnico/Telemetria_y_DevOps.md](../03-tecnico/Telemetria_y_DevOps.md)) + observación en sitio de Abraham.*

---

## 7. Preguntas abiertas

**Respuestas del levantamiento (28-jun-2026, vía Abraham → su papá):**
- ✅ **IVA:** los precios de la tienda **ya incluyen IVA**. → El cobro y el ticket trabajan en modo **IVA incluido** (configurable por tenant para otros giros).
- ✅ **Catálogo:** maneja **1000+ productos** (registrados con el tiempo, no todos en uso). **Ya tiene un archivo exportado** de Eleventa, pero **no sabe el formato** → nosotros lo ayudamos a importar (detectar formato, mapear columnas, marcar inactivos los que no use). Cargamos **su catálogo real**, no uno genérico. *(1000+ productos caben de sobra en Supabase Free.)*
- ✅ **Impresora de tickets:** **sí tiene, conectada por cable** → falta confirmar si es **USB o red (Ethernet)** (pedir foto de la etiqueta). No bloquea Sprints 1–3.
- ✅ **CFDI / factura:** **se la piden muy rara vez** y cuando pasa la hace **directo en el portal del SAT**; **no quiere pagar timbres**. → **CFDI queda FUERA del piloto** (ni v1 ni fast-follow para esta tienda). La capacidad sigue en la plataforma para otros clientes que sí la quieran.
- ✅ **Internet:** **estable**. → El modo offline se construye igual (es barato y diferenciador), pero la criticidad inmediata es menor.

**Respuestas del 30-jun-2026 (vía Abraham):**
- ✅ **Precio/trato del piloto:** **gratis mientras dure el periodo de pruebas** con la tienda del papá. El precio (fundador vs. estándar Comercio) se retoma cuando el piloto pase a operación real / cliente de paga.
- 🟡 **Impresora:** Abraham **cree que es USB**, sin confirmar al 100% (sigue faltando la foto de la etiqueta). Como no se descarta que sea de red, el Sprint 6 **debe soportar ambos casos** — el diseño del puente de impresión ya lo contempla (habla ESC-POS por USB o por IP según la impresora), no es trabajo adicional. Ver [Hardware_Perifericos_e_Impresion.md](../03-tecnico/Hardware_Perifericos_e_Impresion.md) §3.

**Sigue pendiente:**

| Pregunta | Quién responde | ¿Bloquea? |
|---|---|---|
| Confirmar al 100% si la impresora es **USB o red** (foto de la etiqueta) | Abraham | No (Sprint 6 ya diseña para ambos) |
| Modelo/protocolo de la **báscula** (para el fast-follow de peso) | Abraham + Ingeniería | No (es P1) |
| **Proveedor de recargas/servicios** para v2 (cuál, condiciones) | Abraham (comercial) | No |
| Conseguir el **archivo de productos** del papá (para importarlo) | Abraham — *cuando esté a bordo* | **Ya NO bloquea**: el piloto arranca con la semilla de Open Food Facts (5.1); el import del papá es posterior |

---

## 8. Tiempos y fases

- **v1 (este PRD):** núcleo + cobro con escáner + catálogo precargado + offline + respaldo. Salida: **piloto operando** en la tienda.
- **v1.1 (fast-follow):** ✅ **peso/granel** (forrajes) → **fiado con WhatsApp** → CFDI completo. En cuanto el v1 esté estable.
- **v2:** recargas/pago de servicios; reportes avanzados; bases para multi-sucursal.

**Dependencias previas:** cerrar la **decisión técnica** (Supabase vs. Postgres propio) y configurar **respaldo continuo** antes de codear (Etapa 4 de la [Hoja de Ruta](../00-equipo/Hoja_de_Ruta.md)).

**Estacionamiento (buenas ideas, no en v1):** auto-onboarding "elige tu giro", catálogo online, variantes/lotes, multi-sucursal.

---

## Documentos relacionados
[Plataforma_y_Verticales.md](Plataforma_y_Verticales.md) · [../04-investigacion/Investigacion_Eleventa.md](../04-investigacion/Investigacion_Eleventa.md) · [../03-tecnico/Modelo_de_Datos.md](../03-tecnico/Modelo_de_Datos.md) §12 · [PRD_ENSOULVE_Brasa.md](PRD_ENSOULVE_Brasa.md) · [Sistema_de_Diseno.md](Sistema_de_Diseno.md) · [../00-equipo/Hoja_de_Ruta.md](../00-equipo/Hoja_de_Ruta.md) · [../_meta/ESTADO_DEL_PROYECTO.md](../_meta/ESTADO_DEL_PROYECTO.md)
