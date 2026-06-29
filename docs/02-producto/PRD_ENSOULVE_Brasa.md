# PRD Maestro — ENSOULVE Brasa

**Plataforma de punto de venta en la nube para cualquier negocio, vendida por suscripción. Primer vertical: Restaurante. Primer cliente: Lalo's Birria (Mazatlán).**
*Bonito por fuera, seguro por dentro.*

> 📐 **Este PRD describe el vertical de Restaurante** (el primero que construimos). ENSOULVE Brasa es una **plataforma multi-giro**: ver el marco en **[Plataforma_y_Verticales.md](Plataforma_y_Verticales.md)** antes de leer, para no confundir "restaurante" (un vertical) con la plataforma completa.

**Documento:** PRD maestro del producto (visión + alcance + MVP).
**Fecha:** 25 de junio de 2026 · **Autor:** ENSOULVE · Escrito con `product-management:write-spec`.
**Fuentes:** `ENSOULVE_Especificacion_Funcional.md`, `ENSOULVE_Plan_Todo_Incluido.md`, `Plan_de_Fases_y_Tiempos.md`, `Investigacion_Soft_Restaurant.md`, `Comparativa_PACs_Facturacion.md`, `Pantallas_Clave_Mockups.html`.

---

## 1. Problem Statement

La mayoría de los restaurantes en México operan con **Soft Restaurant**, un sistema de Windows instalado localmente que cobra licencia por estación, vende por separado los módulos importantes (comandero móvil, KDS, analítica, delivery), depende del hardware del cliente y da soporte por bolsa de horas. El restaurantero **ya sabe usarlo**, pero paga de más, no puede operar desde el celular, no tiene buen domicilio ni avisos modernos, y cuando algo falla el soporte es lento y remoto.

Para una birria con **mucho domicilio** como Lalo's, el costo de no resolverlo es directo: **llamadas y pedidos que se pierden** en hora pico, recaptura manual, errores de dirección, y cero visibilidad en tiempo real para el dueño. El reto comercial de ENSOULVE: ofrecer algo que se **sienta igual de familiar** (para que adopten sin fricción) pero sea **nuevo, en la nube, más barato en valor, local y más moderno**.

---

## 2. Visión del producto

> **ENSOULVE Brasa es el sistema de restaurante que se siente como el de siempre, pero es nuevo, vive en la nube, corre en cualquier dispositivo y trae cosas que el software tradicional no tiene: menú digital con pedidos y una IA de voz que contesta el teléfono. Con soporte local en Mazatlán.**

No es una copia ni una piratería de Soft Restaurant: es software propio de ENSOULVE que usa a SR **solo como referencia de familiaridad**. Se vende por **una sola suscripción mensual + instalación**, todo incluido.

---

## 3. Goals (objetivos medibles)

**Objetivos de negocio (ENSOULVE):**
1. **Cerrar y poner en marcha a Lalo's Birria** como cliente fundador y caso de éxito en ≤ 6 meses.
2. **Validar el modelo de suscripción** ($2,500 instalación + $1,090/mes) con **margen positivo por cliente** desde el mes 2 (ver economía unitaria).
3. **Generar referidos:** ≥ 3 restaurantes nuevos recomendados por Lalo's en los primeros 6 meses de operación.
4. **Producto reutilizable multi-restaurante** (multi-tenant): dar de alta un cliente nuevo en ≤ 1 semana sin reescribir código.

**Objetivos de usuario (el restaurante):**
5. **Cero curva de aprendizaje:** el equipo opera el POS tras **1 sesión** de capacitación.
6. **No perder pedidos de domicilio:** que el 100% de las llamadas se contesten (humano o IA) en hora pico.
7. **Visibilidad para el dueño:** ventas y cortes del día **desde su celular**, en cualquier momento.
8. **Operación sin caídas:** que un corte de internet **no detenga** las ventas (modo offline).

---

## 4. Non-Goals (fuera de alcance, y por qué)

