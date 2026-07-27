# Decisión técnica — Base de datos y plataforma (Supabase vs. Postgres propio)

*Cierra la decisión abierta de [Arquitectura_Tecnica.md](Arquitectura_Tecnica.md) §11. Fecha: 28 de junio de 2026.*
**Para qué:** elegir sobre qué base construir el **piloto de Comercio** (tienda del papá) sin rehacer después.

> ✅ **DECIDIDO (28-jun-2026): Supabase (plan Pro + add-on PITR).** Abraham delegó la decisión técnica al equipo (Cowork/Code); queda cerrada. El único compromiso de Abraham es el **gasto base** (~$25 USD/mes/proyecto + PITR).

> **Por qué: Supabase (plan Pro + add-on PITR) para el piloto y el MVP comercial.** Es PostgreSQL administrado con **RLS, Realtime, Auth y Storage** de fábrica, y su **PITR (respaldo del WAL cada ~2 min)** cumple nuestra promesa de **RPO ≤ 5 min** sin construir infraestructura de respaldo. Como es Postgres estándar, **no nos amarra**: si algún día conviene, se migra a Postgres propio.

---

## 1. Qué estamos decidiendo

El núcleo necesita: **Postgres** (transaccional, para dinero), **multi-tenant con Row-Level Security**, **tiempo real** (panel del dueño, futuras pantallas), **autenticación**, **storage** (fotos/PDF) y **respaldo continuo** (RPO ≤ 5 min, RTO ≤ 1 h) — ver [Confiabilidad_y_Soporte.md](Confiabilidad_y_Soporte.md). La pregunta: **¿Supabase (todo integrado) o Postgres propio + piezas sueltas (Ably/Pusher para realtime, auth propia, respaldo armado a mano)?**

**Criterios de decisión (en orden, para nuestro contexto):**
1. **Velocidad al MVP** — equipo chico a velocidad IA; cada semana cuenta.
2. **Cumplir la promesa de confiabilidad** (RPO ≤ 5 min) sin reinventarla.
3. **Costo bajo y predecible** en etapa de piloto.
4. **No amarrarnos** (poder salir si crece o cambia el caso).
5. **Menos piezas que operar** (un equipo de 3 no quiere mantener 5 servicios).

---

## 2. Comparativa

| Criterio | **Supabase (Pro + PITR)** | **Postgres propio + Ably + auth propia** |
|---|---|---|
| **Tiempo al MVP** | Rápido: RLS, Realtime, Auth, Storage listos | Lento: hay que integrar y operar cada pieza |
| **Multi-tenant (RLS)** | Nativo en Postgres, de fábrica | Igual de capaz (es el mismo Postgres), pero todo manual |
| **Tiempo real** | Incluido (Realtime sobre Postgres) | Servicio aparte (Ably/Pusher), costo y wiring extra |
| **Auth** | Incluida (incl. WebAuthn/PIN para autorizaciones) | Construir/integrar (más superficie de bugs en algo sensible) |
| **Respaldo / RPO ≤ 5 min** | **PITR: WAL cada ~2 min → RPO ≈ 2 min**, restauración a segundos | Armar PITR uno mismo (WAL archiving + base backups + pruebas) |
| **Storage (fotos/PDF)** | Incluido | S3/equivalente aparte |
| **Costo en piloto** | **~$25/mes/proyecto** + PITR (add-on) | VPS/managed Postgres + Ably + storage + tiempo de operación |
| **Piezas que operar** | Una plataforma | Varias (DB, realtime, auth, storage, backups) |
| **Control / personalización** | Alto (es Postgres real) pero dentro de su plataforma | Total |
| **Lock-in** | **Bajo:** es Postgres estándar; los datos salen con `pg_dump` | Ninguno |

---

## 3. Por qué Supabase para el piloto

- **Acelera lo que más cuesta:** RLS multi-tenant, realtime, auth y storage salen de fábrica — semanas menos de plomería antes de tener algo que la tienda use.
- **Cumple la confiabilidad por diseño:** con el **add-on PITR**, Supabase respalda el WAL cada ~2 minutos (RPO ≈ 2 min en el peor caso) y restaura a cualquier punto con granularidad de segundos. Eso **satisface RPO ≤ 5 min** sin que construyamos un sistema de respaldo — justo el sello "seguro por dentro" de ENSOULVE.
- **Encaja con el stack ya elegido:** Next.js en **Cloudflare** (vía adaptador OpenNext) + Supabase. Se eligió Cloudflare sobre Vercel porque su **plan gratis permite uso comercial** y es más generoso (el Hobby de Vercel es no-comercial → forzaría pagar al cobrar). El host de la app y la base (Supabase) son **independientes**.
- **No nos amarra:** por debajo es **PostgreSQL estándar**. Si en el futuro conviene control total o bajar costos a escala, se migra a Postgres propio reusando el mismo esquema y RLS. La inversión no se tira.

---

## 4. Costos (verificado jun-2026 · 1 USD ≈ $17.5 MXN)

> **OJO con la moneda:** Supabase cobra en **USD**; los precios de nuestros planes son en **MXN**. **$25 USD ≈ $440 MXN** — más que el plan Básico ($89 MXN). No confundir.

- **App (Cloudflare):** **$0** en el plan gratis, que **sí permite uso comercial**. Solo si superamos el límite de CPU por request, Workers de paga ~**$5 USD/mes** (~$90 MXN).
- **Supabase Free:** **$0** — para **desarrollo/staging**, no para producción (se pausa por inactividad). 
- **Supabase Pro:** **$25 USD/mes (~$440 MXN) por proyecto**; incluye 8 GB base, 100 GB storage, 100K usuarios, realtime y **respaldo diario (7 días)**. Es **por plataforma, no por tienda** (multi-tenant).
- **Add-on PITR:** **adicional y no barato** (~$100 USD/mes según retención; se cobra por hora, **fuera del spend cap**). Lleva el respaldo de "diario" a "cada ~2 min".

