# Arquitectura offline / local-first — que la tienda opere semanas sin internet

*Documento de arquitectura. Fecha: 27 de julio de 2026 (Cowork + Abraham).*
**Estado:** ✅ **Arquitectura aprobada y decisiones CERRADAS por Abraham (27-jul-2026).** Plan de construcción: [Sprint_20_Offline_Local_First.md](../06-entrega/Sprint_20_Offline_Local_First.md).
**Origen:** Abraham preguntó "¿qué pasa si la tienda se queda sin wifi por días o semanas?" y, con el diagnóstico en mano, decidió el rumbo: **motor de sincronización + base de datos local**.

> ⚠️ **Este documento modifica una regla marcada como no negociable** (el candado del dinero de `AGENTS.md`) — con el matiz importante de §3: el candado **no se retira**, cambia de forma. El servidor sigue recalculando toda escritura por RPC; lo que cambia es que la caja puede seguir operando mientras esa RPC no se puede llamar todavía.

---

## 1. El diagnóstico — qué pasa hoy sin internet

Auditoría del código real (`src/lib/*/actions.ts`, `src/lib/offline/`, `src/app/(app)/`), no estimación.

### 1.1 · Escrituras: 2 de ~25 sobreviven

| Operación | Sin internet |
|---|---|
| **Cobrar una venta** (`crearVenta`) | ✅ **Se encola** en IndexedDB con folio local + clave de idempotencia; sube sola al reconectar |
| **Registrar un abono** (`registrarAbono`) | ✅ **Se encola** igual |
| Abrir turno · **Cerrar turno / corte de caja** | ❌ Truena |
| Entradas/salidas de efectivo (registrar/cancelar) | ❌ Truena |
| Devoluciones · Cancelar venta | ❌ Truena |
| Recibir mercancía · marcar compra pagada/pendiente | ❌ Truena |
| Crear/editar producto · precios en lote · niveles de mayoreo · activar/desactivar | ❌ Truena |
| Crear/editar cliente · revertir abono · liquidar cuenta | ❌ Truena |
| Crear/editar proveedor | ❌ Truena |
| Ajustar inventario | ❌ Truena |

`cola.ts` distingue bien un fallo de red real de un error de negocio (`esErrorDeRed`), pero **solo `crearVenta` y `registrarAbono` tienen camino de cola**. Las otras ~23 escrituras simplemente fallan.

**Lo que más duele en semanas, en orden:**
1. **No se puede cerrar el turno.** El corte de caja no existe hasta que vuelva el internet. Semanas de ventas sin un solo corte.
2. **No se puede abrir turno.** Y `/cobro` exige turno abierto. Si la PC se reinicia (probable en semanas) y no hay turno vivo, **la tienda no puede vender** — el peor caso posible.
3. **La mercancía que llega no sube al inventario.** Las existencias se van a negativo y no hay forma de corregirlas.
4. **No se puede cambiar un precio** ni dar de alta un producto o un cliente nuevo.

### 1.2 · Lecturas: todas dependen del servidor

Las ~16 lecturas (`listarProductos`, `turnoAbierto`, `estadoDeCuenta`, `reportePeriodo`, …) corren dentro de **Server Components** — la pantalla se arma en el servidor. Sin internet, el service worker sirve **una foto congelada del último render exitoso**; no vuelve a calcular nada.

Consecuencias reales:
- Funciona bien **mientras no recargues**: el catálogo y los clientes ya están en memoria del cliente, escanear no toca la red.
- **Tras un reinicio**, lo que veas depende de qué alcanzó a quedar en caché — y eso es justo lo impredecible. Solo `/` y `/cobro` están precargados; el resto queda en caché únicamente si se visitó antes.
- Los datos que ves pueden ser de hace días (saldos de clientes, existencias), sin ninguna señal de qué tan viejos son.

### 1.3 · Dos bordes que no se han medido

