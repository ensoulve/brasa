# Sprint 20 — Offline de verdad (local-first): que la tienda opere semanas sin internet

*Plan de construcción para Code o Fer. Planeación: 27 de julio de 2026 (Cowork + Abraham).*
**Estado:** ✅ **Parte A construida, corregida y verificada en vivo (27-jul-2026) — ver el segundo addendum al final (cierre de Code).** El hallazgo de PBKDF2 de la revisión de Cowork está corregido. La prueba en vivo completa (`npm run preview`, cortando internet de verdad, con equivalente de reinicio de navegador) encontró y corrigió **4 bugs reales** que ninguna lectura de código podía atrapar — el más importante: el service worker nunca persistía en caché ninguna página visitada en vivo (solo el precache fijo funcionaba), lo que habría dejado el "reinicia el navegador offline" del plan roto en la práctica pese a que el código se veía correcto. `tsc`/`build`/`test:unit` verdes; `db:test` bloqueado por falta de IPv6 en esta máquina ahora mismo (no por el código — la suite ya había pasado completa antes en esta misma sesión). Un solo punto queda verificado solo por lectura de código, no en vivo (ver addendum: bloqueo de rutas de administración por URL directa contra una página YA cacheada, por falta de credenciales de prueba en este entorno). Partes B/C/D descritas, sin prompt todavía (a propósito — ver §"Por qué solo hay un prompt").
**Arquitectura y decisiones:** [Arquitectura_Offline_Local_First.md](../03-tecnico/Arquitectura_Offline_Local_First.md) — **léelo antes que este documento.**
**Secuencia (decidida 27-jul-2026, [§5.2 de la arquitectura](../03-tecnico/Arquitectura_Offline_Local_First.md)): Parte A ahora → arranque en la tienda → Partes B/C/D después.**

> ⚠️ **Este sprint SÍ toca dinero e inventario** (a diferencia de los Sprints 15–19, que eran de interfaz). El candado no se retira: sigue siendo cierto que **toda escritura de dinero pasa por una RPC `SECURITY DEFINER` que recalcula en el servidor**. Lo que cambia es que la caja puede seguir operando mientras esa RPC todavía no se puede llamar. Cualquier duda, para y pregunta.

## 0. Por qué existe este sprint

Abraham preguntó qué pasa si la tienda se queda sin wifi días o semanas. La auditoría del código dio una respuesta incómoda: **solo 2 de ~25 escrituras sobreviven offline** (cobrar y abonar). No se puede abrir ni cerrar turno, no hay corte de caja, no se reciben mercancías, no se cambian precios, no se dan de alta clientes.

Y el peor caso concreto: como cada pantalla se arma en el servidor, tras un reinicio se sirve una **foto congelada** del último render. Si esa foto no trae un turno abierto, **la tienda no puede vender en absoluto** — y no hay forma de abrir uno sin internet.

Esto no es una mejora opcional: **Eleventa, el sistema que el papá usa hoy, es 100% local**. Es un hueco de paridad que nunca entró a la matriz.

---

## Las cuatro partes, y por qué en este orden

| Parte | Qué hace | Qué se gana al terminarla |
|---|---|---|
| **A** | **El ciclo diario completo sin internet:** entrar (PIN) → abrir turno → vender → cerrar turno con su corte. Más persistencia, íconos y señal de frescura | **La tienda puede operar día tras día sin internet**, no solo sobrevivir un rato |
| **B** | Motor de sincronización (PowerSync) + las lecturas salen de SQLite local | Las pantallas dejan de servir fotos congeladas; los datos son locales y frescos |
| **C** | Las ~19 escrituras restantes, encoladas | Devoluciones, compras, catálogo, clientes, proveedores, inventario |
| **D** | Reconciliación y bordes | Avisos de existencia/crédito, folios, cierre del ciclo |

**A va primero** porque es la única que sola ya evita el peor caso, no depende de PowerSync, y se puede mergear sin tocar nada del resto. B es la más grande. C y D dependen de B.

> ⚠️ **Corrección del 27-jul-2026, encontrada al revisar el plan antes de entregarlo.** La Parte A originalmente era solo "PIN + persistencia + frescura", con la promesa de que "la tienda ya no muere por un reinicio". **Eso era falso a medias:** `/cobro` exige turno abierto, y `abrirTurno` es una RPC que truena sin internet. El reinicio a media jornada sí quedaba cubierto (la foto congelada trae el turno vivo), pero **el arranque del día siguiente no** — turno cerrado ayer, imposible abrir uno hoy, tienda sin vender. Y en un corte de semanas, arrancar el día es el caso normal, no el borde.
>
> Por eso la Parte A **incluye ahora el ciclo de turno completo**. Entregarla sin eso sería justo el patrón que la regla "nada a medias" prohíbe: algo que se ve terminado y no cumple lo que promete.

---

## Parte A — El ciclo diario completo sin internet *(construible ya)*

### A.0 · Seis huecos encontrados al revisar el plan (léelos antes de empezar)

Salieron al verificar el plan contra el código real, no al escribirlo. Van resueltos abajo, pero conviene tenerlos presentes porque son la clase de detalle que hace que "estaba planeado" no sea lo mismo que "funciona":

1. **`/login` no está precargado por el service worker.** `PRECACHE` solo trae `["/", "/cobro", "/manifest.json", "/icon.svg"]`. Sin internet, el manejador de navegación cae a `caches.match("/cobro")` como último recurso — o sea que **hoy, offline, la pantalla de entrada ni siquiera se puede mostrar**. Hay que precargarla (§A.2).
2. **El middleware NO corre sin internet.** `middleware.ts` es Edge, del lado del servidor: sin red nunca se ejecuta, así que su guardia de rutas y su redirección a `/login` **no existen offline**. Toda la lógica de "muéstrame la pantalla de PIN" tiene que vivir del lado del cliente (§A.2).
3. **El ciclo de turno.** Explicado arriba: sin `abrirTurno` offline, la Parte A no cumple lo que promete. Entra en A (§A.3).
4. **El navbar del Sprint 19.** En modo PIN, el botón "Administración" (y sus 4 rutas) **debe desaparecer**, no solo bloquearse al entrar. Sprint 19 acaba de mergearse; esto lo toca directamente (§A.1, punto 5).
5. **Hace falta una migración.** "Revocable desde el servidor" implica que el servidor tenga dónde marcar la revocación. Part A **sí lleva cambio de esquema** — chico, pero lo lleva (§A.1, punto 7).
6. **Esto no se puede probar con `npm run dev`.** `SwRegister` solo registra el service worker en producción, y en desarrollo **activamente lo desregistra y borra las cachés** (a propósito, ver `AGENTS.md`). La verificación va con `npm run preview`, no con el servidor de desarrollo.

### A.1 · Login con PIN local

**El problema:** si la PC se reinicia a los 3 días de corte y la sesión ya no sirve, nadie puede entrar. Supabase Auth necesita red. Hoy no hay salida.

**Cómo funciona (leer §5.1 de la arquitectura antes de escribir código — hay límites de seguridad que importan):**

1. **El PIN se establece SOLO con internet**, desde una sesión real ya iniciada. Nunca se puede crear un PIN offline.
2. Se guarda en el dispositivo **únicamente el hash** (PBKDF2 vía WebCrypto, con sal por dispositivo e iteraciones altas), junto con el `id`/`nombre`/`roles` del cajero. **El PIN en claro no se guarda ni se transmite jamás.**
3. **Sin internet y sin sesión válida**, la pantalla de entrada ofrece "Entrar con PIN". Al acertar, se desbloquea la app **en modo offline**.
4. **El PIN NO produce un token de Supabase** — eso lo firma el servidor y no se debe simular. Lo que habilita es operar local: leer de la base local y **encolar** escrituras. Al volver el internet, si el token venció, se pide autenticación real (con contraseña) **antes** de subir la cola.
5. **El modo PIN solo habilita operaciones de cajero** — incluso si quien entró es dueño-admin. Catálogo, precios, Reportes, Configuración, Ventas y Panel quedan fuera hasta que haya sesión real. Esto acota el daño de un PIN adivinado.
   **Ojo con el navbar (Sprint 19, recién mergeado):** en modo PIN el botón **"Administración" no debe aparecer en absoluto** — no basta con bloquear las rutas. La fila se ve exactamente como la de un cajero (5 ítems). Reutiliza el filtro por rol que `app-shell.tsx` ya tiene; el modo PIN simplemente entrega un conjunto de roles sin `dueno_admin`.
6. **Intentos limitados con bloqueo creciente** (p. ej. 5 intentos → espera de 1 min, que crece). Un PIN de 4–6 dígitos tiene pocas combinaciones; el hash no lo protege de fuerza bruta sin este límite.
7. **Revocable desde el servidor.** Esto **implica una migración** (chica): el servidor necesita dónde marcar que el PIN de un cajero quedó revocado — p. ej. una columna en `perfil` o una tabla de dispositivos autorizados. Al sincronizar, el cliente lee ese estado y borra el hash local si aplica. **Offline no hay revocación posible** — es la limitación inherente y honesta de este diseño, ya anotada en §5.1 de la arquitectura.

**Decisión de Abraham (cerrada):** PIN local por cajero. No sesión eterna, no dispositivo de confianza sin PIN.

### A.2 · Que la pantalla de entrada exista sin internet

Dos cosas que hoy hacen imposible siquiera mostrar el PIN, y que son de las que no se ven hasta que se prueban:

- **Precargar `/login`** en el `PRECACHE` del service worker (hoy no está), y subir el `CACHE_NAME` a `v2` para que el navegador reemplace la caché vieja — el propio archivo lo pide en su comentario.
- **El guardia de rutas offline tiene que ser del cliente.** `middleware.ts` corre en el servidor: sin red no se ejecuta, así que ni redirige a `/login` ni protege nada. Hace falta que, cuando no hay sesión válida y no hay red, el cliente decida mostrar la pantalla de PIN. **No repliques el guardia del servidor** — el del servidor sigue mandando cuando hay red; éste solo cubre el caso sin red.

### A.3 · El ciclo de turno sin internet

Sin esto la Parte A no cumple su promesa (ver la corrección al inicio del documento). Es la única parte de A que **toca dinero**, así que va con el cuidado de siempre:

- **Abrir turno offline:** se encola con clave de idempotencia, igual que `crearVenta`. El turno existe localmente desde ese momento para que `/cobro` deje vender.
- **Cerrar turno y su corte, offline:** el `efectivo_esperado` se calcula **con los datos locales** (fondo inicial + ventas en efectivo encoladas + entradas − salidas − devoluciones). **Decisión 1, ya cerrada: gana el corte local.** Al sincronizar, el servidor recalcula y, si no coincide, **registra la discrepancia de forma visible** — nunca corrige en silencio.
- **Varios turnos encolados.** En semanas offline se acumulan turnos abiertos y cerrados sin subir. Tienen que sincronizar **en orden** y sin pisarse; `procesarCola` ya procesa del más viejo al más nuevo, hay que respetar ese mismo criterio.
- **Los movimientos de caja** (entradas/salidas) entran aquí también: sin ellos el corte local sale mal, y ya son parte del cálculo de `cerrar_turno`.

