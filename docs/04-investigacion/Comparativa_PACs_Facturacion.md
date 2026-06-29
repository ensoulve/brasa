# ENSOULVE — Comparativa de PACs para Facturación CFDI (Fase 3)

**Para:** decidir qué proveedor de timbrado integrar en el sistema de Lalo's Birria (y futuros clientes).
**Fecha:** 25 de junio de 2026 · Precios en MXN.
*Documento interno de decisión técnica/comercial.*

---

## 0. Por qué necesitamos un PAC

En México, una factura electrónica (CFDI 4.0) solo es válida cuando un **PAC** (Proveedor Autorizado de Certificación) la **timbra** ante el SAT. Nadie factura "desde cero": Soft Restaurant tampoco lo hace — ellos también dependen de timbres que el cliente contrata aparte (lo vimos en la investigación: *"el sistema está listo, pero requiere contratar paquetes de timbres aparte"*).

Nuestra estrategia es la misma que ya tiene cerrada el plan: **integramos un PAC vía API**, el **módulo de facturación va incluido** en la suscripción, y el **cliente paga sus propios timbres SAT**. Va en **Fase 3**.

La decisión es: **¿con qué PAC nos integramos?** Comparamos los tres más usados para integración por API: **Facturapi, Facturama y Finkok**.

---

## 1. Lo que necesitamos del PAC (requisitos ENSOULVE)

1. **API REST moderna y bien documentada** — vamos a integrarla desde nuestro backend (Next.js / server actions), no a usar un portal manual.
2. **Multi-RFC / multi-emisor** — vamos a tener varios restaurantes como clientes; idealmente un solo contrato puede timbrar para muchos RFC sin pagar licencia por cada uno.
3. **Autofactura incluida o fácil de armar** — replicamos el "AutoFactura" de Soft Restaurant (el cliente se factura solo con el QR del ticket).
4. **CFDI global** — para timbrar de un jalón todos los tickets no facturados del periodo (obligatorio SAT para ventas al público).
5. **Costo por timbre bajo y sin folios que caduquen** — una birria emite pocas facturas; no queremos comprar paquetes que se venzan.
6. **Cancelación, complementos de pago (REP) y PDF personalizable.**

---

## 2. Comparativa de precios (dato verificado, junio 2026)

| Concepto | **Facturapi** | **Facturama** | **Finkok** |
|---|---|---|---|
| Modelo de cobro | **Postpago**: suscripción mensual + consumo (facturas hoy, pagas el mes siguiente) | **Prepago**: compras folios/timbres por adelantado | **Postpago OnDemand** (pagas lo timbrado del mes) o prepago |
| Suscripción / licencia API | **$299 / mes** (IVA incluido) | **$1,650 / año** (API), regala 100 timbres | **$150 / mes** hasta 500 timbres (OnDemand) |
| Costo por timbre | **$0.60** (IVA incluido) | desde **$0.50** + IVA (según volumen) | **$0.30 + IVA** a partir del timbre 501; los primeros 500 van en los $150/mes |
| Multi-RFC en un solo contrato | **Sí, sin costo extra por RFC** (la API es multi-organización) | Folios atados al perfil/plan; por RFC emisor | Sí, modelo mayorista pensado para multi-emisor |
| Prueba gratis | **14 días** (test key, sin tarjeta) | Timbres de regalo de prueba (vigencia 30 días) | Cuenta demo / timbres de prueba |
| Folios que caducan | **No** (postpago, sin folios desperdiciados) | Sí, los promocionales caducan; los comprados tienen vigencia | OnDemand no caduca; paquetes prepago sí |
| Orientación | **Developer-first**, API muy pulida | API + portal web, mucho catálogo de complementos | Mayorista de timbrado, fuerte en alto volumen |
| Requiere programador | Sí (para la API) — es nuestro caso | Sí para API; tiene también portal manual | Sí (SOAP/REST), más "crudo" |

> **Nota de exactitud:** los precios cambian. Facturapi publica $299/mes + $0.60/timbre con IVA incluido en su página de precios; Facturama maneja API anual de $1,650 con 100 timbres de regalo y adicionales desde $0.50 + IVA; Finkok OnDemand cobra $150 + IVA por hasta 500 timbres/mes y $0.30 + IVA del 501 en adelante. Confirmar al momento de contratar (ver Fuentes).

---

## 3. Ejemplo de costo real para una birria

Supongamos que Lalo's Birria factura **80 CFDI al mes** (la mayoría de sus ventas son ticket simple sin factura; solo algunos clientes piden factura), más **1 CFDI global** mensual que agrupa el resto.

| | Facturapi | Facturama | Finkok (OnDemand) |
|---|---|---|---|
| Suscripción/licencia | $299/mes | $1,650/año ≈ $138/mes | $150/mes (incluye 500 timbres) |
| ~81 timbres/mes | 81 × $0.60 = **$48.60** | 81 × $0.50 + IVA ≈ **$47** | dentro de los 500 incluidos = **$0** |
| **Costo mensual aprox.** | **≈ $348** | **≈ $185** + costo de folios prepago | **≈ $174 + IVA** |

