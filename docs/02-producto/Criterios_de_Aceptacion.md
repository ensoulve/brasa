# ENSOULVE Brasa — Criterios de Aceptación (flujos críticos)

*Cierra la brecha I3. Fecha: 25 de junio de 2026.*
**Para qué:** que lo que **toca dinero** se construya y se pruebe sin ambigüedad. Formato **Dado / Cuando / Entonces**. Estos son los casos que **deben pasar** antes de mergear o salir a producción.

> Regla de oro: ninguna función de esta lista llega a producción sin sus criterios verdes + revisión de Abraham.

---

## 1. Cobro

**CA-COBRO-1 — Cobro en efectivo con cambio**
- **Dado** una cuenta con total $644.60 y forma de pago "efectivo",
- **Cuando** el cajero captura "recibido $700.00" y confirma,
- **Entonces** el sistema calcula **cambio $55.40**, cierra la cuenta, marca la mesa como libre y registra el pago.

**CA-COBRO-2 — Pago combinado**
- **Dado** un total $644.60,
- **Cuando** se paga $400 con tarjeta y $244.60 en efectivo,
- **Entonces** la suma de pagos = total exacto; si falta o sobra, **no** permite cerrar hasta cuadrar.

**CA-COBRO-3 — Descuento/cancelación requiere autorización**
- **Dado** un cajero sin permiso de descuento,
- **Cuando** intenta aplicar un descuento o cancelar un producto,
- **Entonces** el sistema **exige PIN/biometría** de un usuario autorizado y registra en bitácora quién autorizó.

**CA-COBRO-4 — No cerrar cuenta sin pago completo**
- **Dado** una cuenta con saldo pendiente,
- **Cuando** se intenta cerrar,
- **Entonces** el sistema lo **impide** y muestra el saldo faltante.

---

## 2. Corte de caja (X y Z)

**CA-CORTE-1 — Corte Z cuadra por forma de pago**
- **Dado** un turno con ventas en efectivo, tarjeta y transferencia,
- **Cuando** el cajero hace **corte Z**,
- **Entonces** el reporte muestra el total por **cada forma de pago**, el total general, retiros/depósitos, y **cierra el turno** (no permite más ventas en ese turno).

**CA-CORTE-2 — Detección de faltante/sobrante**
- **Dado** un fondo inicial + ventas en efectivo - retiros = efectivo esperado,
- **Cuando** el cajero captura el efectivo contado,
- **Entonces** el sistema muestra **faltante o sobrante** y lo registra.

**CA-CORTE-3 — Corte X no cierra turno**
- **Dado** un turno abierto,
- **Cuando** se hace **corte X**,
- **Entonces** muestra el parcial **sin cerrar** el turno (se puede seguir vendiendo).

**CA-CORTE-4 — Envío del corte**
- **Cuando** se genera el corte Z,
- **Entonces** se puede **enviar PDF por WhatsApp/correo** al dueño.

---

## 3. Modo offline y sincronización (el más delicado)

**CA-OFF-1 — Vender sin internet**
- **Dado** que se cae el internet,
- **Cuando** el cajero abre mesa, captura orden y **cobra**,
- **Entonces** todo funciona localmente y la venta **no se detiene**; se muestra el **indicador de modo offline**.

**CA-OFF-2 — Sincronización sin duplicar ni perder**
- **Dado** ventas hechas offline,
- **Cuando** regresa el internet,
- **Entonces** todas las ventas se **suben en orden**, **sin duplicar folios** ni perder ninguna; el indicador offline desaparece.

**CA-OFF-3 — Folios offline no chocan**
- **Dado** dos cajas vendiendo offline al mismo tiempo,
- **Cuando** sincronizan,
- **Entonces** sus folios **no colisionan** (numeración local segura por estación) y el sistema los reconcilia.

**CA-OFF-4 — Conflicto de misma cuenta**
- **Dado** una cuenta editada en dos dispositivos durante un corte de red,
- **Cuando** sincronizan,
- **Entonces** el sistema aplica la regla de resolución (última válida + aviso) **sin perder productos cobrados**.

---

## 4. Mesas y cuenta

**CA-MESA-1 — Dividir cuenta**
- **Dado** una cuenta con varios productos,
- **Cuando** se divide por partes iguales o arrastrando productos,
- **Entonces** la suma de las sub-cuentas = total original, sin descuadres.

**CA-MESA-2 — Concurrencia (no pisarse)**
- **Dado** dos meseros en la misma mesa,
- **Cuando** ambos agregan productos,
- **Entonces** ambos cambios se conservan (tiempo real) y **no se sobrescriben**.

**CA-MESA-3 — Enviar comanda enruta correcto**
- **Dado** productos de cocina y de barra,
- **Cuando** se envía la comanda,
- **Entonces** cada producto llega a su **área de impresión/KDS** correcta.

---

## 5. Multi-tenant (aislamiento)

**CA-TENANT-1 — Sin fuga entre restaurantes**
- **Dado** dos restaurantes (tenants) en el sistema,
- **Cuando** un usuario del restaurante A consulta cualquier dato,
- **Entonces** **nunca** ve datos del restaurante B (RLS verificado). *(Prueba de seguridad obligatoria.)*

---

## 6. IA de voz (cuando aplique, Fase 2+)

**CA-IA-1 — Crea pedido correcto**
- **Dado** una llamada donde el cliente pide "1.5 kg de birria y consomé",
- **Cuando** la IA toma el pedido,
- **Entonces** crea un pedido en la Central de Pedidos con los productos, cantidades, dirección y total **correctos**, en estado "recibido".

**CA-IA-2 — Nunca capta tarjetas**
- **Dado** cualquier llamada,
- **Entonces** la IA **no** solicita ni registra números de tarjeta (pago contra entrega en v1).

**CA-IA-3 — Escala a humano**
- **Dado** un reclamo o algo fuera de menú,
- **Cuando** la IA lo detecta,
- **Entonces** transfiere a una persona / toma recado y lo marca en el tablero.

---

## Cómo se usan estos criterios
- **Claude Code:** los toma como definición de "terminado" de cada función (parte del DoD en [../06-entrega/Backlog_y_Sprints.md](../06-entrega/Backlog_y_Sprints.md)).
- **QA:** se convierten en pruebas (manuales y automatizadas).
- **Abraham:** los revisa en lo crítico (cobro, corte, offline) antes de producción.

---

## Documentos relacionados
[PRD_ENSOULVE_Brasa.md](PRD_ENSOULVE_Brasa.md) · [Sitemap_y_Roles_Permisos.md](Sitemap_y_Roles_Permisos.md) · [../06-entrega/Backlog_y_Sprints.md](../06-entrega/Backlog_y_Sprints.md) · [../06-entrega/Operacion_GTM_QA_Riesgos.md](../06-entrega/Operacion_GTM_QA_Riesgos.md)