1. **No replicamos la app nativa Android de SR.** Vamos por **web/PWA** multi-dispositivo; una app de tienda añade costo y comisión sin valor para herramientas de personal.
2. **No construimos nuestro propio timbrado fiscal (PAC).** Integramos un **PAC existente** (Facturapi); construirlo es enorme y regulado.
3. **No hacemos hardware ni vendemos equipo.** Corre en lo que el cliente ya tiene; solo recomendamos periféricos.
4. **No entramos a nómina/contabilidad completa.** Damos reportes y exportación; la contabilidad fiscal completa es otro producto.
5. **No soportamos cadenas multinacionales en v1.** El foco es el restaurante independiente / pequeña cadena local (multi-sucursal ligero, no enterprise).
6. **La IA de voz no maneja quejas/casos complejos sola:** escala a humano. No es un agente "todo terreno" en v1.

---

## 5. Personas

| Persona | Quién es | Qué necesita del sistema |
|---|---|---|
| **Dueño** (Lalo) | Decide la compra; conoce a mucha gente | Ver ventas/cortes desde el cel, control, que su equipo no batalle, vender más |
| **Cajero** | Cobra y maneja el turno | Cobrar rápido, corte X/Z, sin errores, permisos |
| **Mesero** | Toma órdenes en mesa | Comandero en su celular, mapa de mesas, enviar a cocina |
| **Cocina** | Prepara | KDS claro, tiempos, marcar listo, enrutado por área |
| **Repartidor** | Lleva domicilios | Saber su pedido, dirección, estado |
| **Gerente** | Supervisa | Reportes, permisos, inventario, autorizar descuentos/cancelaciones |
| **Comensal / Cliente** | Come en mesa o pide a domicilio | Menú digital con fotos, pedir desde el cel, pedir por teléfono y que lo atiendan |
| **Operador ENSOULVE** | Instala y da soporte | Alta de cliente, carga de menú, multi-tenant, monitoreo |

---

## 6. User Stories (por persona, ordenadas por prioridad)

**Dueño**
- Como **dueño**, quiero ver las ventas y el corte del día **desde mi celular** para saber cómo va el negocio sin estar en la caja.
- Como **dueño**, quiero **editar el menú, precios y fotos desde mi celular** para no depender de nadie.
- Como **dueño**, quiero que **ninguna llamada de pedido se pierda** para no perder ventas en hora pica.

**Cajero**
- Como **cajero**, quiero **abrir turno con fondo** y hacer **corte X y Z** para cuadrar la caja como siempre lo hago.
- Como **cajero**, quiero **cobrar en efectivo, tarjeta, transferencia o combinado** y que calcule el cambio.
- Como **cajero**, quiero que **descuentos y cancelaciones requieran autorización** (PIN/biometría) para evitar fraudes.

**Mesero**
- Como **mesero**, quiero ver el **mapa de mesas con su estado** (libre/ocupada/cuenta impresa) para saber a quién atender.
- Como **mesero**, quiero **tomar la orden desde mi celular** y que llegue directo a cocina, sin ir a la caja.
- Como **mesero**, quiero **dividir, juntar y transferir cuentas** para manejar la mesa como el cliente pide.

**Cocina**
- Como **cocina**, quiero ver las **comandas en pantalla con su tiempo** y marcarlas "listo" para no perder el orden.

**Comensal / Cliente**
- Como **comensal**, quiero **escanear el QR de la mesa y pedir desde mi celular** con fotos del menú.
- Como **cliente de domicilio**, quiero **pedir por teléfono y que me atiendan al instante** aunque sea hora pico — aquí entra la **IA de voz**.
- Como **cliente frecuente**, quiero que **ya sepan mi dirección y mi pedido de siempre** para pedir en segundos.

**Operador ENSOULVE**
- Como **operador**, quiero **dar de alta un restaurante nuevo** (datos, menú, usuarios) en un panel, sin tocar código.
- Como **operador**, quiero **respaldos automáticos** y bitácora para dar soporte confiable.

---

## 7. Requirements (P0 / P1 / P2)

### Must-Have — P0 (sin esto no hay producto; = el MVP de Lalo's)

