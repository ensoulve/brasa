# ENSOULVE Brasa — Economía Unitaria por Cliente

*Documento de planeación financiera. Fecha: 25 de junio de 2026 · Cifras en MXN.*
**Importante:** son **estimaciones de planeación** con rangos y supuestos explícitos, no cifras cerradas. Afinar con cotizaciones reales de hosting, telefonía y pasarela.

---

## 1. Ingreso por cliente (modelo ya cerrado)

| Concepto | Monto |
|---|---|
| Instalación (única) | **$2,500** (anticipo 50%) |
| Suscripción mensual (desde mes 2) | **$1,090 / mes** |
| Primer mes | **gratis** (prueba) |
| Permanencia mínima | 6 meses |

**Ingreso año 1 por cliente** (si continúan): $2,500 + 11 × $1,090 = **$14,490**.
**Ingreso recurrente anual** (años siguientes): 12 × $1,090 = **$13,080**.

---

## 2. Costo de ENSOULVE por cliente (COGS recurrente)

Lo que a ENSOULVE le cuesta **mantener** a un cliente al mes (la infraestructura es **multi-tenant**, así que el costo marginal por cliente es bajo):

| Concepto | Estimado mensual | Nota |
|---|---|---|
| Hosting/infra (parte proporcional) | $150 – $450 | Supabase (datos) + Cloudflare (app, gratis en uso comercial); multi-tenant compartido, baja por economía de escala |
| Respaldos / almacenamiento (fotos, PDFs) | $30 – $80 | |
| Monitoreo / observabilidad | $20 – $60 | Sentry/logs prorrateados |
| **Soporte local** (tiempo amortizado) | $150 – $400 | Depende de cuántos clientes por persona de soporte |
| **COGS recurrente estimado** | **≈ $350 – $990 / mes** | |

> **Nota de consistencia:** esta sección analiza el caso del **plan Completo** (restaurante full) usando **$1,090** = el **precio fundador de Lalo's**. El desglose por los 3 planes (Básico/Negocio/Completo) está en **§8**; precios y matriz en [Lista_de_Precios.md](Lista_de_Precios.md). Lalo's es el caso de margen más ajustado **a propósito** (su valor son los referidos).

