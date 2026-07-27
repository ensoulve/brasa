# ENSOULVE — Plan de Fases y Tiempos de Entrega

**Sistema de Restaurante para Lalo's Birria — la versión nueva y mejorada de Soft Restaurant + Central de Pedidos.**
*Bonito por fuera, seguro por dentro.*

**Fecha:** 25 de junio de 2026 · Documento de planeación de entrega.

---

## 0. Cómo leer este plan

> ⚠️ **Nota de consistencia (importante):** las semanas de este documento son la **línea base de ALCANCE** (qué módulo va en qué fase y su tamaño relativo), calculadas con el supuesto inicial de "un desarrollador full-time". **NO son el cronograma comprometido.** El **cronograma vigente** —equipo real (Abraham medio tiempo + Claude Code/Cowork), **demo primero** y **velocidad IA**— manda y está en [../01-negocio/Estrategia_Ganar_Lalos.md](../01-negocio/Estrategia_Ganar_Lalos.md) §8 y [../00-equipo/Equipo_y_Cronograma_Real.md](../00-equipo/Equipo_y_Cronograma_Real.md). Usa este doc para **qué se construye y en qué orden**; usa esos para **cuándo**.

- **Todo el alcance ya está cerrado** y entra en la suscripción (ver `../01-negocio/ENSOULVE_Plan_Todo_Incluido.md`). Lo que aquí se reparte es el **orden de entrega** (los tiempos exactos los gobiernan los docs de estrategia/equipo).
- Cada módulo replica una parte real de **Soft Restaurant** (con su mismo vocabulario) y la mejora. Las referencias entre paréntesis apuntan a `ENSOULVE_Especificacion_Funcional.md`.
- Los tiempos asumen **un desarrollador principal** trabajando enfocado, con bloques de prueba con el cliente al final de cada fase. Si entra más gente, los tiempos se comprimen.
- **Regla de entrega:** nada llega "a medias". Cada fase termina con algo **usable en producción** en Lalo's Birria.

> **Compromiso con el cliente:** Lalo's Birria empieza a **operar de verdad al terminar la Fase 1**. Las fases 2 y 3 suman poder sin frenar la operación.

---

## 1. Vista general (cronograma)

| Fase | Foco | Duración | Semana acumulada |
|---|---|---|---|
| **Fase 0** | Instalación, carga de menú y capacitación | 1–2 semanas | S1–S2 |
| **Fase 1** | Operación diaria: POS + comandero + cocina + caja + Call Center + menú QR + offline | 8–10 semanas | S3–S12 |
| **Fase 2** | Inventarios con recetas, analítica, fidelización, reservaciones, encuestas, **Menú Digital con pedidos en línea** y **arranque del Agente de IA de voz** | 7–9 semanas | S13–S21 |
| **Fase 3** | Facturación CFDI/AutoFactura (PAC), **IA de voz completa** e integraciones con apps de reparto | 5–7 semanas | S22–S28 |

**Tiempo total estimado a producto completo (familiaridad de SR + módulos modernos): ~6.5–7 meses (26–28 semanas).**
Lalo's Birria queda **operando en la semana ~12** (fin de Fase 1); el resto —incluido el menú digital y la IA de voz— se entrega en vivo, sin parar el negocio.

---

## 2. Fase 0 — Arranque (instalación) · 1–2 semanas

Esto es lo que cubre el **pago de instalación ($2,500)** y arranca con el anticipo del 50%.

| Entregable | Basado en SR | Tiempo |
|---|---|---|
| Alta del restaurante en la nube, dominio/acceso y branding | — | 2 días |
| **Carga del menú** (grupos, productos, modificadores, precios, fotos) | Catálogos de productos (Espec. §3.1) | 3–4 días |
| Configuración general: áreas de venta, áreas de impresión, formas de pago, folios, impuestos, propinas | "Configuración general" SR (Espec. §2) | 2 días |
| Alta de usuarios y perfiles (cajero, mesero, gerente) | Perfiles de seguridad SR (Espec. §1) | 1 día |
| Conexión de impresoras (tickets/cocina) y dispositivos | Configuración de estaciones SR (Espec. §2.2) | 1–2 días |
| **Capacitación al equipo** (1 sesión) + guía rápida ilustrada | — (mejora ENSOULVE) | 1 día |