**Plan de costo escalonado (para no gastar de gratis):**
1. **Desarrollo (ahora):** todo en planes gratis → **$0**.
2. **Piloto en vivo:** **Supabase Free + respaldo propio offsite** (ver §4.1) + Cloudflare gratis → **~$0**. Suficiente para una sola tienda (500 MB de base sobran). Lo administramos nosotros.
3. **Comercial (2º cliente de paga o promesa formal de RPO ≤ 5 min):** subir a **Supabase Pro + PITR** (respaldo administrado cada ~2 min), ya con ingresos que lo cubren y repartido entre todos los tenants.

*(Confirmar números el día de activar, porque cambian — ver Fuentes.)*

### 4.1 Respaldo del piloto ($0) — local vs. offsite

La promesa de marca ("seguro por dentro, no se pierde la info") **exige una copia fuera de la tienda**. Por eso distinguimos:

- **Copia local (en la PC de la tienda):** sirve para **seguir vendiendo sin internet** (modo offline, continuidad). **NO es respaldo** — lo que daña la PC (robo, fuego, ransomware) se la lleva. Es exactamente la debilidad de Eleventa; nunca puede ser la única red.
- **Respaldo offsite (lo que sí prometemos):** **`pg_dump` programado (p. ej. cada hora) a Cloudflare R2** (10 GB gratis), independiente de la PC **y** de Supabase. Esta es la copia que garantiza que el negocio no pierde datos. Costo: **$0** en el piloto.
- **Caveat del Free:** el proyecto Supabase **se pausa tras 7 días sin actividad** → mitigado con un **ping diario** (cron) y, de todos modos, una tienda que vende a diario no lo dispara.
- **RPO del piloto:** ~**1 hora** (la frecuencia del `pg_dump`). La promesa formal de **RPO ≤ 5 min** se cumple en la **etapa comercial** con PITR. *(Honestidad: durante el piloto no ofrecemos ≤ 5 min; ofrecemos respaldo offsite horario, que para una tienda de confianza es razonable.)* Ver [Confiabilidad_y_Soporte.md](Confiabilidad_y_Soporte.md).

---

## 5. Riesgos y mitigaciones

| Riesgo | Mitigación |
|---|---|
| **Lock-in de plataforma** | Es Postgres estándar; mantener migraciones versionadas y `pg_dump` periódico fuera de Supabase. Salida ordenada si hace falta. |
| **PITR fuera del spend cap** (gasto sorpresa) | Presupuestarlo explícitamente; monitorear el costo mensual. |
| **Free se pausa** | Producción **siempre en Pro**; Free solo para dev/staging. |
| **Dependencia de un proveedor para la promesa de confiabilidad** | PITR cubre RPO; además respaldo propio `pg_dump` semanal como cinturón y tirantes. |
| **Límites de plan al crecer** | Revisar al pasar de piloto a varios clientes; el cambio a Postgres propio queda como plan B documentado. |

---

## 6. Cuándo reconsiderar (revisar, no ahora)

- Cuando haya **muchos tenants** y el costo de Supabase a escala supere operar Postgres propio.
- Si aparece una **necesidad de control** que Supabase no permita (extensiones, tuning fino, residencia de datos específica).
- Si el **costo de PITR/realtime** se vuelve significativo frente a alternativas.

Mientras tanto, **Supabase es la vía correcta** para llegar rápido a un piloto confiable.

---

## 7. Decisión

- **Decidido:** Supabase **Pro + PITR** para piloto y MVP comercial; producción en Pro, dev/staging en Free. Abraham delegó la decisión técnica; su único compromiso es el gasto base (~$25/mes + PITR).
- **Otras decisiones técnicas que siguen abiertas** (no las cierra este doc): forma del **puente de impresión** (Raspberry Pi vs. app de escritorio) y **pasarela de pago** MX (Fase 2). Ver [Arquitectura_Tecnica.md](Arquitectura_Tecnica.md) §11.
- **Acción al arrancar (piloto, $0):** crear el proyecto en Supabase (**Free**), montar el **`pg_dump` horario a Cloudflare R2** (respaldo offsite) + ping diario anti-pausa. **Subir a Pro + PITR** al llegar el 2º cliente de paga o al hacer la promesa formal de RPO ≤ 5 min.

---

## Documentos relacionados
[Arquitectura_Tecnica.md](Arquitectura_Tecnica.md) · [Confiabilidad_y_Soporte.md](Confiabilidad_y_Soporte.md) · [Seguridad_y_Cumplimiento.md](Seguridad_y_Cumplimiento.md) · [../02-producto/PRD_Vertical_Comercio.md](../02-producto/PRD_Vertical_Comercio.md) · [../00-equipo/Hoja_de_Ruta.md](../00-equipo/Hoja_de_Ruta.md)

## Fuentes
- [Supabase — Pricing & Fees](https://supabase.com/pricing)
- [Supabase Docs — Manage Point-in-Time Recovery usage](https://supabase.com/docs/guides/platform/manage-your-usage/point-in-time-recovery)
- [Supabase Docs — Database Backups](https://supabase.com/docs/guides/platform/backups)
- [Supabase Blog — Point in Time Recovery for Pro projects (RPO ~2 min)](https://supabase.com/blog/postgres-point-in-time-recovery)