| # | Requisito | Criterio de aceptación (resumen) |
|---|---|---|
| P0-1 | **Acceso, usuarios, roles y turnos** | Login por usuario/PIN; abrir/cerrar turno con fondo; permisos por rol; bitácora |
| P0-2 | **Mapa de mesas** | Estados libre/ocupada/cuenta impresa; consumo y tiempos por mesa; abrir/cambiar/juntar/transferir |
| P0-3 | **Captura de orden + comanda** | Grupos→productos, modificadores, comentarios; enviar a área(s) de impresión/cocina |
| P0-4 | **Cobro / formas de pago** | Efectivo/tarjeta/transferencia/combinado; cambio; descuentos/cancelaciones con autorización |
| P0-5 | **Corte de caja X y Z** | Corte en pantalla + PDF; desglose por forma de pago; faltante/sobrante; envío WhatsApp/correo |
| P0-6 | **Comandero móvil (web)** | Tomar orden en iPhone/Android/tablet; en tiempo real, sin pisar a otro mesero |
| P0-7 | **Monitor de cocina (KDS)** | Comandas en pantalla con tiempos; marcar listo; enrutar por área |
| P0-8 | **Servicio a domicilio + Central de Pedidos** | Captura por teléfono; identificación de cliente; zonas con cargo; estados en vivo; repartidor |
| P0-9 | **Menú digital con QR (ver y pedir en mesa)** | QR por mesa; menú con fotos; pedir a la cuenta de la mesa |
| P0-10 | **Modo offline (PWA)** | La venta sigue ante corte de internet; sincroniza al volver |
| P0-11 | **Catálogos + carga de menú** | Productos, grupos, modificadores, áreas, formas de pago, mesas; editable desde el cel |
| P0-12 | **Reportes base + tablero del día** | Ventas, productos top, ticket promedio, por forma de pago; exportar |
| P0-13 | **Multi-tenant + respaldos** | Cada restaurante aislado; respaldos diarios automáticos |
| P0-14 | **Seguridad base** | Roles/permisos, contraseñas, autorizaciones, datos cifrados, aviso de privacidad |

### Nice-to-Have — P1 (mejora fuerte; fast-follow)

- **Menú digital en línea con pedidos (domicilio/recoger) + pago.**
- **Agente de IA de voz** (arranque): contesta, identifica cliente, toma pedido, lo crea, escala a humano.
- **Inventario con recetas y explosión de insumos**; costeo por platillo; alertas de reabasto.
- **Analítica avanzada** (horas pico, comparativos), **fidelización** (monederos/gift cards), **reservaciones**, **encuestas**.
- **Ticket digital y avisos por WhatsApp** (estados de pedido).

### Future Considerations — P2 (no en v1; diseñar sin cerrarles la puerta)

- **Facturación CFDI 4.0 + AutoFactura por QR** vía PAC (Facturapi) — Fase 3.
- **IA de voz completa** (conversación rica, sugerencia de extras, métricas, multi-llamada).
- **Integraciones con apps de reparto** (channel managers).
- **Multi-sucursal** para un mismo dueño; consolidado de reportes.
- **Marketplace de pagos / links de pago** y terminal integrada.

---

## 8. Definición del MVP (lo mínimo para arrancar con Lalo's)

**MVP = todos los P0 (= Fase 0 + Fase 1).** Con eso Lalo's **deja de necesitar Soft Restaurant** y opera 100% con ENSOULVE Brasa: POS completo (mesas, comanda, cobro, corte), comandero móvil, KDS, Central de Pedidos con domicilio, menú QR para pedir en mesa, modo offline, catálogos y reportes base, multi-tenant y seguridad.

**Fuera del MVP (llegan después, sin frenar la operación):** menú digital en línea con pago (P1), IA de voz (P1→P2), inventario con recetas (P1), CFDI (P2), integraciones de reparto (P2).

> Criterio de "MVP listo": Lalo's puede **abrir turno, vender en mesa y domicilio, cobrar, hacer corte Z y ver su reporte del día**, en sus dispositivos actuales, aguantando un corte de internet — sin usar Soft Restaurant ni un día más.

---

## 9. Success Metrics