Para **volumen bajo** (una birria), **Finkok OnDemand** y **Facturama** salen más baratos en papel. Pero el costo del PAC **lo paga el cliente** y es chico en cualquier caso; para nosotros pesa más **qué tan fácil y multi-cliente es la integración**, porque eso lo pagamos en tiempo de desarrollo y lo reutilizamos en cada restaurante nuevo.

---

## 4. Análisis por proveedor

### Facturapi — la mejor para construir un SaaS multi-restaurante
- **API la más moderna y documentada** del mercado mexicano; pensada justo para que un sistema como el nuestro emita CFDI sin dolor.
- **Multi-RFC sin costo extra por emisor**: un solo contrato nuestro puede timbrar para Lalo's, y mañana para el siguiente restaurante, sin pagar licencia por cada uno. Esto es **clave para escalar** el negocio de ENSOULVE.
- **Postpago, sin folios que caduquen**: ideal para un negocio que factura poco y de forma irregular.
- Trae **portal de autofactura** propio (E-Receipts) — encaja con el "AutoFactura por QR" que prometimos.
- **Contra:** la suscripción base ($299/mes) es la más cara de las tres para volumen bajo.

### Facturama — equilibrio precio/funciones, mucho catálogo
- API madura con **muchísimos complementos** (Carta Porte, Comercio Exterior, addenda) — más de lo que una birria necesita.
- Modelo de **folios prepago**: hay que comprar timbres por adelantado y vigilar vigencias.
- Buen punto medio de precio. Menos "developer-first" que Facturapi pero sólido.

### Finkok — el más barato a volumen, más crudo de integrar
- **El timbre más barato** ($0.30) y **OnDemand sin prepago**: excelente para alto volumen.
- Es un **mayorista de timbrado**: su fuerte es el precio, no la experiencia de desarrollador. Documentación e integración más ásperas (históricamente SOAP, aunque ya tienen REST).
- Pensado para quien timbra mucho; para una sola birria el ahorro es de unos pocos pesos al mes.

---

## 5. Recomendación ENSOULVE

**Integrar Facturapi como PAC principal.**

La razón no es el precio del timbre (es centavos y lo paga el cliente), sino que ENSOULVE es un **producto multi-restaurante**: lo que construimos una vez se reutiliza en cada cliente nuevo. Facturapi gana en lo que de verdad nos cuesta a nosotros:

1. **API la más fácil y mejor documentada** → menos horas de desarrollo en Fase 3.
2. **Multi-RFC sin licencia por emisor** → agregar el siguiente restaurante no nos cuesta otro contrato.
3. **Postpago sin folios caducos** → cero administración de paquetes para clientes que facturan poco.
4. **Autofactura lista** → cumplimos el "AutoFactura por QR" estilo Soft Restaurant sin construir el portal desde cero.

**Plan B — Finkok** si un cliente futuro factura **mucho** volumen y el costo por timbre se vuelve relevante; ahí su $0.30 OnDemand puede convenir. Conviene **abstraer el PAC** en nuestra capa de facturación (un adaptador) para poder cambiar de proveedor sin reescribir el módulo.

**Modelo comercial (sin cambios respecto al plan):** el módulo de facturación va **incluido** en la suscripción; el **cliente paga sus timbres SAT** (se los trasladamos al costo Facturapi, o los contrata él). Esto es exactamente lo que hace Soft Restaurant, pero nosotros se lo dejamos ya integrado y con autofactura por QR.

---

## 6. Qué construimos en Fase 3 (resumen técnico)

- Adaptador de facturación con interfaz única (`emitirCFDI`, `cancelarCFDI`, `cfdiGlobal`, `autofactura`) → implementación Facturapi, intercambiable.
- **Autofactura por QR** impreso en el ticket (el cliente entra, captura sus datos fiscales y obtiene su CFDI solo).
- **CFDI global** automático del periodo para las ventas no facturadas (requerido por el SAT).
- **Complemento de pago (REP)** para ventas a crédito / cuentas por cobrar.
- Personalización del PDF con el branding del restaurante.
- Carga de los CSD (certificados de sello digital) del cliente de forma segura.

---

## Fuentes

- [Facturapi — Precios (oficial)](https://www.facturapi.io/pricing)
- [Facturapi — Información general sobre precios](https://help.facturapi.io/es/articles/9247074-informacion-general-sobre-precios)
- [Facturama — Planes y paquetes de folios](https://facturama.mx/planes-facturacion)
- [Facturama — API de Facturación Electrónica](https://facturama.mx/api-facturacion-electronica)
- [Finkok — Facturación OnDemand](https://www.finkok.com/ondemand.html)
- [Finkok — Sitio oficial](https://www.finkok.com/)
- Ver también: `Investigacion_Soft_Restaurant.md` (sección 9.13 Facturación), `ENSOULVE_Plan_Todo_Incluido.md`.