**Margen bruto recurrente estimado (Lalo's, $1,090):** $1,090 − ($350–$990) = **≈ $100 – $740 / mes** (≈ **10%–68%**).
- Con **pocos clientes** y mucho soporte por cliente, el margen es ajustado.
- Con **más clientes** (mismo infra y soporte repartido), el margen sube fuerte → **el modelo escala**.

> **Palanca clave:** entre más restaurantes en el mismo sistema multi-tenant, **menor costo por cliente** y mayor margen. Por eso el producto se diseñó reutilizable.

---

## 3. Costo de la instalación (one-time)

Los **$2,500** cubren trabajo único: carga de menú, configuración, conexión de impresoras/puente y **capacitación** (~Fase 0). Es principalmente **mano de obra** (1–2 semanas parciales). Conviene que el anticipo (50%) cubra al menos los materiales/tiempo de arranque.

---

## 4. Consumo que paga el CLIENTE (pass-through, no es costo de ENSOULVE)

Igual que Soft Restaurant traslada los timbres, ENSOULVE traslada el consumo de terceros. **No** entra en el COGS de ENSOULVE:

| Consumo | Costo aprox. | Quién paga |
|---|---|---|
| **Timbres CFDI** | $0.30–$0.60 por factura | Cliente (Facturapi) |
| **Minutos de IA de voz** (telefonía + STT/TTS + LLM) | ~$2–$6 MXN por llamada de ~3 min | Cliente |
| **WhatsApp** (conversaciones) | costo por conversación según Meta | Cliente |
| **Comisión de pasarela** (pagos en línea) | ~2.5%–3.9% por transacción | Cliente / se descuenta del cobro |

*(Opción comercial: ENSOULVE puede **incluir un tope** de consumo en la mensualidad y cobrar el excedente, o dejarlo 100% por cuenta del cliente. Decisión pendiente — ver PRD §10.)*

---

## 5. Inversión de desarrollo y punto de equilibrio

- **Inversión inicial** = tiempo de construcción de Fases 1–3 (~6–7 meses de desarrollo). Es un **costo hundido de producto** que se amortiza entre **todos** los clientes futuros, no solo Lalo's.
- **Lalo's (cliente fundador):** probablemente **no recupera** la inversión de desarrollo por sí solo — su valor real es **validar el producto + generar referidos**.
- **Punto de equilibrio del producto:** depende de cuántos clientes paguen $1,090/mes. Ejemplo ilustrativo: si el margen bruto promedio se estabiliza en ~$600/cliente/mes, hacen falta **N clientes** para cubrir el costo fijo de operación/soporte de ENSOULVE (definir el costo fijo mensual real para calcular N).

---

## 6. Escenarios (ilustrativos, a 12 meses)

| Escenario | Clientes | Ingreso recurrente/mes | Margen bruto/mes (aprox.) |
|---|---|---|---|
| Solo Lalo's | 1 | $1,090 | $100 – $740 |
| Lalo's + 3 referidos | 4 | $4,360 | margen por cliente **sube** (infra/soporte repartido) |
| 10 restaurantes | 10 | $10,900 | margen saludable; el modelo "respira" |

---

## 7. Recomendaciones
1. **Cerrar el costo fijo mensual real** de ENSOULVE (infra base + soporte) para calcular el **punto de equilibrio (N clientes)**.
2. **Decidir el manejo del consumo** (pass-through puro vs. tope incluido) — afecta margen y simplicidad de venta.
3. **Vigilar el costo de soporte por cliente**: es la variable que más mueve el margen; documentar y automatizar onboarding reduce este costo.
4. Tratar a **Lalo's como inversión de validación/referidos**, no como el cliente que paga el desarrollo.

---

## 8. Economía por plan (modelo de escalera, 26-jun-2026)

Pasamos a **3 planes por funciones** ([Lista_de_Precios.md](Lista_de_Precios.md)). El COGS de §2 (≈$350–990/mes) está calculado para un **restaurante full con soporte en sitio** = es el caso del plan **Completo**. Los planes baratos **cuestan menos de servir** porque llevan **menos soporte y menos consumo de infra**.

| Plan | Precio/mes | COGS estimado/mes | Margen bruto/mes | Modelo | Condición para que cierre |
|---|---|---|---|---|---|
| **Básico** | $89 | **$40 – $70** | **≈ $20 – $50** | Volumen, **bajo toque** | Auto-alta + soporte por WhatsApp. **Sin visita a sitio.** |
| **Negocio** | ~$349 | $120 – $300 | ≈ $50 – $230 | Mixto | Soporte remoto acotado; algo de onboarding asistido. |
| **Completo** | ~$890–1,090 | $350 – $990 | ≈ $100 – $740 | **Alto toque** | Soporte local/en sitio justificado por el precio. |

### El plan de $89 — análisis honesto
- **Riesgo:** si a un Básico le damos el trato de un restaurante (visita, capacitación en sitio, soporte telefónico largo), su costo se va a **$150–400 solo de soporte** y **pierde dinero**.
- **Por qué sí cierra (bien hecho):** en multi-tenant, la **infra marginal** de una tienda chica es baja (~$20–60/mes: pocas transacciones, sin IA de voz, poco almacenamiento). Si el **soporte es de bajo toque** (auto-alta con catálogo precargado, ayuda por WhatsApp/chat, sin sitio), el costo total ronda **$40–70/mes** → **margen delgado pero positivo**.
- **La palanca real es el volumen:** $89 no se gana por cliente, se gana por **cantidad** de tiendas con costo casi fijo. Es el clásico modelo **self-service** (entrada barata) que convive con el de **alto toque** (restaurantes) arriba.
- **Caja:** el **plan anual** (~$890) mejora flujo y baja la rotación (churn), clave para que el Básico valga la pena.

> **Requisitos para sostener el Básico a $89 (acciones, no supuestos):** (1) **onboarding self-service** real con catálogo precargado; (2) **base de conocimiento + soporte por WhatsApp** en vez de visitas; (3) **automatizar** alta, respaldo y facturación; (4) medir el **costo de soporte por cliente** y no dejar que el Básico consuma soporte de restaurante.

---

## Documentos relacionados
`Lista_de_Precios.md` (los 3 planes y la matriz), `ENSOULVE_Plan_Todo_Incluido.md` (= plan Completo), `../04-investigacion/Investigacion_Eleventa.md` (competidor del plan Básico), `Comparativa_PACs_Facturacion.md` (timbres), `IA_de_Voz_Arquitectura.md` (minutos de voz), `Plan_de_Integraciones.md`.