**Leading (días–semanas tras el go-live):**
- **Adopción del equipo:** 100% de cajeros/meseros operando sin asistencia en ≤ 1 semana.
- **Tasa de captura de pedidos:** ≥ 99% de llamadas de domicilio atendidas en hora pico (humano + IA).
- **Tiempo de cobro:** ≤ el de su sistema anterior (medir antes/después).
- **Errores/caídas:** 0 ventas perdidas por corte de internet (gracias a offline).
- **Uso del menú QR:** % de mesas que piden por QR.

**Lagging (semanas–meses):**
- **Permanencia:** Lalo's continúa tras el mes gratis y completa los 6 meses.
- **Crecimiento de domicilio:** +% de pedidos de domicilio vs. antes (atribuible a Central de Pedidos + IA de voz + menú en línea).
- **Referidos:** ≥ 3 restaurantes recomendados en 6 meses.
- **Margen por cliente:** positivo desde el mes 2 (ver economía unitaria).
- **Satisfacción:** el dueño recomendaría ENSOULVE (NPS informal / testimonial).

*(Método de medición y metas finas se afinan en el doc de métricas con `product-management:metrics-review`.)*

---

## 10. Open Questions (con dueño de la respuesta)

- **[Negocio]** ¿El cliente paga directo los timbres SAT y los minutos de la IA de voz, o ENSOULVE los traslada en la mensualidad con un tope? → define economía unitaria.
- **[Técnico]** Stack y hosting definitivos para multi-tenant y tiempo real (¿Postgres + realtime?, ¿qué nube?). → doc de arquitectura.
- **[Técnico/IA]** Proveedor de voz/telefonía para la IA: **Twilio (ConversationRelay)** confirmado vs. alternativas; número local 669. → doc de IA de voz.
- **[Legal]** Aviso de privacidad y cumplimiento **LFPDPPP** para datos de clientes/CRM; consentimiento para llamadas grabadas/IA. → doc de seguridad.
- ✅ **[Producto — RESUELTO]** Menú digital en línea: **pago contra entrega en v1**; el pago en línea (tarjeta/transferencia/link) se suma como mejora en Fase 2.
- ✅ **[Operación — RESUELTO]** Carga de menú: **se captura de cero** en la instalación como base; **se intenta importar de Soft Restaurant si es posible**, pero no se depende de ello.

---

## 11. Timeline Considerations

> Las semanas siguientes son **alcance/orden** (línea base full-time). El **cronograma vigente** (demo primero, velocidad IA, equipo real) está en `../01-negocio/Estrategia_Ganar_Lalos.md` §8 y `../00-equipo/Equipo_y_Cronograma_Real.md`.

Orden de entrega (de `../06-entrega/Plan_de_Fases_y_Tiempos.md`):
- **Fase 0 (1–2 sem):** instalación, carga de menú, capacitación → arranca con anticipo 50% de instalación.
- **Fase 1 / MVP:** todos los P0 → Lalo's opera la mesa; empieza el mes gratis.
- **Fase 2 (7–9 sem):** P1 — menú en línea, IA de voz (arranque), inventario, analítica, fidelización.
- **Fase 3 (5–7 sem):** P2 — CFDI/AutoFactura, IA de voz completa, integraciones de reparto.

**Dependencias duras:** PAC (Facturapi) para CFDI; proveedor de voz (Twilio) para IA; números/registro de telefonía; cumplimiento de privacidad antes de manejar datos de clientes.

---

## 12. Próximos documentos de planeación (derivados de este PRD)

1. **Arquitectura técnica + modelo de datos** (multi-tenant, PWA/offline, seguridad).
2. **Inventario de pantallas (sitemap) + matriz de roles/permisos.**
3. **Arquitectura de la IA de voz** (Twilio ConversationRelay + herramientas del sistema).
4. **Plan de integraciones** (PAC, voz, WhatsApp, pagos, reparto, impresoras).
5. **Economía unitaria por cliente** (costos vs. $1,090/mes).
6. **Seguridad y cumplimiento** (LFPDPPP, PCI, accesos, respaldos).
7. **Backlog por sprints** (`product-management:sprint-planning`), **QA**, **onboarding** y **go-to-market**.
