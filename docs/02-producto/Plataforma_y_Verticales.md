# ENSOULVE Brasa — Plataforma y Verticales (tipos de negocio)

*Decisión de fondo del producto. Fecha: 26 de junio de 2026.*
**Lee esto para entender el alcance real del producto.** Es el marco que evita confusión: explica por qué la mayoría de la documentación habla de "restaurante" y cómo encaja todo en una sola plataforma.

> **Idea en una frase:** **ENSOULVE Brasa es UNA plataforma de punto de venta para CUALQUIER negocio.** Al suscribirse, el dueño **elige su tipo de negocio (giro)** y el sistema se configura solo para ese giro. No son varios productos: es **un producto con varios "trajes".**

---

## 1. Qué cambió (y qué NO)

- **Antes (cómo nació la doc):** se planeó como POS de **restaurante** para Lalo's Birria. Por eso ~290 menciones de "restaurante/Brasa" en los documentos.
- **Ahora:** ENSOULVE Brasa es una **plataforma multi-giro**. El restaurante es **un** vertical (el de Lalo's), no el único — y **ya no es el primero que se construye** (ver §8: Comercio va primero, decisión 28-jun-2026).
- **Qué NO cambió:** **toda la documentación existente sigue siendo válida** — describe el **vertical de Restaurante**, que se retomará como segundo vertical. No se reescribe; se le pone este marco encima.
- **El nombre no cambia:** la plataforma se llama **ENSOULVE Brasa** (decisión de marca). Internamente hablamos de "verticales" o "giros".

---

## 2. El modelo: Núcleo común + Verticales + Especializaciones

```
                        ┌─────────────────────────────────────────┐
                        │            ENSOULVE Brasa                │
                        │            (la plataforma)               │
                        └─────────────────────────────────────────┘
   ┌──────────────────────────── NÚCLEO COMÚN (el 70%) ────────────────────────────┐
   │ cobro · formas de pago · corte/turnos · catálogo · inventario base · clientes  │
   │ /CRM · reportes · usuarios/roles · multi-tenant · OFFLINE · CFDI · WhatsApp     │
   └───────────────────────────────────────────────────────────────────────────────┘
         ▲ se elige al suscribirse (tipo de negocio) → prende el vertical correcto
   ┌─────────────────┬─────────────────────────────────┬───────────────────────────┐
   │ 🍽️ RESTAURANTE   │ 🛒 COMERCIO / MOSTRADOR          │ 💈 SERVICIOS / CITAS       │
   │ (alimentos)     │ (retail)                        │ (citas)                   │
   ├─────────────────┼─────────────────────────────────┼───────────────────────────┤
   │ mesas, KDS,     │ lector de código de barras,     │ agenda/citas,             │
   │ comandero,      │ checkout rápido, venta por      │ servicios, comisiones,    │
   │ modificadores,  │ pieza/peso/bulto/medida,        │ profesionales,            │
   │ domicilio/Call  │ FIADO/crédito, variantes        │ recordatorios             │
   │ Center, propinas│ (talla/color), lotes/caducidad, │                           │
   │ IA de voz,      │ proveedores, inventario fuerte  │                           │
   │ menú QR         │                                 │                           │
   └─────────────────┴─────────────────────────────────┴───────────────────────────┘
```

**Cuántos "tipos" hay en realidad:** el mercado lista **30+ giros**, pero todos caen en **3 familias** y se resuelven por **configuración**. No hacemos 30 sistemas; hacemos **núcleo + 3 verticales + opciones del giro.**

---

## 3. Las 3 familias y los giros que cubren

| Familia (vertical) | Pantalla principal | Giros que cubre | Módulos clave que prende |
|---|---|---|---|
| **🍽️ Restaurante / Alimentos** | Mapa de mesas / mostrador | Restaurante, taquería, **birria** (Lalo's), cafetería, bar, comida rápida, food truck, fonda, marisquería | Mesas, comandero, KDS, modificadores, domicilio + Call Center, propinas, IA de voz, menú QR |
| **🛒 Comercio / Mostrador** | Cobro con escáner / búsqueda | **Abarrotes**, **forrajes**, ferretería, papelería, farmacia, refaccionaria, carnicería, boutique/ropa, dulcería, licorería, tortillería, joyería, vinos | Código de barras, checkout rápido, **fiado/crédito**, venta por **pieza/peso/medida/bulto**, variantes (talla/color), lotes/caducidad, proveedores |
| **💈 Servicios / Citas** | Agenda + venta | Salón, barbería, estética, spa, taller mecánico, lavandería, consultorio | Agenda/citas, catálogo de **servicios**, comisiones por profesional, recordatorios |

*(Giros muy específicos = el mismo vertical + una opción: farmacia = Comercio + lotes/caducidad; licorería = Comercio + verificación de edad; ropa = Comercio + tallas/colores; carnicería/forraje = Comercio + venta por peso/bulto.)*

---

## 4. Cómo lo elige el cliente (al suscribirse)

1. En el **alta** (panel del operador o auto-registro), el dueño elige su **giro** de una lista (Abarrotes, Forrajes, Restaurante, Ferretería, Salón…).
2. El giro se **mapea a una familia** (Restaurante / Comercio / Servicios).
3. El sistema **configura solo**: pantalla principal, módulos activos y opciones del giro (fiado, peso, lotes, etc.).
4. Todo se puede **ajustar después** (prender/apagar módulos) desde configuración.

> Para el dueño: *"¿Qué vendes?" → eliges tu giro → tu punto de venta queda listo para TU negocio.*

---

## 5. El "Núcleo común" (sirve a TODOS los giros)

Ya está planeado y no cambia entre giros: **cobro, formas de pago, corte de caja, turnos, catálogo de productos, inventario base, clientes/CRM, reportes, usuarios/roles, multi-tenant, modo offline, facturación CFDI, notificaciones/WhatsApp.** Eso es el ~70% del trabajo, reutilizado por todos.

---

## 6. Lo específico de **Comercio** (el PRIMER vertical a construir — abarrotes/forrajes del papá)

> **Referencia del vertical Comercio:** [../04-investigacion/Investigacion_Eleventa.md](../04-investigacion/Investigacion_Eleventa.md) — análisis de **Eleventa**, el POS que usa el papá de Abraham (el "Soft Restaurant de las tiendas"). De ahí sale la lista de familiaridad a respetar y los huecos a aprovechar (recargas, pago de servicios, catálogo precargado, fiado con recordatorios).

Esto es lo que NO tiene el vertical de restaurante y hay que sumar para tiendas:
- **Lector de código de barras** y **checkout rápido** (muchos artículos por venta).
- **Venta por unidad / peso / medida / bulto** (kg, gramo, pieza, metro, caja, saco) — clave en abarrotes, forrajes, ferretería, carnicería.
- **Fiado / crédito de clientes** (la "libreta") — muy usado en abarrotes y forrajes; con saldo, abonos y recordatorios.
- **Variantes** (talla/color) para ropa; **lotes/caducidad** para farmacia.
- **Inventario fuerte** y **proveedores / cuentas por pagar** (ya parcialmente en la doc de inventario).
- **Catálogo precargado de arranque** (que la tienda no capture miles de productos a mano — Eleventa lo trae y lo esperan).
- **Recargas electrónicas** (tiempo aire) y **pago de servicios** (luz, etc.) — ingreso típico del abarrote; lo dan por hecho.
- **Sin** mesas, cocina, comandero ni propinas.

---

## 7. Impacto en arquitectura y datos (resumen)

- **`tenant.tipo_negocio`** (giro) + **`familia`** (restaurante/comercio/servicios) definen módulos y pantalla principal.
- **Módulos activables** por tenant (flags): mesas, KDS, fiado, peso, citas, etc.
- **Entidades extra para Comercio:** producto con `codigo_barras`, `unidad_venta` (pieza/kg/bulto…), `cuenta_credito`/`fiado` por cliente, `variante` (talla/color), `lote`/`caducidad`.
- La arquitectura **multi-tenant + modular** que ya elegimos **ya soporta esto** — solo hay que diseñarlo extensible desde el día 1 (no clavar todo a "restaurante").
- Detalle a reflejar en `../03-tecnico/Arquitectura_Tecnica.md` y `../03-tecnico/Modelo_de_Datos.md`.

---

## 8. Orden de construcción (decisión 28-jun-2026 — Comercio primero)

> **Cambio importante:** este orden se **invirtió** el 28-jun-2026. Antes era "Restaurante primero"; ahora se construye **Comercio primero**, con el negocio del papá de Abraham como cliente real + piloto. Registro en [../_meta/ESTADO_DEL_PROYECTO.md](../_meta/ESTADO_DEL_PROYECTO.md).

1. **Vertical Comercio primero** — ancla y piloto: **el negocio del papá de Abraham** (abarrotes/forrajes, hoy en Eleventa). Entra como **cliente real + piloto de bajo riesgo**: lo usa a diario y nos deja pulir el producto en operación real (cobro, inventario, fiado, offline) sin riesgo reputacional. Referencia del incumbente: [../04-investigacion/Investigacion_Eleventa.md](../04-investigacion/Investigacion_Eleventa.md).
2. **Diseñar el núcleo y los datos extensibles desde ya** (con `tipo_negocio`), para que Restaurante se enchufe después sin rehacer. El núcleo común (~70%) se construye una sola vez.
3. **Vertical Restaurante segundo** — es **Lalo's**, que **sigue siendo la meta comercial y la mina de oro de referidos** (mundo restaurantero). Toda la doc de "restaurante" ya está lista para cuando se retome. Estrategia: [../01-negocio/Estrategia_Ganar_Lalos.md](../01-negocio/Estrategia_Ganar_Lalos.md).
4. **Vertical Servicios** — cuando llegue un cliente de ese giro.

> **Doble mina de referidos:** el papá ancla el mundo de **tiendas** y Lalo's ancla el mundo **restaurantero**. Empezar por el papá no quita a Lalo's; solo cambia el orden.

---

## 9. Para que NO quede confuso (regla de lectura de la doc)

- **La mayoría de los documentos describen el vertical de RESTAURANTE** (se redactó primero, para Lalo's). Sigue siendo válido, pero **ya no es lo primero que se construye** — ver §8.
- **Lo primero que se construye es el vertical COMERCIO** (§6), para el negocio del papá (cliente real + piloto). Esa parte aún está menos detallada que Restaurante y es el siguiente gran bloque de planeación.
- **Este documento es el marco de la plataforma.** Cuando leas "restaurante/mesas/KDS/IA de voz", es el **vertical Restaurante** (segundo en orden de construcción).
- Lo que aplica a **todos** los giros es el **Núcleo común** (§5).

---

## Documentos relacionados
[../_meta/ESTADO_DEL_PROYECTO.md](../_meta/ESTADO_DEL_PROYECTO.md) · [PRD_ENSOULVE_Brasa.md](PRD_ENSOULVE_Brasa.md) · [../03-tecnico/Arquitectura_Tecnica.md](../03-tecnico/Arquitectura_Tecnica.md) · [../03-tecnico/Modelo_de_Datos.md](../03-tecnico/Modelo_de_Datos.md) · [../01-negocio/Estrategia_Ganar_Lalos.md](../01-negocio/Estrategia_Ganar_Lalos.md)

## Fuentes
- [Tipos de POS por industria 2026 — business.com](https://www.business.com/categories/best-pos-systems/) · [POS retail/restaurant/servicios](https://www.poszeo.com/blog-channel/best-pos-systems-for-small-business-2026/)
- [Giros de POS en México — SICAR](https://www.sicar.mx/giros-comerciales) · [Sistema de abarrotes — SICAR X](https://www.sicarx.com/sistema-de-abarrotes-punto-de-venta) · [Catálogo de giros (SARE/SCIAN)](https://www.armeria.gob.mx/archivos-2015-2018/ayuntamiento/sare/Catalogo_de_giros_SARE.pdf)