- **La cola no pide almacenamiento persistente** (`navigator.storage.persist()` no se usa). Bajo presión de disco, Chrome puede borrar IndexedDB sin avisar. Con cientos de ventas encoladas, deja de ser un riesgo teórico.
- **La sesión.** Si el token de Supabase caduca durante el corte, al volver el internet la cola falla con un error de sesión — y `cola.ts` solo reintenta automáticamente los errores de *red*; cualquier otro se marca `"error"` y se queda ahí. Además el guardia de auth (`middleware.ts`) corre en cada ruta: sin sesión válida, no hay app. **La duración real del token se configura en el panel de Supabase, no en este repo — falta confirmarla.**

---

## 2. El rumbo elegido — motor de sincronización + base local

**Decisión de Abraham (27-jul-2026):** ir por el 100% offline de verdad, con una base de datos local en el dispositivo y un motor que sincroniza en segundo plano.

La herramienta de referencia es **PowerSync** ([integración oficial con Supabase](https://docs.powersync.com/integrations/supabase/guide)), que replica Postgres a un **SQLite embebido en el navegador** (WASM) y mantiene una cola de subida propia. Alternativa evaluada: ElectricSQL — se descarta como primera opción porque su camino de escritura pasa por tu propia API y su soporte offline es menos directo; PowerSync es el que trae offline de primera clase ([comparativa](https://www.buildmvpfast.com/blog/local-first-software-saas-rxdb-pouchdb-sync-2026)).

**Compatibilidad con nuestra PC de mostrador:** el SDK web usa WA-SQLite sobre IndexedDB u OPFS; el VFS más rápido (OPFS write-ahead, lecturas concurrentes) es **solo Chromium** — Chrome/Edge sí, Safari/Firefox no ([JavaScript Web SDK](https://docs.powersync.com/client-sdks/reference/javascript-web)). La PC de la tienda corre Chrome, así que no es limitación aquí, pero **sí acota el producto**: un cliente futuro en Safari/iPad tendría el VFS lento.

---

## 3. El problema de fondo — el candado del dinero

**Esto es lo más importante del documento.**

Hoy **nada escribe a las tablas directamente.** Todo el dinero y el inventario pasan por RPCs `SECURITY DEFINER` que recalculan del lado del servidor (`crear_venta`, `registrar_abono`, `registrar_compra`, `cerrar_turno`, `registrar_devolucion`, `registrar_movimiento_caja`, `ajustar_inventario`), con `REVOKE` sobre las tablas. Ése es el candado, y está escrito como intocable en `AGENTS.md`.

**El camino por defecto de PowerSync escribe a las tablas** vía la Data API de Supabase (PostgREST) — lo que exigiría **otorgar INSERT/UPDATE directo al rol `authenticated`**. Eso es exactamente lo que el candado existe para impedir. **Por ahí no.**

**La salida:** PowerSync permite que la función `uploadData()` haga lo que uno quiera — incluida **llamar una RPC** en vez de escribir tablas ([patrones de escritura](https://queryplane.com/blog/write-patterns-for-powersync/)). Entonces:

| Camino | Cómo queda |
|---|---|
| **Lectura** | PowerSync replica las tablas a SQLite local. Todas las lecturas pasan a ser consultas locales, instantáneas y disponibles sin internet. **El candado no aplica aquí** — nunca protegió lecturas; el aislamiento por tenant lo hacen las Sync Streams + RLS. |
| **Escritura** | Las operaciones se registran localmente como **intenciones** (no mutan directamente las tablas de dinero locales) y `uploadData()` las reproduce llamando **la misma RPC de siempre**. El servidor sigue siendo quien recalcula y valida. |

**Esto es exactamente el patrón que `cola.ts` ya usa para `crearVenta`.** No es un invento: es generalizar de 2 operaciones a 25, con SQLite local en vez de stores ad-hoc de IndexedDB.

### 3.1 · Lo que este patrón NO resuelve — y hay que decidir

Aunque el servidor siga siendo la autoridad final, **durante el corte la caja tiene que dar una respuesta**. Y ahí el cálculo se hace localmente, sin servidor que lo valide:

- **El corte de caja.** Si el cajero cierra turno el martes y el internet vuelve el viernes, el `efectivo_esperado` se calculó local. Al sincronizar, el servidor lo recalcula. **¿Qué pasa si no coinciden?** ¿Gana el local (lo que el cajero contó y firmó) o el servidor?
- **El inventario.** Offline se vende sin poder confirmar existencia real. Las existencias se van a negativo. ¿Se bloquea la venta, se permite con aviso, o se permite en silencio?
- **El límite de crédito.** Un cliente puede pasarse de su límite durante el corte porque nadie puede verificar el saldo real. ¿Se bloquea, se avisa, o se permite y se reconcilia?
- **Los folios.** Hoy las ventas offline llevan `LOCAL-000001`; el folio real lo asigna el servidor al subir. Con semanas offline, el cliente se llevó un ticket con un folio que después cambia. ¿Se vive con eso, o el folio local pasa a ser definitivo?

Ninguna de estas es una pregunta técnica. Son decisiones de negocio, y las cuatro son de Abraham.

---

## 4. El trabajo real — y por qué no es un sprint

Honestamente: **esto no cabe en un sprint.** Son cuatro piezas grandes, y la primera es la más subestimada.

> 📋 **Cómo se reparte:** estas 4 piezas son las Partes A–D del [Sprint 20](../06-entrega/Sprint_20_Offline_Local_First.md), y **no en este orden** — la Parte A es el login offline (pieza 4), porque es la única que sola ya evita el peor caso y no depende de PowerSync.

### Pieza 1 — Las pantallas dejan de armarse en el servidor *(la más grande)*

Hoy cada pantalla es un Server Component que consulta Supabase al renderizar. Local-first significa que **las lecturas salen de SQLite local en el cliente** — o sea, reescribir la capa de datos de las ~10 pantallas. Esto es independiente de PowerSync: es la consecuencia inevitable de que un render de servidor necesita servidor ([discusión oficial de Next.js sobre offline con App Router](https://github.com/vercel/next.js/discussions/82498)).

No es un detalle de integración. Es, probablemente, más trabajo que meter PowerSync.

### Pieza 2 — El motor de sincronización

Instancia de PowerSync, `powersync_role` con replicación, publicación de Postgres, Sync Streams que espejeen las políticas RLS por tenant, y el esquema local. **Riesgo operativo detectado en la propia documentación de PowerSync:** en instancias de Supabase ociosas la replicación lógica puede inflar el WAL hasta llenar el disco; hay que ajustar `max_wal_size` y `max_slot_wal_keep_size`. Relevante aquí porque el piloto es una instancia chica que ya se cuida con un ping horario para que no se pause.

### Pieza 3 — Las 23 escrituras que faltan

Generalizar el patrón de cola a todas: turno/corte, movimientos de caja, devoluciones, compras, catálogo, clientes, proveedores, inventario. Cada una con su clave de idempotencia y su reintento — que es lo que ya hace bien `crearVenta`.

### Pieza 4 — Login sin internet *(bloqueante, y nadie lo ha resuelto)*

**Si la PC se reinicia a los 3 días de corte y la sesión ya no sirve, nadie puede entrar y la tienda no vende.** PowerSync no resuelve esto: el guardia de auth vive en nuestro `middleware.ts` y Supabase Auth necesita red. Hace falta un camino de autenticación local — y eso es una decisión de seguridad, no solo de código.

---

## 5. Decisiones — CERRADAS por Abraham (27-jul-2026)

Las cuatro se cerraron con la recomendación de Cowork. **No volver a discutirlas** sin una razón nueva.

| # | Decisión | Cerrada así | Por qué |
|---|---|---|---|
| **1** | Corte local vs. recálculo del servidor | **Gana el corte local** | Es lo que el cajero contó y firmó en su momento. El servidor registra la diferencia como **discrepancia visible**, nunca la corrige en silencio — nadie descubre semanas después que su corte cambió solo. |
| **2** | Vender con existencia en cero/negativa offline | **Se vende, con aviso visible** | Negarse a vender mercancía que el cliente ya tiene en la mano es peor que un número temporalmente mal. El inventario se reconcilia al sincronizar. |
| **3** | Límite de crédito offline | **Avisar y permitir, con confirmación explícita del cajero** | Mismo criterio que el sobregiro que ya existe (`permitirSobregiro`) — consistencia con lo ya construido, no una regla nueva. |
| **4** | Cómo se entra sin internet | **PIN local por cajero** | Es lo que hacen los POS de mostrador, y limita el daño a esa caja en concreto (a diferencia de un dispositivo de confianza sin PIN, o de una sesión eterna que se pierde al limpiar datos del navegador). Detalle y límites honestos de seguridad en §5.1. |

### 5.1 · Qué protege y qué NO protege el PIN local

Sinceridad necesaria antes de construirlo:

- **El PIN NO produce una sesión válida de Supabase.** Ese token lo firma el servidor y no se puede falsificar localmente — ni se debe intentar. Lo que el PIN desbloquea es **operar la caja offline**: la interfaz se abre, se lee de la base local y las escrituras se encolan. **Para sincronizar sí hace falta una sesión real**, y en ese momento ya hay internet para obtenerla (con contraseña normal, si el token venció).
- **El PIN protege contra "alguien agarra la caja y se pone a vender", no contra un atacante con el disco en la mano.** Un PIN de 4–6 dígitos tiene pocas combinaciones; el hash guardado en el dispositivo no lo vuelve secreto frente a quien tenga acceso físico y tiempo. Por eso: intentos limitados con bloqueo creciente, y el PIN **solo habilita operaciones de cajero** — nada de administración (precios, catálogo, reportes, configuración) sin sesión real.
- **El PIN se establece con internet**, nunca offline, y se puede revocar desde el servidor (surte efecto en la siguiente sincronización).

---

## 5.2 · Decisión de alcance — CERRADA

> **Tomada por Cowork el 27-jul-2026, por delegación explícita de Abraham ("tú decides todo").** Se registra así, y no como decisión de Abraham, para que la procedencia quede clara. **Reversible** — si Abraham no está de acuerdo, se cambia sin discusión.

**Secuencia: Parte A ahora → arranque en la tienda → Partes B/C/D después.**

Razones:

1. **La Parte A sola ya quita el desastre.** El peor caso —reinicio durante un corte largo, nadie puede entrar, la tienda no vende— se resuelve completo con A, que además no depende de PowerSync ni de reescribir pantallas. Es la mejor relación riesgo/esfuerzo de todo el sprint.
2. **El arranque es lo que da credibilidad para vender.** Está a la espera del export del catálogo que debe sacar Abraham en la tienda; en cuanto llegue, ése es el camino crítico. Meter antes B/C/D (semanas de trabajo, con reescritura de la capa de lectura) atrasaría el arranque sin que el piloto lo necesite: **el piloto tiene internet estable**, confirmado en el levantamiento.
3. **Después del arranque se decide con datos, no con suposiciones.** Unas semanas operando de verdad dicen qué huecos offline muerden en la práctica y cuáles eran teóricos. Hoy estaríamos priorizando a ciegas.
4. **El riesgo de esperar está acotado y es conocido:** mientras B/C/D no existan, un corte largo deja la tienda vendiendo pero sin poder cerrar turno ni recibir mercancía. Con internet estable eso es improbable, y con la Parte A construida nunca escala a "no se puede vender".

**Lo que esto NO significa:** que B/C/D sean opcionales. Siguen siendo requisito para **vender el producto** a un cliente sin internet confiable — que es la mitad del mercado real de un POS de mostrador en México, y donde Eleventa gana por default.

---

## 6. Lo que esto no toca

El vertical Restaurante, la impresión (el agente Go ya es local y funciona sin internet), y el modelo multi-tenant en la nube. Tampoco cambia lo que ya funciona bien offline: cobrar y abonar siguen igual, solo que con mejor respaldo debajo.

---

## Documentos relacionados

[Arquitectura_Tecnica.md §6](Arquitectura_Tecnica.md) (el offline como se planeó originalmente) · [Confiabilidad_y_Soporte.md](Confiabilidad_y_Soporte.md) (el offline como red de seguridad del SLA) · [Investigacion_Eleventa.md](../04-investigacion/Investigacion_Eleventa.md) (el incumbente es 100% local — paridad no reconocida hasta ahora) · [Backlog_Piloto_Comercio.md](../06-entrega/Backlog_Piloto_Comercio.md) · [../_meta/ESTADO_DEL_PROYECTO.md](../_meta/ESTADO_DEL_PROYECTO.md) · `AGENTS.md` (el candado del dinero que este documento propone modificar)