**Resultado:** el sistema queda configurado y el equipo capacitado para arrancar la Fase 1 con datos reales.

---

## 3. Fase 1 — Operación diaria · 8–10 semanas (núcleo del sistema)

El corazón del POS. Al terminar, Lalo's **deja de necesitar Soft Restaurant**.

### 3.1 Acceso, turnos y caja · ~1.5 semanas
Login por usuario/PIN, apertura de turno con fondo, **corte X y Z**, retiros/depósitos, propinas, abrir cajón. *(Espec. §4.1)*
**Mejora:** corte en pantalla + PDF, envío por **WhatsApp/correo**, faltante/sobrante.

### 3.2 Servicio comedor + mapa de mesas · ~2 semanas
**Mapa de mesas** con colores por estado (libre/ocupada/cuenta impresa), consumo y tiempos por mesa; abrir mesa, asignar mesero/comensales; dividir cuenta, juntar mesas, cambio de mesero, transferir. *(Espec. §4.2 · SR Pro)*
**Mejora:** alerta de "mesa olvidada", dividir por comensal arrastrando, tiempo real multi-dispositivo.

### 3.3 Captura de orden + comanda · ~1.5 semanas
Grupo → producto → cantidad, **modificadores** y comentarios; enviar comanda a áreas de impresión/cocina; productos compuestos y presentaciones. *(Espec. §3.1, §4.2)*
**Mejora:** búsqueda rápida, favoritos/combos de birria, foto del producto.

### 3.4 Cobro / formas de pago · ~1 semana
Efectivo / tarjeta / **transferencia** / combinado, cálculo de cambio, propina, descuentos y cancelaciones con autorización. *(Espec. §4.2 paso 7 · SR cobro)*
**Mejora:** ticket digital por **WhatsApp**, link de pago, permisos por PIN/biometría.

### 3.5 Comandero móvil + Monitor de cocina (KDS) · ~1.5 semanas
Comandero web en **iPhone/iPad/Android/PC**; KDS en cualquier pantalla con tiempos por platillo, alertas de demora, marcar "listo" y enrutar a cocina/barra/parrilla. *(Espec. §5 · add-ons SR vueltos estándar)*

### 3.6 Servicio a domicilio + **Central de Pedidos (Call Center)** · ~2 semanas
Captura de cliente/dirección/zona con **cargo automático**, asignación a repartidor, estados en vivo (recibido → cocina → en camino → entregado). **Call Center:** una sola pantalla, **identificación del cliente por teléfono**, CRM de direcciones, tablero del día. *(Espec. §4.3, §11 · lo que SR no tiene)*

### 3.7 Menú digital QR + modo offline (PWA) · ~1 semana
Menú QR para pedir desde la mesa/casa; **PWA con modo offline** que aguanta cortes de internet (paridad con la operación local de SR). *(Espec. §0, Investigación §8)*

**Resultado Fase 1:** POS completo en producción, multi-dispositivo, con Call Center y offline. **Lalo's ya opera 100% con ENSOULVE.**

---

## 4. Fase 2 — Inventario, analítica y fidelización · 6–8 semanas

Lo que da control de costos y herramientas de crecimiento. Se entrega **sin frenar la operación**.

| Bloque | Basado en SR | Tiempo |
|---|---|---|
| **Inventario con recetas y explosión de insumos** (compras, proveedores, cuentas por pagar, almacenes, traspasos, mermas, costeo por platillo) | Operaciones/inventario SR (Espec. §6) | 3–4 semanas |
| **Analítica / tablero en vivo** (ventas del día, top de productos, horas pico, ticket promedio, +50 reportes, exportar Excel/PDF) | Analytics SR (add-on) + Reportes (Espec. §7, §9) | 1.5–2 semanas |
| **Fidelización** (monederos, prepago, gift cards, bonificaciones) | Fidelización SR (Espec. §6.1) | 1 semana |
| **Reservaciones** y comisionistas | Reservaciones SR (Espec. §3.2) | 0.5–1 semana |
| **Encuestas de satisfacción** automáticas | Encuestas SR | 0.5 semana |
| **Menú Digital con pedidos en línea** (carrito, zonas, pago, conectado a Central de Pedidos y cocina) | Lo que SR no tiene (Espec. §11.1) | 1.5–2 semanas |
| **Arranque del Agente de IA de voz** (telefonía + speech-to-text/TTS + crear pedido + identificación de cliente) | Lo que SR no tiene (Espec. §11.2) | 1.5–2 semanas |

