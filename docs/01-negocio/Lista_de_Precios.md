# ENSOULVE Brasa — Lista de Precios (propuesta)

*Fecha: 26 de junio de 2026 · MXN.* **Decisión final: de Abraham.** Propuesta basada en el competitivo ([Brief_Competitivo.md](Brief_Competitivo.md), [../04-investigacion/Investigacion_Eleventa.md](../04-investigacion/Investigacion_Eleventa.md)) y en [Economia_Unitaria.md](Economia_Unitaria.md).

> **Cambio de modelo (26-jun-2026):** pasamos de **un solo plan "Todo Incluido"** a una **escalera de 3 planes por funciones** (Básico → Negocio → Completo). Razón: al volvernos **plataforma multi-giro** ([../02-producto/Plataforma_y_Verticales.md](../02-producto/Plataforma_y_Verticales.md)), un mismo precio no puede servir a un **abarrote** y a un **restaurante con IA de voz**. El antiguo "Todo Incluido" pasa a ser el plan **Completo** (el de arriba). Técnicamente, **cada plan es un paquete de los `modulos_activos`** que ya existen en el modelo de datos.

---

## 1. Principios de precios
- **Escalera por funciones:** los planes baratos sirven naturalmente a **tiendas** (abarrotes/forrajes); los caros, a **restaurantes** full.
- **Por debajo de los incumbentes** en cada mundo: bajo Parrot ($1,800–2,800/mes) en restaurante; entrada accesible frente a Eleventa (pago único ~$1,499) en tiendas.
- **El consumo va por fuera** (pass-through): timbres CFDI, minutos de IA de voz, WhatsApp, comisión de pasarela, comisión de apps de delivery. Esto **protege el margen** de los planes baratos.
- **Lalo's = precio fundador**, en el plan Completo (su valor son los **referidos**, no su mensualidad).

---

## 2. Los 3 planes (precios de partida — a validar/cerrar por Abraham)

| | **Básico** | **Negocio** | **Completo** |
|---|---|---|---|
| **Precio mensual** | **$89/mes** | **~$349/mes** | **~$890–1,090/mes** |
| **Precio anual** (≈2 meses gratis) | **~$890/año** | **~$3,490/año** | **~10× mensual** |
| **Instalación** (única) | **$0–$500** (auto-alta guiada) | **~$1,500** | **$2,500–$3,500** (montaje + capacitación) |
| **Para quién** | Abarrote/changarro, taquería de mostrador | Tienda con varias cajas, restaurante chico-mediano | Restaurante full (tipo Lalo's) |
| **Soporte** | WhatsApp/chat (bajo toque) | Prioritario (remoto/telefónico) | Local prioritario (en sitio) |
| **Modelo** | **Volumen** (muchos, poco toque) | Mixto | **Alto toque** (pocos, mucho valor) |

> **Por qué $89 funciona (y su condición):** el costo de servir un restaurante es alto por el **soporte en sitio**. Una tienda en plan Básico **no lleva ese toque**: se da de alta sola (con catálogo precargado) y se apoya por WhatsApp. Así el costo por cliente baja a casi solo infraestructura (multi-tenant ≈ bajo), y $89 **deja margen delgado pero positivo** y **escala por volumen**. Si a un Básico le damos trato de restaurante, **pierde dinero** — ver [Economia_Unitaria.md](Economia_Unitaria.md) §8.

---

## 3. Matriz de funciones (qué incluye cada plan)

*Cada función = uno o varios `modulos_activos` del [Modelo de Datos](../03-tecnico/Modelo_de_Datos.md). Los planes son acumulativos (Negocio incluye todo Básico; Completo incluye todo Negocio).*

| Función | Básico | Negocio | Completo |
|---|:---:|:---:|:---:|
| Cobro / punto de venta (escáner o táctil) | ✓ | ✓ | ✓ |
| Catálogo de productos (+ precargado para tiendas) | ✓ | ✓ | ✓ |
| Inventario básico (existencias, alta/baja) | ✓ | ✓ | ✓ |
| Corte de caja (X/Z) | ✓ | ✓ | ✓ |
| Clientes (directorio básico) | ✓ | ✓ | ✓ |
| Reportes básicos (ventas del día, más vendidos) | ✓ | ✓ | ✓ |
| Facturación CFDI *(timbres pass-through)* | ✓ | ✓ | ✓ |
| Modo offline | ✓ | ✓ | ✓ |
| 1 caja / estación | ✓ | — | — |
| **Multi-caja** (varias estaciones) | — | ✓ | ✓ |
| **Multi-usuario** con roles/permisos + PIN | — | ✓ | ✓ |
| **Fiado / crédito** con estado de cuenta | — | ✓ | ✓ |
| **Venta por peso / báscula** | — | ✓ | ✓ |
| **Proveedores / compras / alertas de stock** | — | ✓ | ✓ |
| **Mesas + comandero** (restaurante) | — | ✓ | ✓ |
| **Ticket y avisos por WhatsApp** | — | ✓ | ✓ |
| Reportes avanzados | — | ✓ | ✓ |
| **IA de voz** (contesta el teléfono, toma pedidos) | — | — | ✓ |
| **Menú digital con pedidos** (QR + en línea) | — | — | ✓ |
| **Domicilio + delivery (Rappi/Uber/Didi)** | — | — | ✓ |
| **KDS** (pantalla de cocina) | — | — | ✓ |
| **Multi-sucursal** (varias ubicaciones en un panel) | — | — | ✓ |
| Recargas electrónicas / pago de servicios *(tiendas)* | opcional | ✓ | ✓ |

*(Los giros de tienda no usan mesas/KDS/IA de voz aunque su plan los incluya; usan lo que su `tipo_negocio` prende. Ver [Plataforma_y_Verticales.md](../02-producto/Plataforma_y_Verticales.md).)*

---

## 4. Consumo que paga el cliente (no incluido, pass-through)
Timbres CFDI, minutos de IA de voz, conversaciones de WhatsApp, comisión de pasarela y comisión de apps de delivery. Detalle y costos en [Economia_Unitaria.md](Economia_Unitaria.md) §4.

## 5. Caso Lalo's (fundador)
Plan **Completo** a **precio fundador $1,090/mes**, primer mes gratis, instalación $2,500 (anticipo 50%), permanencia 6 meses. Su valor real = **referidos** (ver [Estrategia_Ganar_Lalos.md](Estrategia_Ganar_Lalos.md)).

## 6. Incentivo de referidos
Por cada negocio referido que contrate, **un mes de descuento** (o equivalente) para quien refiere. Términos: Abraham.

## 7. A definir por Abraham
- Precio final de **Negocio** y **Completo** (rango propuesto arriba).
- IVA: ¿precios + IVA o IVA incluido?
- Si el **Básico** lleva permanencia o es libre (recomendado: anual con descuento como ancla de permanencia).
- Términos del incentivo de referidos.

---

## Documentos relacionados
[ENSOULVE_Plan_Todo_Incluido.md](ENSOULVE_Plan_Todo_Incluido.md) · [Economia_Unitaria.md](Economia_Unitaria.md) · [Brief_Competitivo.md](Brief_Competitivo.md) · [../02-producto/Plataforma_y_Verticales.md](../02-producto/Plataforma_y_Verticales.md) · [../04-investigacion/Investigacion_Eleventa.md](../04-investigacion/Investigacion_Eleventa.md)