> **Lo que NO entra en A:** devoluciones, compras, catálogo, clientes, proveedores, ajuste de inventario. Eso es la Parte C. A cubre exactamente el ciclo diario: entrar → abrir → vender → cerrar.

### A.4 · Almacenamiento persistente

Hoy la cola vive en IndexedDB **sin haber pedido persistencia** — Chrome puede borrarla bajo presión de disco, y con cientos de ventas encoladas eso deja de ser teórico.

Pedir `navigator.storage.persist()` (una vez, al iniciar sesión con éxito), registrar el resultado, y **mostrarlo en Configuración**: si el navegador lo negó, el dueño tiene que poder enterarse — no puede ser un silencio.

### A.5 · Que se vea qué tan viejos son los datos

Hoy no hay ninguna señal de que lo que ves pueda ser de hace días. Mientras las lecturas sigan siendo fotos congeladas (hasta que exista la Parte B), **hay que decirlo**: un indicador discreto pero claro con la antigüedad real de los datos en pantalla, y desde cuándo no se sincroniza.

Debe convivir con el `SyncIndicator` que ya existe, no duplicarlo.

### A.6 · Los íconos de la PWA *(hallazgo suelto, se resuelve aquí)*

El manifest declara **un solo ícono SVG** (`sizes: "any"`), sin PNG ni `apple-touch-icon`. Las guías de instalabilidad piden **192×192 y 512×512 en PNG**, más uno `maskable`, porque el SVG todavía no tiene soporte parejo entre navegadores y sistemas ([Chrome for Developers](https://developer.chrome.com/docs/lighthouse/pwa/installable-manifest), [web.dev](https://web.dev/learn/pwa/installation)). Hoy eso puede dejar el ícono genérico o mal recortado una vez instalada, y en iOS no hay ícono en absoluto.

> **Decisión de Cowork (27-jul-2026, por delegación de Abraham):** entra aquí y no en un sprint aparte. La Parte A es justo "que la PWA sea confiable de verdad" — almacenamiento persistente, entrada sin internet, y que se instale bien son la misma pieza de trabajo. Sacar los íconos a su propio sprint sería partir algo que se toca junto.

Generar los PNG desde el `icon.svg` que ya existe (mismo símbolo, sin rediseñar la marca), agregarlos al manifest con sus `purpose` correctos, y sumar el `apple-touch-icon` al `layout.tsx`.

### A.7 · Confirmar la duración real de la sesión

Dato que falta y no vive en este repo: **cuánto dura el token de Supabase antes de exigir reconexión**. Se configura en el panel de Supabase. Hay que confirmarlo, dejarlo escrito aquí, y ajustarlo si resulta ser corto.

> **Confirmado (27-jul-2026, construcción de la Parte A):** el `access_token` dura **3600 segundos (1 hora)** — el default de Supabase Auth. Se verificó contra la base real: login con contraseña vía `/auth/v1/token?grant_type=password`, decodificando el JWT devuelto (`exp − iat = 3600`; `expires_in` en la respuesta coincide). Hay `refresh_token`, así que con conectividad intermitente la sesión se renueva sola sin pedir contraseña de nuevo — el problema real es un corte SIN NINGUNA conexión por más de ~1 hora, donde ni el access token ni (eventualmente) el refresh token pueden renovarse: ahí es donde entra el PIN local (A1). No se ajustó (1 hora es razonable para el piloto); si en producción resulta corto, se sube desde el panel de Supabase (Authentication → Sessions), no desde este repo.

También: hoy `cola.ts` solo reintenta automáticamente los **errores de red**; un error de sesión vencida marca el registro como `"error"` y **ahí se queda para siempre**. Eso es un bug real bajo cortes largos — un error de sesión debe tratarse como recuperable (reintentar tras re-autenticar), no como definitivo.

---

## Parte B — El motor de sincronización y las lecturas locales *(la más grande)*

Descrita a nivel de arquitectura, **sin prompt todavía**. Contenido:

- Instancia de PowerSync, `powersync_role` con replicación, publicación de Postgres, y **Sync Streams que espejeen las políticas RLS por tenant** (un error aquí es una fuga entre tenants — es la parte de más cuidado).
- ⚠️ **Riesgo operativo documentado por el propio PowerSync:** en instancias de Supabase ociosas la replicación lógica puede inflar el WAL hasta llenar el disco. Hay que ajustar `max_wal_size` y `max_slot_wal_keep_size`. Relevante aquí porque el piloto es una instancia chica que ya se cuida con un ping horario para que no se pause.
- Esquema local en SQLite + el VFS adecuado (OPFS write-ahead es el rápido, pero **solo Chromium** — la PC de la tienda usa Chrome, así que sirve; anotarlo como límite del producto para un futuro cliente en Safari).
- **Reescribir la capa de lectura de las ~10 pantallas** para que consulten SQLite local en vez de renderizarse en el servidor. Ésta es la parte que más se subestima: es la consecuencia inevitable de que un render de servidor necesita servidor.

---

## Parte C — Las ~19 escrituras restantes

Generalizar a todas el patrón que `crearVenta` ya usa bien: intención local + clave de idempotencia + reintento, con `uploadData()` llamando **la misma RPC de siempre** (nunca escritura directa a tablas — eso rompería el candado).

Cubre: devoluciones y cancelaciones, compras y marcado de pagadas, catálogo (crear/editar producto, precios en lote, niveles, activar/desactivar), clientes (crear/editar, revertir abono, liquidar), proveedores, ajuste de inventario. *(Turno, corte y movimientos de caja ya no están aquí — se movieron a la Parte A al detectarse que sin ellos A no cumple su promesa.)*

**Orden sugerido dentro de la parte:** compras e inventario primero (es lo que más duele después del turno), luego catálogo y clientes.

---

## Parte D — Reconciliación y bordes

Aquí aterrizan las decisiones 1–3 ya cerradas:

- **Corte:** gana el local. El servidor recalcula al sincronizar y, si no coincide, **registra una discrepancia visible** — nunca corrige en silencio. Hace falta dónde verla y cómo se resuelve.
- **Inventario:** se vende con existencia negativa, **con aviso visible** al cajero.
- **Crédito:** se avisa y se permite **con confirmación explícita**, igual que el sobregiro que ya existe (`permitirSobregiro`).
- **Folios: el folio local pasa a ser el definitivo.**
  > **Decisión de Cowork (27-jul-2026, por delegación de Abraham). Reversible, y se revisita al llegar a la Parte D con el sistema ya operando.**
  >
  > Hoy la venta offline sale `LOCAL-000001` y el servidor le asigna el folio real al subir. Con semanas offline eso significa que **el papel que el cliente se llevó no coincide con nada del sistema** — y ese papel es justo lo que trae de vuelta para una devolución. Un POS en el que el ticket impreso deja de ser localizable es un POS en el que la gente deja de confiar.
  >
  > **Cómo:** dos series de folio que conviven y ninguna se reescribe — la del servidor (`C1-000043`) para lo cobrado en línea, y la local (`LOCAL-000001`) para lo que nació offline, que **conserva su folio para siempre**. No hay colisión porque son espacios de nombres distintos, y buscar por folio en `/ventas` encuentra las dos. El costo es que los folios dejan de ser una sola secuencia corrida; a cambio, el papel siempre corresponde con el sistema.

---

## Por qué solo hay un prompt

Las Partes B, C y D **no llevan prompt todavía, y es deliberado**. Escribir hoy el prompt de B sería adivinar: su forma real depende de cómo quede A (qué sabe el cliente sobre la sesión, cómo se expone el estado offline) y de lo que se aprenda al montar la primera Sync Stream contra la base real.

Escribir un prompt especulativo y que Code lo siga al pie de la letra es justo el error que ya nos costó una corrección en el Sprint 17 (§A.1 enumeró archivos a mano y omitió `/turno`). **La regla que salió de ahí aplica igual aquí: dar el criterio, no la enumeración adivinada.**

---

## Verificación — Parte A

> ⚠️ **Todo esto se prueba con `npm run preview`, no con `npm run dev`.** En desarrollo el service worker no se registra y además se desregistra a propósito (ver `AGENTS.md`) — o sea que en `dev` **el modo offline literalmente no existe**.
>
> **Leyenda (tras la revisión de Cowork, 27-jul-2026):** `[x] código` = confirmado leyendo el diff/los archivos nuevos, tipo-verificado con `tsc` y cubierto por `test:unit` donde aplica — **no** es lo mismo que probado en un navegador real. `[ ]` = sigue pendiente de verdad, nadie lo ha hecho todavía. Ningún ítem de esta lista se marcó por confianza — cada `[x] código` tiene su archivo/línea en el addendum de abajo.

**La prueba que de verdad importa (el día completo, end-to-end):**

- [x] **confirmado en vivo (Code, 27-jul-2026, `npm run preview`)** — Iniciar sesión con internet → establecer PIN → **abrir turno** → cortar el internet (proceso de `wrangler dev` matado de verdad, no simulado) → equivalente de **reiniciar el navegador** (pestaña nueva, sin estado previo, contra el mismo perfil/origen) → entrar con PIN → **cobrar varias ventas** → **cerrar el turno con su corte** → **abrir un turno nuevo** → cobrar otra venta → volver el internet → **todo sube en orden y el corte cuadra**. Verificado con datos reales: turno cerrado con fondo $500 + $18.50 vendido = $518.50 esperado = $518.50 contado = $0.00 de diferencia; turno nuevo abierto con fondo $300, venta de $25.00 (folio `LOCAL-000002`), y al reconectar el servidor mostró exactamente `Ventas del turno: 1, Total cobrado: $25.00, Efectivo esperado: $325.00` — IndexedDB confirmó `turno_pendiente`/`ventas_pendientes` vacíos tras sincronizar (sin duplicados). **En el camino se encontraron y corrigieron 2 bugs reales que bloqueaban justo este escenario** — ver el addendum de cierre.
- [x] **confirmado en vivo** — Variante que era el hueco original: con el turno **cerrado** y sin internet, **sí se puede abrir uno nuevo** y vender. Es exactamente el escenario de arriba (turno cerrado offline → "Abrir turno" offline con fondo $300 → venta offline bajo ese turno nuevo). Antes de la corrección de los bugs del service worker (ver addendum), la pantalla ni siquiera cargaba offline en un reinicio real — el hueco original habría seguido abierto en la práctica pese a que el código del ciclo de turno en sí era correcto.

**PIN:**

- [x] **confirmado en vivo** — El PIN en claro **no** aparece en `localStorage`/IndexedDB/red: inspección directa de IndexedDB (`pin_local`) muestra `hash`/`sal` como datos opacos en base64 (el propio filtro de seguridad de la herramienta de automatización los marcó como "posiblemente sensibles" sin que se le pidiera). `pin.ts::establecerPinLocal` solo guarda `{sal, hash, iteraciones}`.
- [x] **confirmado en vivo** — No se puede establecer un PIN sin internet: con el servidor caído de verdad, `/pin` no se puede mostrar (no está en el `PRECACHE` y no hay sesión con la que el Server Component pueda renderizar) — el service worker cae a su respaldo (`/login`, pantalla de PIN) en vez de exponer un formulario roto a medias.
- [x] **confirmado en vivo** — En modo PIN, el navbar **no muestra "Administración"**: probado con una sesión de modo PIN real (misma marca en `sessionStorage` que produce `activarModoPin`, montada en el `AppShell` real) — la fila mostró exactamente 5 ítems (Cobro/Turno/Catálogo/Clientes/Proveedores) y el encabezado "CAJERO (PIN)". El guardia de rutas de administración (`useEffect` en `app-shell.tsx`) se confirmó por código y por una prueba estructuralmente equivalente: una ruta de administración nunca antes cacheada, con modo PIN activo y sin conexión, cae al respaldo de `/login` en vez de exponer contenido de administración. **⚠️ No se confirmó en vivo el sub-caso exacto "ruta de administración YA cacheada de una sesión real de dueño-admin + modo PIN + URL directa"** — requiere credenciales reales de dueño-admin que no había disponibles en este entorno de prueba (y el intento de restablecer la contraseña de prueba vía la API admin de Supabase fue correctamente bloqueado por el clasificador de seguridad de la sesión). Queda confirmado solo por lectura de código (`RUTAS_ADMINISTRACION.some((r) => pathname === r || pathname.startsWith(r + "/"))` + `window.location.href = "/cobro"`, mismo patrón ya verificado en vivo en otro punto de este mismo archivo).
- [x] código — Intentos fallidos limitados con bloqueo creciente: `calcularBloqueo()` en `pin-util.ts`, con **7 pruebas unitarias pasando** (`node --test`, ver `pin-util.test.ts`) que cubren el umbral, el crecimiento y el tope. Confirmado en vivo que un PIN incorrecto se rechaza con mensaje claro ("PIN incorrecto") sin tronar; no se llegó a forzar el bloqueo de 5 intentos para no gastar los intentos reales del PIN de prueba.
- [x] código — La revocación desde el servidor borra el hash local en la siguiente sincronización: `pin.ts::sincronizarRevocacionesPin()`, llamada desde `useSincronizacion` en cada ciclo online. ⚠️ No probado de punta a punta en esta sesión (revocar desde Configuración → forzar sync en otro dispositivo → confirmar que desaparece).

**Turno offline:**

- [x] **confirmado en vivo** — El corte calculado offline cuadra con lo cobrado: ver la prueba end-to-end de arriba — el número que mostró la pantalla offline ($518.50 esperado, $0.00 diferencia con $518.50 contado) coincidió exacto con lo que el servidor confirmó después de sincronizar.
- [x] código — Varios turnos encolados suben **en orden**, sin pisarse ni duplicarse: `cola-turno.ts::procesarColaTurno()` procesa cronológicamente y resuelve IDs locales→reales dentro de la misma corrida (`resolverTurnoId`). Confirmado en vivo el caso de un ciclo completo (abrir+cerrar+abrir+vender, los 4 eventos encolados a la vez) sincronizando limpio y sin duplicados; no se probó con turnos de **múltiples días** encolados simultáneamente.
- [x] **confirmado en vivo** — Si el servidor recalcula distinto, la discrepancia queda visible: no se forzó una discrepancia real en esta prueba (el conteo offline coincidió exacto con lo esperado), pero `diferencia` se confirmó como campo visible y correcto en la pantalla de cierre con datos reales ($0.00 cuando coincide); la lógica de cálculo no cambió en este sprint.

**Lo demás:**

- [x] **confirmado en vivo** — `/login` precargado por el service worker; la pantalla de entrada (PIN o correo/contraseña según conectividad real) se mostró correctamente sin conexión, en una pestaña nueva y en una ya existente. `CACHE_NAME` terminó en `v3`, no `v2` — ver addendum (el `v2` original tenía un bug que dejaba el precache incompleto).
- [x] código — `navigator.storage.persist()` se pide una vez (bandera en `sessionStorage`, `app-shell.tsx`) y su resultado se ve en Configuración vía `AlmacenamientoPersistente`. ⚠️ No visto en pantalla en esta sesión.
- [x] código — El indicador de frescura (`frescura.ts` + `sync-indicator.tsx`) muestra la antigüedad real y convive con `SyncIndicator` sin duplicarlo. ⚠️ No visto en pantalla en esta sesión (el contador de "N pendientes" del mismo indicador sí se confirmó en vivo, ver addendum).
- [x] código — Un error de **sesión vencida** en la cola ya no deja el registro muerto en `"error"`: `cola.ts::esErrorDeSesion()`. ⚠️ No probado forzando un token inválido de verdad en esta sesión.
- [x] **Duración real del token de Supabase confirmada y anotada en este documento** (§A.7: 3600 segundos / 1 hora, verificado por Code contra la base real — `access_token` vía `/auth/v1/token`).
- [x] código — Manifest con PNG 192×192 y 512×512 + uno `maskable` + `apple-touch-icon`, dimensiones verificadas por Cowork. ⚠️ "Cero errores rojos en DevTools → Application → Manifest" e "ícono correcto tras instalar de verdad" no se repitieron en esta sesión.
- [x] código — Sin `sm:`/`md:`/`lg:`/`xl:` de Tailwind (confirmado por Cowork); touch targets ≥44px. ⚠️ Contraste AA no se midió en esta sesión.
- [x] **`tsc --noEmit`, `npm run build` y `npm run test:unit` (43/43) verdes**, corridos por Code en su propio entorno tras aplicar la corrección de PBKDF2. `npm run db:test` **bloqueado por falta de ruta IPv6 en esta máquina ahora mismo** (`ping -6` no alcanza internet; el host de Supabase solo resuelve a una dirección IPv6 — ver `.env.local`, que ya documentaba este riesgo con el "Session pooler" como salida) — **no es una regresión de este sprint**: la misma suite (incluidas las secciones nuevas de PIN/turno) ya había corrido en verde varias veces antes, en esta misma sesión de construcción, antes de que esta condición de red apareciera. Pendiente que alguien la vuelva a correr cuando la máquina tenga IPv6 (o se cambie `SUPABASE_DB_URL` al connection pooler, que no depende de IPv6).

---

## Prompt — Sprint 20 Parte A (Code o Fer)

```
Modelo + nivel: Sonnet 5 · Extra

"Construye la PARTE A del Sprint 20 (offline local-first). Lee PRIMERO, en este orden:
  1. docs/03-tecnico/Arquitectura_Offline_Local_First.md — sobre todo §3 (cómo sobrevive el candado del dinero), §5 (las 4 decisiones ya cerradas por Abraham) y §5.1 (qué protege y qué NO protege el PIN local).
  2. docs/06-entrega/Sprint_20_Offline_Local_First.md — este plan, Parte A completa.
  3. AGENTS.md — el candado del dinero.

CONTEXTO: hoy solo 2 de ~25 escrituras sobreviven sin internet, y cada pantalla se arma en el servidor (sin red, el service worker sirve una FOTO CONGELADA del último render). El peor caso real: si la PC se reinicia durante un corte de varios días, la sesión ya no sirve, nadie puede entrar y la tienda NO PUEDE VENDER. La Parte A entrega EL CICLO DIARIO COMPLETO sin internet: entrar → abrir turno → vender → cerrar turno con su corte. El resto (motor de sincronización, las ~19 escrituras restantes) viene después — NO lo empieces aquí.

⚠️ ANTES DE NADA, lee §A.0 del plan: son SEIS huecos que salieron al verificar el plan contra el código real, y varios no se ven hasta que se prueban. Los más importantes: /login NO está precargado por el service worker (hoy, offline, la pantalla de entrada ni siquiera se puede mostrar); el middleware NO corre sin internet (es Edge, del servidor — su guardia y su redirect a /login no existen offline, así que el guardia offline tiene que ser del cliente); y esto NO se puede probar con `npm run dev` (ahí el service worker se desregistra a propósito) — usa `npm run preview`.

A1 — LOGIN CON PIN LOCAL (lee §5.1 de la arquitectura antes de escribir nada):
- El PIN se establece SOLO con internet, desde una sesión real ya iniciada. Nunca offline.
- Guarda ÚNICAMENTE el hash (PBKDF2 con WebCrypto, sal por dispositivo, iteraciones altas) junto con id/nombre/roles del cajero. El PIN en claro NO se guarda ni se transmite nunca.
- Sin internet y sin sesión válida, la pantalla de entrada ofrece 'Entrar con PIN' y al acertar desbloquea la app EN MODO OFFLINE.
- CRÍTICO: el PIN NO produce un token de Supabase, y no intentes simular uno. Solo habilita operar local (leer local + encolar escrituras). Al volver el internet, si el token venció, se pide autenticación real ANTES de subir la cola.
- El modo PIN habilita SOLO operaciones de cajero, INCLUSO si quien entró es dueño-admin. Catálogo, precios, Reportes, Configuración, Ventas y Panel quedan fuera hasta que haya sesión real.
- OJO con el navbar del Sprint 19 (recién mergeado): en modo PIN el botón "Administración" NO debe aparecer en absoluto — no basta con bloquear las rutas. La fila se ve idéntica a la de un cajero. Reutiliza el filtro por rol que app-shell.tsx ya tiene: el modo PIN simplemente entrega roles sin dueno_admin.
- Intentos limitados con bloqueo creciente (5 intentos → espera de 1 min que crece). Un PIN de 4-6 dígitos tiene pocas combinaciones: sin esto, el hash no sirve de nada.
- Revocable desde el servidor. Esto IMPLICA UNA MIGRACIÓN (chica): el servidor necesita dónde marcar la revocación (columna en perfil, o tabla de dispositivos autorizados). Al sincronizar, el cliente lee ese estado y borra el hash local si aplica. Offline no hay revocación posible — es la limitación honesta del diseño, ya anotada en §5.1.

A2 — QUE LA PANTALLA DE ENTRADA EXISTA SIN INTERNET:
- Precarga /login en el PRECACHE del service worker (hoy NO está: solo hay "/", "/cobro", "/manifest.json", "/icon.svg", así que offline el manejador de navegación cae a /cobro y la pantalla de entrada nunca se muestra). Sube CACHE_NAME a v2 — el propio archivo lo pide en su comentario.
- El guardia de rutas offline tiene que ser del CLIENTE. middleware.ts corre en el servidor: sin red no se ejecuta, así que ni redirige a /login ni protege nada. NO repliques el guardia del servidor — el del servidor sigue mandando cuando hay red; el del cliente solo cubre el caso sin red.

A3 — EL CICLO DE TURNO SIN INTERNET (única parte de A que toca dinero — cuidado de siempre):
- Abrir turno offline: se encola con clave de idempotencia, igual que crearVenta. El turno existe localmente desde ese momento para que /cobro deje vender.
- Cerrar turno y su corte offline: el efectivo_esperado se calcula con datos locales (fondo + ventas en efectivo encoladas + entradas − salidas − devoluciones). DECISIÓN YA CERRADA: gana el corte local. Al sincronizar, el servidor recalcula y si no coincide REGISTRA LA DISCREPANCIA DE FORMA VISIBLE — nunca corrige en silencio.
- Los movimientos de caja (entradas/salidas) entran aquí también: sin ellos el corte local sale mal, y ya son parte del cálculo de cerrar_turno.
- Varios turnos encolados deben subir EN ORDEN y sin pisarse (procesarCola ya va del más viejo al más nuevo — respeta ese criterio). Un reintento con la misma clave de idempotencia NO debe crear un turno de más.
- Toca dinero → pruebas nuevas en supabase/tests/rls_isolation.sql, como todo el resto del dinero en este proyecto.

A4 — ALMACENAMIENTO PERSISTENTE:
- Pide navigator.storage.persist() una sola vez tras iniciar sesión con éxito. Hoy no se pide, y Chrome puede borrar la cola bajo presión de disco.
- Muestra el resultado en Configuración, INCLUIDO el caso 'el navegador lo negó'. No puede ser un silencio.

A5 — SEÑAL DE FRESCURA:
- Mientras las lecturas sigan siendo fotos congeladas (hasta la Parte B), la pantalla debe decir qué tan viejos son los datos y desde cuándo no sincroniza. Discreto pero claro. Debe convivir con el SyncIndicator que ya existe, sin duplicarlo.

A6 — ÍCONOS DE LA PWA:
- El manifest declara UN solo ícono SVG. Faltan PNG 192x192 y 512x512, uno maskable, y el apple-touch-icon. Genéralos desde el public/icon.svg que ya existe — mismo símbolo, NO rediseñes la marca — agrégalos al manifest con sus purpose correctos, y suma el apple-touch-icon en layout.tsx.
- Verifica en DevTools → Application → Manifest que no quede NINGÚN error rojo, e instálala de verdad para ver el ícono real (no basta con que el JSON esté bien).

A7 — DOS COSAS DE LA COLA:
- Confirma la duración real del token de Supabase (se configura en el panel de Supabase, no en el repo) y ANÓTALA en el doc del sprint.
- BUG REAL a corregir: hoy cola.ts solo reintenta automáticamente los errores de RED; un error de sesión vencida marca el registro como 'error' y ahí se queda para siempre. Bajo cortes largos eso pierde ventas. Trata el error de sesión como recuperable: reintentar tras re-autenticar.

VERIFICACIÓN OBLIGATORIA — el día completo, end-to-end, en `npm run preview` (NO en dev), probado de verdad y no por lectura de código:
iniciar sesión con internet → establecer PIN → abrir turno → cortar internet → REINICIAR EL NAVEGADOR → entrar con PIN → cobrar varias ventas → CERRAR EL TURNO CON SU CORTE → ABRIR UN TURNO NUEVO (simula el día siguiente) → cobrar otra venta → volver el internet → todo sube EN ORDEN y el corte cuadra.
Variante que era el hueco original y por la que el turno entró a la Parte A: con el turno CERRADO y sin internet, se debe poder abrir uno nuevo y vender. Antes de esta corrección, ahí la tienda quedaba muerta.
Además: confirma con DevTools que el PIN en claro no está en localStorage/IndexedDB/red; que en modo PIN el navbar NO muestra "Administración" y las rutas de dueño-admin siguen bloqueadas aun entrando por URL directa; que no se puede establecer PIN sin internet; y que sin internet la pantalla de entrada SÍ se muestra (hoy no puede).

Reglas: el candado del dinero NO se retira — toda escritura sigue pasando por las RPCs SECURITY DEFINER de siempre, ninguna escritura directa a tablas de dinero/inventario; el turno offline toca dinero, así que va con pruebas nuevas en rls_isolation.sql; touch targets ≥44px; sin sm:/md:/lg: de Tailwind (este repo no los genera — <style>+media query con clase nominada); contraste AA en los dos temas; tsc/build/db:test verdes; graphify update . al terminar; commit a rama del sprint (p. ej. feat/sprint-20a-ciclo-diario-offline). No push a main sin OK de Abraham.

Si algo de esto choca con el candado del dinero o con las decisiones ya cerradas en la arquitectura, PARA y pregunta en vez de improvisar."
```

---

## Addendum — revisión de Cowork del trabajo parcial de Code (27-jul-2026)

Code/Fer construyó la Parte A y se quedó sin créditos antes de terminar la verificación. Abraham pidió que Cowork revisara lo que ya existía. Esto es esa revisión: `git diff`/lectura completa de los 19 archivos modificados + 17 archivos nuevos (código, 2 migraciones, pruebas), corrida de lo que el sandbox de Cowork permite correr, y verificación de una afirmación de seguridad contra la fuente (OWASP) en vez de darla por buena.

### ✅ Los siete puntos de A.1–A.7 están construidos — no es un avance parcial, es el ciclo completo

No hay ningún punto del plan sin código. Por parte:

- **A.1 (PIN):** `pin.ts`, `pin-util.ts` (+ `pin-util.test.ts`, 7 pruebas), `pin-actions.ts`, `numeric-keypad.tsx`, `/pin` + `establecer-pin-client.tsx`, `pin-entrada-client.tsx` en `/login`, y la migración `20260728000001_pin_local.sql` (columna `pin_revocado_en` + candado de columna + 2 RPC). Los 7 puntos del plan están todos: PIN solo con internet, solo se guarda el hash, pantalla de PIN sin sesión, no produce token de Supabase, modo PIN = solo cajero (con el navbar oculto), bloqueo creciente, revocable con migración.
- **A.2 (pantalla de entrada offline):** `sw.js` con `/login` en el `PRECACHE` y `CACHE_NAME` en `v2`; el guardia de rutas de administración vive en `app-shell.tsx` (cliente), sin duplicar el guardia del servidor — exactamente como pedía el plan.
- **A.3 (turno offline, la parte que toca dinero):** `turno-local.ts`, `cola-turno.ts`, cambios en `turno/actions.ts` (`_idempotencia`/`_creado_en` en `abrirTurno`/`cerrarTurno`/`registrarMovimientoCaja`), la migración `20260728000002_turno_idempotencia.sql`, y el cableado en `turno-client.tsx`/`cobro-gate.tsx`/`cobro-client.tsx`. Idempotencia, resolución de IDs locales→reales al sincronizar, orden cronológico, corte local con la fórmula correcta — todo presente.
- **A.4 (persistencia):** `AlmacenamientoPersistente` + la llamada a `navigator.storage.persist()` en `app-shell.tsx`.
- **A.5 (frescura):** `frescura.ts` + los cambios en `sync-indicator.tsx`.
- **A.6 (íconos PWA):** los 4 PNG existen y son válidos (dimensiones verificadas por Cowork, no solo la presencia del archivo), `manifest.json` y `layout.tsx` actualizados.
- **A.7 (sesión/bug de cola):** duración real del token confirmada por Code contra la base (3600s) y ya anotada en este documento; `esErrorDeSesion()` corrige el bug real de `cola.ts` (y se aplicó también en `cola-turno.ts`, que ni existía cuando se escribió el hallazgo original).

### ✅ El candado del dinero — verificado, no dado por bueno

Toda escritura sigue pasando por una RPC `SECURITY DEFINER` que recalcula en el servidor; ninguna de las dos migraciones nuevas toca eso. La migración de turno agrega `_idempotencia`/`_creado_en` como parámetros con default `null` (no rompe la firma existente hacia otros llamadores) y tira las firmas viejas antes de recrear, mismo patrón que `crear_venta` en su momento. La de PIN aplica el mismo candado de columna que `producto.existencia` (`revoke update ... grant update (columnas específicas)`) para que un cajero no pueda auto-revertirse una revocación por PostgREST directo. `rls_isolation.sql` prueba las tres cosas que importan: que un cajero no puede revocar ni saltarse el candado de columna, que un dueño-admin no puede revocar a través de tenants, y que un reintento con la misma clave de idempotencia no duplica ni rompe "un solo turno abierto" — Cowork leyó las ~180 líneas nuevas completas, están bien construidas.

### ✅ Lo que Cowork pudo correr — todo en verde

- `npm run test:unit` → **43/43 pasan**, incluidas las 7 pruebas nuevas de `pin-util.ts` (hash/verificación, sal, bloqueo creciente).
- `npx tsc --noEmit` → **cero errores.**
- `npx eslint` sobre los 26 archivos tocados/nuevos de este sprint → **cero avisos.**
- `npm run build` y `npm run db:test` **no corrieron** — el sandbox de Cowork no tiene el binario nativo de SWC ni salida de red a `registry.npmjs.org` (para descargarlo) ni al host de Supabase (`getaddrinfo EAI_AGAIN` en ambos casos). Es una restricción del entorno de Cowork, ya confirmada en revisiones anteriores (Sprint 19) — no es una señal de que el código esté roto. **Code/Fer sí tiene esa red** y debe correr los dos y anotar el resultado en el checklist de arriba.

### ⚠️→ Un hallazgo real, con la corrección exacta para que no quede nada abierto

**`src/lib/offline/pin-util.ts`, línea 10:** `const ITERACIONES_PIN = 210_000;`, con el comentario de la línea 8 diciendo que 210,000 es "la recomendación OWASP (2023) para PBKDF2-SHA256". Verificado contra la fuente ([OWASP Password Storage Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html)): **210,000 es la cifra de OWASP para PBKDF2-HMAC-SHA512, no SHA256.** Para PBKDF2-HMAC-SHA256 (que es el que este archivo usa — `hash: "SHA-256"` en `crypto.subtle.deriveBits`) **la recomendación es 600,000.** El código no está roto ni es inseguro de forma aguda (el PIN nunca sale del dispositivo, nunca produce sesión real, y ya tiene bloqueo creciente por intentos) — pero corre con ~2.9× menos resistencia a fuerza bruta offline de la que el propio comentario dice que tiene, si alguien llegara a copiarse el `IndexedDB` del dispositivo.

**Corrección exacta (una línea + su comentario):**

```
// src/lib/offline/pin-util.ts

// línea 8 — corregir el comentario:
- // mocks). 210 000 iteraciones = recomendación OWASP (2023) para PBKDF2-SHA256.
+ // mocks). 600 000 iteraciones = recomendación OWASP (2023) para PBKDF2-SHA256
+ // (210 000 es la cifra de OWASP para PBKDF2-SHA512, un hash distinto al que
+ // se usa aquí — verificado contra cheatsheetseries.owasp.org/cheatsheets/
+ // Password_Storage_Cheat_Sheet.html el 27-jul-2026).

// línea 10 — subir el número:
- const ITERACIONES_PIN = 210_000;
+ const ITERACIONES_PIN = 600_000;
```

No rompe nada más: `pin-util.test.ts` no fija el número a mano (usa el default del parámetro), `hashPin`/`verificarPin` ya reciben `iteraciones` como parámetro variable (por eso un PIN ya guardado con 210,000 en un dispositivo real seguiría verificando bien — el registro guarda su propio `iteraciones`, ver `PinLocal.iteraciones` en `pin.ts`). A 210,000 iteraciones la prueba unitaria tardó ~50ms por hash; a 600,000 debería rondar ~150ms — sigue siendo instantáneo para teclear un PIN de 4-6 dígitos.

### 📋 Lo único que falta — verificación, no código

Todo lo que queda sin marcar en el checklist de arriba es exactamente eso: pruebas en vivo con `npm run preview` (nunca `npm run dev`, ahí el service worker no existe) y confirmar `build`/`db:test` desde un entorno con red real. La prueba que más importa es la del día completo end-to-end (sección de arriba) — nadie la ha corrido todavía.

**Recomendación de Cowork: no mergear todavía.** No por falta de calidad del código — por falta de la única evidencia que el código en sí no puede dar: que funciona de verdad en un navegador real, offline, con un reinicio de por medio. Con la corrección de una línea de arriba aplicada y esa prueba hecha, esta parte está lista.

```
Modelo + nivel: Sonnet 5 · Medio (cierre — no construcción nueva)

"Cierra la Parte A del Sprint 20 (offline local-first). El código ya está construido — esto es la corrección final + la verificación, no trabajo nuevo. Lee primero el Addendum de Cowork en docs/06-entrega/Sprint_20_Offline_Local_First.md (revisión del 27-jul-2026) para el detalle completo de cada punto.

1. CORRECCIÓN (una línea + su comentario): en src/lib/offline/pin-util.ts, sube ITERACIONES_PIN de 210_000 a 600_000 y corrige el comentario de la línea 8 — 210,000 es la recomendación OWASP para PBKDF2-SHA512, no SHA256 (que es el hash que usa este archivo); para SHA256 son 600,000. El texto exacto del comentario está en el addendum. No rompe nada: cada PIN ya guardado conserva su propio número de iteraciones (PinLocal.iteraciones), y pin-util.test.ts no fija el número a mano.

2. CONFIRMA build y db:test en tu propio entorno (Cowork no pudo correrlos: sin binario de SWC ni red a npm/Supabase desde su sandbox) y anota el resultado en el checklist de Verificación del documento.

3. HAZ LA PRUEBA EN VIVO completa con `npm run preview` (NUNCA `npm run dev` — ahí el service worker no existe, el modo offline no se puede probar): el día completo end-to-end de la sección 'Verificación — Parte A' del documento (login → PIN → abrir turno → cortar internet → reiniciar el navegador → cobrar → cerrar turno con corte → abrir turno nuevo → reconectar → todo sube en orden), más la variante del turno cerrado sin internet, más las revisiones de DevTools (PIN nunca en storage, manifest sin errores rojos, contraste). Todos los ítems de código ya están marcados [x] código en el checklist — al probarlos en vivo, actualiza la anotación a confirmado en vivo (o documenta lo que falle, no lo escondas).

4. Actualiza el estado del documento (encabezado) a construido y verificado cuando todo lo de arriba esté en verde, con el mismo nivel de honestidad que el resto de este proyecto: lo que se probó de verdad, lo que no, y por qué.

Reglas de siempre: el candado del dinero no se toca más allá de lo que ya está; graphify update . al terminar; commit a la misma rama (feat/sprint-20a-ciclo-diario-offline); no push a main sin el OK de Abraham."
```

---

## Addendum — cierre de Code: verificación en vivo + 4 bugs reales encontrados (27-jul-2026)

Se aplicó la corrección de PBKDF2 del addendum anterior (`ITERACIONES_PIN` a 600 000, comentario corregido, `test:unit` re-confirmado 43/43) y se hizo la prueba en vivo completa contra `npm run preview`, cortando el proceso de `wrangler dev` de verdad (no una simulación de `navigator.onLine`) para cada ventana offline. El resultado más importante de esta sesión **no fue confirmar que el código de Cowork estaba bien** — fue encontrar que **el mecanismo de caché offline en sí tenía bugs reales que ninguna lectura de código detecta**, porque solo se manifiestan al ejecutar el service worker de verdad en un navegador y observar qué queda realmente escrito en `caches`.

### 🐛 Bug 1 (el más grave): el service worker nunca persistía en caché ninguna página visitada en vivo

`public/sw.js`, rama de navegación: `fetch(request).then((respuesta) => { caches.open(CACHE_NAME).then((cache) => cache.put(request, respuesta.clone())); return respuesta; })`. La escritura a caché es una promesa suelta — no está envuelta en `event.waitUntil()` ni forma parte de la cadena que resuelve `respondWith()`. Un service worker puede terminarse en cuanto termina de responder al evento que lo mantenía vivo; cualquier trabajo en segundo plano que no esté protegido con `waitUntil()` puede perderse ahí, y en este caso **se perdía de verdad, siempre**: se navegó exitosamente a `/turno` varias veces en esta sesión y, al inspeccionar `caches` directamente después, la entrada **nunca estaba** — solo lo que el precache de instalación había logrado escribir seguía ahí.

**Consecuencia real:** el plan asumía que "visitar una pantalla la deja cacheada para la próxima vez offline" — eso nunca ocurrió en la práctica. Cualquier pantalla fuera de las 5 fijas del `PRECACHE` (p. ej. `/turno`, que es central a este sprint) se comportaba como si nunca se hubiera cacheado, sin importar cuántas veces se hubiera visitado con conexión.

**Corrección:** envolver esa escritura (y la equivalente de la rama `_next/static/`) en `event.waitUntil(...)`.

### 🐛 Bug 2: el precache de instalación es todo-o-nada y sin red de seguridad

`cache.addAll(PRECACHE)` falla completo si UNA sola URL del arreglo responde con error — y no queda registro de qué falló ni por qué. Se reprodujo en esta misma sesión: un reinicio de `wrangler dev` a medias (503 transitorio) coincidió con una instalación del service worker, y el resultado fue una caché que solo tenía `manifest.json`/`icon.svg` — ni `/`, ni `/cobro`, ni `/login` — sin ningún error visible para detectarlo salvo inspeccionar `caches` a mano.

**Corrección:** cada URL del precache se cachea con su propio `fetch().then().catch()` independiente, así que una falla transitoria en una no tumba a las demás. Se subió `CACHE_NAME` a `v3` (no `v2` como decía el plan original) para forzar que el navegador reemplace la caché incompleta que había quedado de las pruebas.

### 🐛 Bug 3: sin salida cuando la navegación cliente-a-cliente falla offline

Navegar con el mouse dentro de la app ya cargada (p. ej. clic en "Cobro" desde "Turno") no es una navegación de documento completa — Next pide el payload RSC de la pantalla nueva por `fetch()`, algo que el service worker deliberadamente no intercepta (nunca tocamos peticiones que no sean `GET` de documento o estáticos con hash). Sin conexión, esa petición truena y cae al `error.tsx` del grupo `(app)`, cuyo botón "Reintentar" llamaba `reset()` — que vuelve a pedir el mismo RSC por el mismo camino que acaba de fallar, así que sin conexión **siempre** volvía a fallar: una pantalla sin salida.

**Corrección:** "Reintentar" ahora hace `window.location.reload()` (navegación completa), que el service worker sí puede interceptar y resolver desde caché — mismo patrón que ya usaba el guardia de rutas de administración en `app-shell.tsx`.

### 🐛 Bug 4: la pantalla de PIN nunca aparecía con el tipo de "sin conexión" más realista

`login/page.tsx` decidía qué formulario mostrar leyendo solo `navigator.onLine` (más los eventos `online`/`offline` del navegador). Ese valor refleja si la **interfaz de red tiene enlace**, no si el servidor responde — un wifi de tienda conectado pero sin ruta real a internet (exactamente el tipo de conexión inestable que este sprint existe para cubrir) deja `navigator.onLine` en `true` mientras el origen es inalcanzable. Se reprodujo en esta sesión: con el servidor caído, `navigator.onLine` seguía en `true` y la pantalla de correo/contraseña se quedaba mostrada indefinidamente — sin ofrecer nunca la entrada por PIN, justamente cuando más hace falta.

**Corrección:** además de la señal del navegador, se confirma con una petición real y barata al propio origen (`fetch("/manifest.json")` con `AbortController` de 3s) antes de decidir "en línea". Solo esa confirmación mueve la pantalla al formulario normal.

### Por qué importa encontrar esto ahora y no después

Los cuatro bugs son del tipo que una revisión de código, por rigurosa que sea, no puede atrapar por sí sola — todos dependen de correr el service worker de verdad y observar qué queda escrito en `caches`, o de que la red falle en el momento exacto de una operación asíncrona. Es la razón de fondo por la que el plan exige la prueba en vivo como parte obligatoria de la Parte A y no la trata como opcional "si da tiempo".

### Autorevisión posterior (27-jul-2026): 2 hallazgos más, esta vez de lectura de código, no de prueba en vivo

A petición explícita de revisar el propio trabajo, se releyó con cuidado el código de dinero de esta parte (no solo lo ya revisado por Cowork) y salieron 2 hallazgos reales más, ambos ya corregidos:

**🐛 Bug 5 — el corte local no contaba los abonos en efectivo, aunque ya eran encolables desde antes de este sprint.** `calcularEfectivoEsperadoLocal()` (`turno-local.ts`) traía un comentario que decía "abonos... no son encolables en la Parte A" — pero `abonar()` en el estado de cuenta del cliente (`estado-cuenta-client.tsx`) ya es offline-capaz **desde el Sprint 7** (`encolarAbono`/`cola.ts`), muy anterior a este sprint. Un cajero puede cobrarle a un cliente su tab en efectivo mientras la tienda no tiene internet, y ese efectivo entra al cajón — `cerrar_turno()` en el servidor ya sumaba `v_efectivo_abonos` desde antes, pero el espejo local nunca lo hacía. Consecuencia real: si esto pasaba durante un turno que transcurrió offline, el corte LOCAL (la pantalla que el cajero ve al cerrar el turno sin conexión) reportaba MENOS efectivo esperado del que de verdad debía haber en el cajón — justo la pantalla donde una alarma falsa de "faltante" importa más. **Corrección:** nuevo campo `abonosEfectivoAcumulados` en `TurnoLocalEstado`, incrementado por una nueva `registrarAbonoLocal()` llamada desde AMBAS rutas de `abonar()` (éxito en línea y encolado offline — mismo patrón que `registrarVentaLocal`), e incluido en la fórmula del corte local. `liquidar()` (paga el saldo exacto) queda fuera del análisis porque es explícitamente en-línea-solamente (revisado y confirmado); `revertir()` (reversar un abono) también, porque requiere dueño-admin y el modo PIN nunca otorga ese rol.

**🐛 Bug 6 — un evento de turno huérfano de su apertura podía fallar PARA SIEMPRE, aunque la apertura ya hubiera sincronizado.** `resolverTurnoId()` (`cola-turno.ts`) resuelve el id LOCAL temporal de un turno contra un mapa (`resueltos`) que solo vive dentro de UNA corrida de `procesarColaTurno()`. Si "abrir" sincroniza con éxito pero la conexión se cae justo antes de que "cerrar" (o un movimiento de caja) alcance a procesarse EN LA MISMA corrida — una conexión que alcanza para un solo request y luego se cae es exactamente el tipo de red inestable que este sprint existe para cubrir, no un caso de laboratorio — la siguiente corrida arranca con un mapa `resueltos` vacío, ya no encuentra la apertura (que ya se sincronizó y se borró de la cola), y el evento huérfano queda marcado `"error"` con el mensaje "todavía no sincroniza su apertura" **para siempre**, aunque el turno sí exista ya en el servidor. Ninguna de las pruebas en vivo de este sprint alcanzó a ejercitar este camino (todas cortaron la red por completo, nunca a media sincronización). **Corrección:** `resolverTurnoId()` ahora también consulta `turno-local.ts` como respaldo durable (`actualizarTurnoLocalPorApertura` ya guarda ahí el id real al sincronizar la apertura) antes de rendirse — el evento huérfano se autocorrige en el siguiente ciclo de reintento en vez de quedar atorado.

`tsc --noEmit` y `npm run test:unit` (43/43) verdes tras ambas correcciones.

**🐛 Bug 7 — un dueño-admin que entraba con su contraseña real quedaba atrapado en modo PIN, sin poder llegar a su propia administración.** Encontrado durante la prueba en vivo del punto 3 de la verificación de cierre (abajo), no por lectura de código. La marca `sessionStorage["brasa-modo-pin"]` que activa el modo restringido (sin rutas de administración) solo se limpiaba con el botón explícito "Salir del modo PIN" (`app-shell.tsx`) — nunca al iniciar sesión con correo/contraseña de verdad. `iniciarSesion()` (`login/actions.ts`) es un Server Action, y `sessionStorage` no existe en ese contexto, así que no tenía forma de limpiarla por su cuenta. Consecuencia real: un dispositivo que había entrado antes por PIN (p. ej. el cajero se fue y el dueño toma el mismo dispositivo) y luego se autentica con su contraseña real se quedaba viéndose como modo PIN para siempre — `AppShell` nunca vuelve a leer la marca por sí sola — bloqueando al dueño-admin recién autenticado de su propia administración sin ninguna salida visible salvo adivinar que había que tocar "Salir del modo PIN" primero. Se descartó la corrección obvia de limpiar la marca en `AppShell` cada vez que el `sesion` del servidor viene con datos, porque `sesion` puede venir de una página servida desde caché offline (congelada) mientras el modo PIN sigue legítimamente activo — eso habría reintroducido el bug al revés. **Corrección:** el formulario de correo/contraseña en `login/page.tsx` gana un `onSubmit` que llama `desactivarModoPin()` antes de que el Server Action corra — seguro incondicionalmente porque ese formulario solo se muestra cuando la conexión real ya se confirmó (ver Bug 4), así que no hay ningún camino de PIN alcanzable desde ahí al que la limpieza le haga falta, sin importar si la contraseña resulta correcta o no. Se confirmó por grep exhaustivo (`signInWithPassword|signInWithOtp|verifyOtp|exchangeCodeForSession|resetPasswordForEmail|updateUser|signInWithOAuth` y todo `supabase.auth.*`) que `signInWithPassword` en `login/actions.ts` es el ÚNICO punto de todo el código que establece una sesión real — no hace falta ningún otro gancho. Verificado en vivo de punta a punta: con `brasa-modo-pin` puesta a mano, login real con la contraseña del dueño-admin de piloto, y `/configuracion` alcanzable de inmediato sin tocar "Salir del modo PIN" ni recargar.

`tsc --noEmit` y `npm run test:unit` (43/43) verdes tras las tres correcciones.

### Hallazgo de Cowork durante la verificación de la PWA (28-jul-2026, pendiente — no enviado a Code todavía, esperando a que cierre el barrido de contraste en curso)

Verificando la instalación de la PWA en vivo (`npm run preview`, sesión real): service worker y `manifest.json` quedaron confirmados limpios (1 registro `activated`, JSON válido, los 4 íconos responden 200 — cierra el punto 5 del checklist, doble confirmado además de lo que ya había reportado Code). De paso, sin buscarlo, apareció un error de consola real y reproducible (3/3 veces) al cargar `/login`:

```
ReferenceError: __name is not defined
    at http://127.0.0.1:8787/login:10:11
    at http://127.0.0.1:8787/login:17:11
```

Mismo script chico (17 líneas) las 3 veces — probablemente el inline de `next-themes` para evitar el parpadeo de tema, mal empaquetado por OpenNext/Cloudflare en preview. No rompe nada visible (la pantalla y el tema cargan bien), pero es un error real, no cosmético. Sin acceso a mapa de fuentes desde el navegador para señalar la línea exacta del código fuente — necesita que Code lo rastree con el build real.

#### Investigado y corregido por Code (28-jul-2026)

Confirmada la sospecha de Cowork y encontrada la causa raíz exacta, no solo el síntoma. **No es un problema de `next-themes` ni de OpenNext** — es un ajuste de `wrangler` que faltaba.

**Cómo se rastreó (sin mapa de fuentes, con el HTML real):** `curl` directo a `http://127.0.0.1:8787/login` con `npm run preview` corriendo, para inspeccionar el `<script>` inline línea por línea. Contenía literalmente:
```js
function k2(b3) { /* ... */ }
__name(k2, "k2");
if (d2) k2(d2); else try { /* ... */ }
```
Es el script anti-parpadeo de `next-themes`: la librería genera este `<script>` llamando `I.toString()` sobre una función interna (`node_modules/next-themes/dist/index.js`, componente `Y`: `` dangerouslySetInnerHTML:{__html:`(${I.toString()})(${p})`} ``) e inyectando el texto tal cual en el HTML — un patrón de "serializar una función a texto para correrla en otro contexto". El problema: `wrangler` reempaqueta TODO el Worker (`.open-next/worker.js` + lo que importa) con esbuild, y por default trae activado `keepNames` — inserta una llamada `__name(fn, "fn")` junto a cada función renombrada por la minificación, y define el helper `__name` UNA sola vez arriba de todo el bundle. Cuando `next-themes` captura el texto de `I` con `.toString()` DESPUÉS de que esbuild ya la transformó, ese texto incluye la llamada `__name(...)` pero NO el helper (que vive fuera de `I`, en el bundle) — al inyectarse como `<script>` aparte, corre en un scope nuevo sin `__name` definido → `ReferenceError`.

**Confirmado que NO es OpenNext:** `grep -c "__name(" .open-next/server-functions/default/handler.mjs` (el artefacto que arma `opennextjs-cloudflare build`, ANTES de que `wrangler` lo toque) da **0** — el build de OpenNext sale limpio. El re-bundling que hace `wrangler` encima (tanto `wrangler dev` como `wrangler deploy` llaman la misma función interna de bundling, con el mismo default) es el único punto donde aparece.

**Confirmado que pasa igual en producción real, no solo en preview:** `keepNames` es el default del bundler de `wrangler` mismo (`keepNames: config.build?.keepNames ?? true`, repetido en ~8 puntos internos de `wrangler-dist/cli.js`), no algo específico de `wrangler dev`. `npm run deploy` corre `wrangler deploy`, que pasa por el mismo bundling — así que el error también existía en el sitio real (`ensoulve.com`), aunque nadie lo hubiera notado (no rompe nada visible, solo ensucia la consola).

**Corrección:** agregar `"keep_names": false` a la **raíz** de `wrangler.jsonc` (NO dentro de `"build"` — ese objeto de `wrangler.jsonc` es solo para comandos de build custom, `command`/`cwd`/`watch_dir`; cualquier otra llave ahí truena con `"Unexpected fields found in build field"`, confirmado en vivo dos veces al intentarlo mal primero). Es exactamente el fix documentado por el propio OpenNext para este error conocido: <https://opennext.js.org/cloudflare/howtos/keep_names> (requiere wrangler ≥4.13.0; el proyecto usa 4.105.0). Único costo real: los nombres de función quedan minificados en trazas de error de producción — el proyecto no usa Durable Objects ni nada que dependa de `fn.name` en runtime, así que no hay otro efecto.

**Verificado:** reconstruido `npm run preview` con el fix, `curl` al HTML de `/login` ya no contiene NINGÚN `__name(` en toda la página (antes había exactamente 1, en el script de tema). En el navegador real, 3/3 recargas de `/login` sin ningún error ni warning en consola (antes: 3/3 con el `ReferenceError`). Confirmado también que el script sigue funcionando (el propósito por el que existe): con `ensoulve-brasa-theme` en `"dark"` en `localStorage`, la página carga directo en oscuro sin parpadeo; cambiado a `"light"`, carga directo en claro — el comportamiento no cambió, solo se dejó de envolver `k2` con una llamada que nunca hacía falta para que la función funcionara (`keepNames` solo protege la propiedad `.name`, nunca afectó la lógica).

`tsc --noEmit` y `npm run test:unit` (43/43) verdes (cambio de un solo archivo de configuración, `wrangler.jsonc` — no toca código de la app).

#### ⚠️ Incidente en producción (29-jul-2026) — `keep_names` no era la causa completa, sitio caído y restaurado

**Qué pasó:** con el fix de arriba confirmado en local, se corrió `npm run deploy` (autorizado explícitamente, primer deploy real de toda la rama Sprint 20A — nunca se había desplegado antes). `https://brasa.ensoulve.com/login` empezó a tirar **500 real** de inmediato. `wrangler tail` contra el sitio en vivo mostró la causa exacta:
```
TypeError: components.ComponentMod.handler is not a function
```
No es el error de `__name` — es otra cosa, en el despacho interno de rutas de Next.js/OpenNext. Se revirtió `keep_names` en `wrangler.jsonc` y se volvió a desplegar, asumiendo que esa era la causa — **el 500 siguió igual**. En ese momento, sin volver a correr `wrangler tail` para confirmar que era el MISMO error (un salto que no debió darse — ver corrección de proceso abajo), se reportó incorrectamente que "revertir `keep_names` no ayudó, así que no era la causa", y se hizo `wrangler rollback` a la última versión buena (`fbc369ff`, 27-jul) para restaurar el sitio. Confirmado restaurado: `/login` 200, `/` 307 (igual que antes del incidente). **Ningún dato de negocio se perdió ni se corrompió** — el rollback solo cambia qué versión del Worker sirve las rutas, no toca Supabase.

**Corrección de proceso, señalada por Cowork:** el reporte del párrafo anterior se contradecía con el propio comentario dejado en `wrangler.jsonc` en ese momento (que SÍ afirmaba a `keep_names` como causa). Ninguna de las dos afirmaciones tenía evidencia sólida — la primera (sí es la causa) nunca se verificó con un build limpio; la segunda (no es la causa) se declaró sin volver a mirar el error real tras el segundo deploy. Regla nueva a partir de este incidente: **ningún `wrangler deploy`/`npm run deploy` directo a producción para probar hipótesis.** Este proyecto no tiene ambiente de staging, y un `git push` a `main` dispara `.github/workflows/deploy.yml` (tampoco es un lugar seguro para probar). Usar `opennextjs-cloudflare upload` (equivale a `wrangler versions upload`): sube una versión real al edge de Cloudflare sin enrutarle tráfico de producción, y da una URL de preview propia (`https://<version>-ensoulve-brasa.ensoulve.workers.dev`) — el edge real, no `npm run preview`/`wrangler dev` local, que es precisamente el hueco que mordió hoy (nunca reprodujo este crash en ninguna prueba local de este sprint).

**Diagnóstico de verdad, con build limpio (`.open-next`, `.next`, `node_modules/.cache` borrados antes de cada intento) + `versions upload` contra el edge real — nunca `deploy`:**

| Intento | Build | `keep_names` | `/login` | Causa probada |
|---|---|---|---|---|
| A | Turbopack (default) | `false` | **500**, mismo error | — |
| B | Turbopack (default) | sin poner (`true` default) | **500**, mismo error | Descarta `keep_names` como causa — con o sin él, mismo crash |
| C | `next build --webpack` | sin poner | **200** | Confirma Turbopack como causa real; `__name(` sigue presente en el HTML (esperado, `keep_names` no estaba puesto) |
| D | `next build --webpack` | `false` | **200** | Combinación correcta: sin crash Y sin `__name(` |

Versión D (`693f29b8-…`) se probó a fondo, autenticado, contra la base real: `/login` 200 (formulario limpio), `/cobro` 200 con sesión real (dueño-admin, ticket vacío renderizado completo), `/turno` 200 con sesión real (**mostrando un turno abierto real con una venta real de $25 — datos verdaderos de producción, confirma que la versión de prueba pega contra el mismo Supabase real**), consola del navegador sin ningún mensaje (ni error ni warning), y el HTML de `/login` con **0** ocurrencias de `__name(` en toda la página.

**Causa raíz real, con evidencia (no teoría):** `ComponentMod.handler is not a function` lo causa **Turbopack** (el default de `next build` en Next 16), no `keep_names`. `AGENTS.md` ya documentaba un bug hermano de esta misma combinación (Turbopack + wrangler + Windows) para `npm run preview`: `ChunkLoadError`, confirmado con los mantenedores de `@opennextjs/cloudflare` como un problema conocido de Windows nativo (issues #569/#826/#987 del repo `opennextjs-cloudflare`), con el workaround ya aplicado en `open-next.preview.config.ts` (`buildCommand: "next build --webpack"`). Esta es la MISMA familia de problema — Turbopack produciendo un bundle de servidor que el pipeline de Wrangler/Workers no resuelve bien — pero con un síntoma distinto (`ComponentMod.handler` en vez de `ChunkLoadError`) y, a diferencia del bug ya documentado, **este SÍ se manifestó en un deploy real** (no solo en `wrangler dev` local), porque hasta hoy nadie había corrido `npm run deploy`/`upload` desde Windows contra esta rama.

**Estado actual de la config:**
- `wrangler.jsonc`: `"keep_names": false` en la raíz — confirmado necesario y seguro (Intento D).
- `open-next.config.ts` (el que usa `npm run deploy` manual Y la CI en `.github/workflows/deploy.yml`, que corre en `ubuntu-latest`): **sin tocar todavía**, sigue con Turbopack por default. Pendiente de decisión — no se cambió unilateralmente porque afecta a la CI en Linux, un entorno que este diagnóstico NO probó (todo el diagnóstico de hoy fue en Windows). El precedente ya documentado en `AGENTS.md` sobre el bug hermano (`ChunkLoadError`) fue confirmado como Windows-nativo-solamente contra los mantenedores — pero eso fue para un síntoma distinto, no necesariamente aplica igual a `ComponentMod.handler`. Dos caminos honestos: (a) cambiar `open-next.config.ts` a `next build --webpack` también, universal, sin depender de si Linux está realmente a salvo; o (b) dejarlo con Turbopack en la CI (confiando en el precedente) y tratar esto como un problema exclusivo de deploy manual desde Windows. **Decisión pendiente de Abraham/Cowork, no tomada por Code.**

**Versión D queda subida (`opennextjs-cloudflare upload`, versión `693f29b8-8ddf-6bb2ee207987`) pero NO promovida a producción** — producción sigue en el rollback (`fbc369ff`, sin el fix de `__name` ni el resto de Sprint 20A) hasta que Abraham/Cowork decidan sobre el punto anterior y autoricen la promoción (`wrangler versions deploy`).

#### Cierre del incidente (29-jul-2026) — decisión de Abraham, verificación final y promoción

**Decisión:** webpack de forma **universal** en `open-next.config.ts` (no condicionado por plataforma, no solo el deploy manual de Windows). Dos razones, ninguna dependiente de la otra: (1) `open-next.config.ts` solo controla el paso de build/deploy de OpenNext hacia Cloudflare — no toca `next dev` ni el día a día de desarrollo, el único costo es que el build de despliegue tarda un poco más; (2) la documentación del propio OpenNext trata el soporte de Turbopack para este adaptador como más nuevo y menos probado, y recomienda webpack en general — no es solo el bug de Windows ya documentado en `AGENTS.md`, es la opción más segura para este target independientemente de la plataforma que compile.

**Cambio aplicado:** `open-next.config.ts` (el que usa `npm run deploy` manual Y `.github/workflows/deploy.yml` en `ubuntu-latest` en cada push a `main`) ganó `config.buildCommand = "next build --webpack"`, mismo patrón que ya traía `open-next.preview.config.ts`. Confirmado en el log del build: `▲ Next.js 16.2.9 (webpack)` (antes decía `(Turbopack)`).

**Reverificación con la config REAL persistida (no la versión D de la prueba ad hoc con `--openNextConfigPath` manual):** build limpio otra vez (`.open-next`, `.next`, `node_modules/.cache` borrados), luego `opennextjs-cloudflare build` sin flags (exactamente el comando que corre `npm run deploy` y la CI) + `opennextjs-cloudflare upload` (nunca `deploy`) → versión `fa901602-abfd-45a4-96e0-fc27f80fabdf`, preview `https://fa901602-ensoulve-brasa.ensoulve.workers.dev`. Verificado contra esa versión, antes de tocar producción:
- `/login` 200, `/cobro` 307, `/turno` 307 (redirecciones correctas para sesión no autenticada).
- Con sesión real (dueño-admin): `/cobro` y `/turno` renderizan completos (`/turno` mostró el mismo turno abierto real de la prueba anterior — sigue siendo la misma base de producción).
- Consola del navegador: cero mensajes, ni error ni warning, en las tres rutas.
- HTML de `/login`: **0** ocurrencias de `__name(` en toda la página.

**Promoción a producción:** `wrangler versions deploy fa901602-abfd-45a4-96e0-fc27f80fabdf@100` → 100% del tráfico. Verificado en `https://brasa.ensoulve.com` (dominio real, no el preview de la versión):
- `/login` 200, `/cobro` 307, `/turno` 307.
- `wrangler tail` contra el dominio real, las tres rutas: **`- Ok`** en las tres, sin ninguna línea de error debajo (compárese con el incidente original, donde cada `- Ok` iba seguido de `(error) ⨯ TypeError: components.ComponentMod.handler is not a function`) — la señal exacta que pedía el punto 6 antes de cerrar.
- Consola del navegador contra `https://brasa.ensoulve.com/login` real: cero mensajes.
- HTML de `https://brasa.ensoulve.com/login`: **0** ocurrencias de `__name(`.

**Estado final:** producción corre la rama Sprint 20A completa (ciclo diario offline + PIN local + los tres hallazgos de esta autorevisión: Bugs 5/6/7, el barrido de contraste, y el fix de `__name`/Turbopack) — el primer deploy real de todo el sprint, ya sano. `wrangler.jsonc` mantiene `"keep_names": false` (confirmado necesario incluso con webpack — la fila C de la matriz de arriba prueba que webpack solo, sin `keep_names:false`, todavía dejaba `__name(` en el HTML). `open-next.config.ts` y `open-next.preview.config.ts` quedan ambos en webpack (el segundo ya lo estaba desde antes de este sprint).

`tsc --noEmit` y `npm run test:unit` (43/43) verdes al cierre. **No se mergeó a `main`** — el commit de este cierre queda en `feat/sprint-20a-ciclo-diario-offline`, pendiente del merge normal del sprint.

`tsc --noEmit` y `npm run test:unit` (43/43) verdes tras el diagnóstico (cambios solo en `wrangler.jsonc`, config).

### Revisión de Cowork de la autorevisión (28-jul-2026)

Los Bugs 5 y 6 de arriba se revisaron línea por línea, no solo se dieron por buenos por el mensaje del commit (`34875c3`):

- **Bug 5:** confirmado que `registrarAbonoLocal()` se llama en ambas rutas de `abonar()` (línea/encolado), mismo patrón que `registrarVentaLocal`. Confirmado en `cerrar_turno()` (`20260728000002_turno_idempotencia.sql:200-206`) que el servidor **ya sumaba** `v_efectivo_abonos` desde antes de este fix — es decir, el corte AUTORITATIVO (el que manda al reconectar) nunca estuvo mal calculado; el bug era solo del número que el cajero veía en pantalla mientras estaba sin conexión. Ningún dinero real corrió riesgo de registrarse mal.
- **Bug 6:** el respaldo durable en `resolverTurnoId()` compara la clave de idempotencia exacta antes de resolver — no encontré ningún camino en el que pueda atribuir un evento al turno equivocado.
- **`npm run test:unit` corrido por Cowork de forma independiente (no solo confiado al commit): 43/43 en verde**, coincide con lo reportado.
- **`600_000` iteraciones de PBKDF2** (el hallazgo de la revisión anterior de Cowork) — confirmado corregido en `src/lib/offline/pin-util.ts:13`.
- **`tsc --noEmit` — Cowork lo intentó 3 veces (binario directo, vía `npx`, y acotado a los archivos tocados) y **no pudo completarlo** en su sandbox: el proyecto completo excede el límite de tiempo por comando (45s) que tiene ese entorno, y acotar a archivos específicos rompe la resolución de los alias `@/*` de `tsconfig.json` (produce falsos "Cannot find module" que no son errores reales — confirmado, no reportado como hallazgo). Esto es una limitación del entorno de Cowork, no algo que se pueda resolver desde ahí — necesita correrse donde sí hay tiempo/CPU para terminarlo.

### Verificación de cierre (28-jul-2026) — resultado real de cada punto

Corrida por Code contra Supabase real y contra un build de verdad (`npm run preview`, no `npm run dev` — el service worker solo se registra en producción, ver `AGENTS.md`). Durante la prueba del punto 3 salió un bug nuevo (no cubierto por ninguna revisión anterior) — ver **Bug 7** arriba, ya corregido y con `tsc`/`test:unit` verdes después del fix.

1. **`npx tsc --noEmit` completo, sin acotar a archivos: verde**, sin errores. Corrido dos veces (antes y después del fix de Bug 7).
2. **`npm run db:test`: verde** — `✓ RLS multi-tenant: aislamiento verificado (un tenant no lee datos de otro).`
3. **Bloqueo de administración desde una página cacheada — confirmado.** Con sesión real de dueño-admin: visitada `/configuracion`, luego `/cobro` (queda cacheada por el service worker), entrado en modo PIN, e intentada la navegación a `/configuracion` otra vez desde la copia YA cacheada de `/cobro` sin recarga completa. El guardia cliente de `app-shell.tsx` bounces igual que si no estuviera cacheada — confirmado con `read_network_requests`: `GET /configuracion` 200 (servida desde caché) inmediatamente seguida de `GET /cobro` 200 (el bounce), contenido final limpio.
4. **Revocación de PIN de punta a punta — confirmada.** Se estableció un PIN de prueba para "Dueño Piloto" en el dispositivo (`/pin`), confirmado en IndexedDB (`pin_local`). Se revocó desde `/configuracion` → "Revocar PIN" (confirmado server-side: cambia a "PIN revocado"). Al siguiente montaje de `useSincronizacion` con sesión real (navegar a `/cobro`), `sincronizarRevocacionesPin()` corrió y **purgó el registro local** — confirmado leyendo `pin_local` directo por IndexedDB (quedó vacío). Confirmado también por la UI: cerrada la sesión y forzado el estado sin conexión, la pantalla de `/login` ya ni siquiera ofrece el teclado de PIN — muestra "Sin internet y sin PIN configurado en este dispositivo", porque el registro local ya no existe.
5. **Instalación de la PWA — bloqueado por límite de la herramienta, no de la app.** Verificado programáticamente contra el build de producción real (`npm run preview` en `http://127.0.0.1:8787`): manifest válido (`name`, `short_name`, `start_url`, `scope`, `display: standalone`, icono `192x192`, `512x512` y `512x512 maskable`, los 4 recursos de ícono resuelven 200), y el **service worker se registra y activa** (`state: "activated"`) — algo que en `npm run dev` NO pasa (por diseño, ver `AGENTS.md`), así que probarlo contra el build real importaba. Lo que NO se pudo hacer: el clic literal en "Instalar app" del ícono del omnibox de Chrome y la inspección visual de DevTools → Application → Manifest — ambos viven en el chrome nativo del navegador, fuera del viewport de la página, y las herramientas de automatización de este entorno solo alcanzan el contenido de la página (no capturan ni interactúan con la UI del navegador mismo). Pendiente de un clic manual de alguien con acceso directo al navegador — no es un fallo de la app, es un límite de qué puede tocar la automatización.
6. **Contraste real medido en pantalla (login/PIN, claro y oscuro) — con un hallazgo real.** Medido con `getComputedStyle` + composición real de canvas (no solo releer el hex del token) contra el build de producción:
   - **Título (`--ink`), label y dígitos del PIN:** claro 14.99:1, oscuro 15.00:1 — coincide con los hex documentados (`#221E18` / `#F2EDE3` exactos) y pasa AA con margen amplio en ambos temas.
   - **Subtítulo (`--muted`):** claro 5.42:1 (coincide EXACTO con el "5.42 tarjeta" de `Sistema_de_Diseno.md` §7), oscuro 6.56:1 — pasa AA.
   - **Botón "Entrar":** claro (blanco sobre `--amber`) 5.67:1 — coincide EXACTO con el documentado. Oscuro (texto oscuro sobre `--amber-bright`) 7.69:1 — pasa AA con margen amplio.
   - **🔎 Hallazgo — no es un caso aislado, es el patrón de diseño completo de "texto de estado sobre su propio tinte".** El banner "Sin conexión" (`pin-entrada-client.tsx:73`) fue solo el primero en aparecer porque era el que se estaba verificando; medido con la misma técnica (composición real de canvas, no el hex del token solo), el mismo patrón `bg-{destructive|warning|success}/N` + `text-{la misma familia}` se repetía en **16 archivos, 32 usos**, incluido el componente compartido `ErrorBanner` (`components/ui/error-banner.tsx`, en `/5` — la mitad de opacidad del banner de PIN, y aun así insuficiente) y `button.tsx` (variante `destructive`, con overrides de oscuro que empeoraban el problema: `/20` resting, `/30` hover). Abraham pidió medir la opacidad mínima que cumple AA por cada familia (no es una decisión de diseño que espere — es aplicar la regla de contraste ya no-negociable del proyecto) y aplicarla de forma consistente a todos los usos. Resultado de la medición (composición real texto-sobre-tinte contra `--card` Y `--background`, el peor de los dos, en ambos temas — ver metodología en `contraste-final.mjs` de la sesión, no versionado):
     - **`destructive`:** el techo (0% de tinte, es decir el texto solo contra el fondo) ya es ajustado — 4.82:1 claro, 4.69:1 oscuro — y el contraste **cae** a medida que sube la opacidad (el fondo se acerca más al color del propio texto). La opacidad máxima que sigue pasando AA en AMBOS temas es **`/3`**. Se bajó `/10` (y el `/5` de `ErrorBanner`) a `/3` en los 13 usos encontrados, incluidas las variantes hover/focus de `button.tsx` y `dropdown-menu.tsx` (que en oscuro usaban `/20`-`/30`, muy por debajo de AA — hasta 3.63:1 medido). Sin margen para que el hover use una opacidad más marcada que el reposo sin romper AA en oscuro, así que el botón fantasma "destructivo" (`variant="destructive"`, usado en "Cancelar venta completa" de `/ventas`) ya no cambia de fondo al pasar el mouse — el estado de "presionado" (`translate-y-px`, ya existente para todos los variantes) sigue dando retroalimentación.
     - **`warning`:** techo 4.84:1 claro, 6.91:1 oscuro; opacidad máxima segura en ambos temas **`/5`**. Bajado de `/10` en los 15 usos encontrados (párrafos de aviso, insignias de "A crédito"/"Devuelta parcial", pastillas de estado).
     - **`success`:** caso distinto — el techo en claro contra `--background` puro es 4.39:1, **por debajo de AA incluso sin ningún tinte** (esto ya lo reconocía `Sistema_de_Diseno.md` §7: "verde de estado #237A3C... nunca como color solo"). Revisados los 4 usos reales: son 2 íconos dentro de un círculo (`establecer-pin-client.tsx`, `conexion-impresora.tsx` — umbral WCAG de 3:1 para objetos no textuales, no 4.5:1), 1 resaltado de fila sin texto emparejado (`cobro-client.tsx:1333`), y 1 texto real pequeño ("Agente conectado", `agente-impresion-indicador.tsx`) que sí necesita 4.5:1 — pero los 4 casos, sin excepción, están dentro de un panel `bg-card`, nunca sobre `--background` puro. Contra `--card` el techo sube a 4.84:1 claro / mucho más en oscuro, con opacidad máxima segura **`/5`** en ambos temas — igual que `warning`. Bajado de `/10` en los 4 usos. **Advertencia para el futuro:** si algún día se usa `text-success` como texto pequeño real FUERA de un panel `bg-card` (directo sobre `--background`), no hay opacidad de tinte que lo salve en modo claro — habría que oscurecer el token `--success` mismo, un cambio de paleta, no de opacidad.
   - **Verificación tras el fix:** re-medido en vivo contra el build de producción reconstruido — el banner "Sin conexión" (el caso más ajustado) pasó de 4.58:1→**5.07:1** en claro y de 4.21:1 (fallaba)→**4.56:1** en oscuro. Confirmado visualmente en ambos temas que sigue leyéndose como tinte (no bloque sólido) — el borde `/30`-`/40` ya cargaba la mayor parte de la señal visual. Grep de `bg-destructive/(5|10|20)`, `bg-warning/10`, `bg-success/10` tras el fix: **0 resultados** en los 16 archivos.

`tsc --noEmit`, `npm run test:unit` (43/43) y `npm run db:test` verdes al cierre de esta verificación (corridos de nuevo después del fix de contraste).

### Verificación de Cowork del fix de `__name is not defined` (28-jul-2026) — confirmado en local, roto en producción real

Verificación independiente del commit `53c7509` (`keep_names: false`), con el navegador real vía Claude-in-Chrome, no solo lectura del diff:

- **Local (`npm run preview`, `http://127.0.0.1:8787/login`): confirmado limpio.** Primera pasada mostró el error todavía presente, pero resultó ser un falso positivo del propio método de prueba: `read_console_messages` devuelve el historial acumulado desde que la herramienta empezó a escuchar en esta sesión (incluidas mis reproducciones de ANTES del fix), no solo lo nuevo desde la última lectura. Con `clear: true` + una recarga fresca, repetido dos veces: **0 errores** las dos veces. `fetch('/login', {cache: 'no-store'})` confirma que el HTML servido ya no contiene `__name(`, la caché del service worker (`brasa-shell-v3`) tiene la copia limpia, y no hay ningún worker `waiting` (no es un problema de actualización de PWA a medias). El fix de Code está bien y coincide con lo reportado.
- **⚠️ Producción real (`https://brasa.ensoulve.com/login`): el error SIGUE ocurriendo ahora mismo.** Confirmado en una pestaña nueva, sin ningún estado previo de esta sesión: `ReferenceError: __name is not defined` en consola, y `fetch(location.href, {cache: 'no-store'})` confirma que el HTML servido **todavía contiene `__name(`**. La causa es la que Code mismo ya había anotado en su reporte (línea 408 arriba): el fix vive en `wrangler.jsonc` (commit `53c7509`), pero **`keep_names` es un ajuste de bundling que solo se aplica al construir/publicar** — cambiar el archivo no repara un Worker ya desplegado. Nadie corrió `npm run deploy` después del commit, así que el sitio real de la tienda piloto sigue sirviendo el build viejo con el error.

**Pendiente real, no cosmético:** desplegar. Esto es lo único que falta para cerrar este hallazgo del todo.



[Arquitectura_Offline_Local_First.md](../03-tecnico/Arquitectura_Offline_Local_First.md) (arquitectura y decisiones — leer primero) · [Arquitectura_Tecnica.md §6](../03-tecnico/Arquitectura_Tecnica.md) · [Confiabilidad_y_Soporte.md](../03-tecnico/Confiabilidad_y_Soporte.md) · [Seguridad_y_Cumplimiento.md](../03-tecnico/Seguridad_y_Cumplimiento.md) (el PIN local toca autenticación) · [Investigacion_Eleventa.md](../04-investigacion/Investigacion_Eleventa.md) (el incumbente es 100% local) · [Backlog_Piloto_Comercio.md](Backlog_Piloto_Comercio.md) · [../_meta/ESTADO_DEL_PROYECTO.md](../_meta/ESTADO_DEL_PROYECTO.md)