**Resultado Fase 2:** control de costos real, tablero gerencial desde el celular del dueño, herramientas para aclientarse (fidelización + encuestas), **menú digital vendiendo en línea** y la **IA de voz contestando llamadas básicas**.

---

## 5. Fase 3 — Facturación CFDI, IA de voz completa e integraciones · 5–7 semanas

Lo más pesado fiscal y técnicamente, por eso va al final. Detalle del PAC en `Comparativa_PACs_Facturacion.md`.

| Bloque | Basado en | Tiempo |
|---|---|---|
| Integración del **PAC (Facturapi)** vía adaptador intercambiable | CFDI SR (timbres aparte) | 1.5–2 semanas |
| **Facturación CFDI 4.0**: ingreso, egreso, **CFDI global**, complemento de pago (REP), cancelación, PDF con branding | Facturación SR (Espec. §8) | 1.5 semanas |
| **AutoFactura por QR** en el ticket (el cliente se factura solo) | AutoFactura SR Pro | 1 semana |
| **IA de voz completa**: conversación natural, sugerencia de extras, escalamiento a humano, tablero de llamadas y métricas | Lo que SR no tiene (Espec. §11.2) | 1.5–2 semanas |
| **Integraciones con apps de reparto / channel managers** | Delivery Hub SR (add-on) | 1–1.5 semanas |

**Resultado Fase 3:** paridad fiscal total con Soft Restaurant Pro (incluida la AutoFactura que ellos cobran extra), la **IA de voz tomando pedidos de forma autónoma y conectada a todo**, y conexión con plataformas de reparto. El cliente solo paga sus timbres SAT y los minutos de telefonía de la IA.

---

## 6. Hitos de cobro alineados a las fases

Coherente con el modelo ya cerrado (instalación $2,500 + suscripción $1,090/mes, primer mes gratis):

| Momento | Evento comercial |
|---|---|
| Inicio Fase 0 | **Anticipo 50% de instalación** ($1,250) para arrancar |
| Fin Fase 0 / inicio operación | Liquidación de instalación; **comienza el mes gratis** de prueba |
| Fin del mes gratis (post Fase 1) | Si continúan, arranca **suscripción $1,090/mes** y permanencia de 6 meses |
| Fases 2 y 3 | Se entregan **dentro de la misma suscripción**, sin cargo adicional |

---

## 7. Riesgos y cómo los cuidamos

| Riesgo | Mitigación |
|---|---|
| Cortes de internet (SR es local y aguanta) | **PWA con modo offline** desde Fase 1 (§3.7) |
| Curva de aprendizaje | Mismo vocabulario y flujos que SR + capacitación de 1 sesión (Espec. §13) |
| Facturación CFDI es lo más complejo | Se aísla en Fase 3 con un PAC ya hecho (no desde cero); adaptador intercambiable |
| Alcance grande (paridad total) | Entrega por fases; Lalo's opera desde la Fase 1, lo demás suma en vivo |
| Migración del menú actual | Carga la hacemos nosotros en Fase 0; idealmente importando de su Soft Restaurant |

---

## Fuentes y documentos relacionados

- `ENSOULVE_Especificacion_Funcional.md` — qué construye cada módulo (referencia SR).
- `ENSOULVE_Plan_Todo_Incluido.md` — modelo comercial y alcance por fases.
- `Investigacion_Soft_Restaurant.md` — funciones, add-ons y pantalla por pantalla de SR.
- `Comparativa_PACs_Facturacion.md` — detalle de la Fase 3 (facturación).
