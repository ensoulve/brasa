# Sprint 9 — Niveles de precio (mayoreo y más) 🛒

*Plan de construcción para Claude Code. Planeación: 7 de julio de 2026 (Cowork).*
**Estado:** ✅ **9A y 9B en `main`** (11-jul-2026; 9B = auto por cantidad, sin migración, [PR #32](https://github.com/ensoulve/brasa/pull/32) desplegado). Pendiente: revisión física de Abraham. Detalle en [ESTADO_DEL_PROYECTO.md](../_meta/ESTADO_DEL_PROYECTO.md).
**Dividido en dos partes** (decisión de Abraham, 7-jul) para desarrollarlo y revisarlo con calma: **9A** (base + niveles + forzar por botón, aquí vive todo el candado del dinero) y **9B** (automático por cantidad, sin migración, puro frontend).

> ✅ **RESUELTO (9-jul → prosa reconciliada 11-jul):** el mecanismo de "forzar nivel" es un **control por renglón (botón/pastilla), NO F11** — Abraham eliminó todas las F-keys ([Mapa_de_Teclas_Decisiones.md](../02-producto/Mapa_de_Teclas_Decisiones.md)); **así se construyó 9A** (operable por Tab+Enter y por toque). Los únicos "F11" que quedan en este documento describen a **Eleventa** (el POS original, que sí usa esa tecla), no a nuestro mecanismo.

> **Meta del sprint:** vender con **varios precios por producto** (menudeo, medio mayoreo, mayoreo, los que el dueño quiera), que el cajero puede **forzar con un botón por renglón** (9A) y que **bajan solos al llegar a una cantidad** (por saco, por caja) (9B). Es la 2ª de las 3 cosas paridad-crítico ([Investigacion_Eleventa §9](../04-investigacion/Investigacion_Eleventa.md)): teclado (Sprint 8) → **precios/mayoreo (este)** → devoluciones (Sprint 10).

---

## 0. Filosofía: partimos de Eleventa, no la copiamos

**Decisión de Abraham (7-jul-2026):** el producto **parte** de Eleventa, no busca ser idéntico. **Donde a Eleventa le falta algo que su propia gente exige, nosotros sí lo tenemos.** El mayoreo es el primer caso claro.

Qué hace Eleventa hoy (re-investigado en su doc oficial, 7-jul): **un solo** segundo precio ("Precio al mayoreo"), activado **solo a mano con F11**, **sin umbral automático por cantidad**. Y qué le exige su gente desde hace años y no tiene:
- **Varios niveles de precio** (menudeo / medio mayoreo / mayoreo / especial) — de las peticiones más votadas en su foro público.
- **Que baje solo por cantidad** — el flujo natural de abarrotes y forrajes ("por caja", "por saco") que hoy obliga al cajero a acordarse de apretar F11.

**Por eso el Sprint 9 construye las dos cosas**, repartidas así:
- **9A:** N niveles de precio por producto, **definibles por el dueño** (nombre y precio), que el cajero **fuerza con un botón por renglón** (que cicla, sin F-keys). Ya supera a Eleventa (multi-nivel) y es entregable/revisable por sí solo.
- **9B:** cada nivel puede tener una **cantidad-umbral**: al alcanzarla, el precio se aplica **solo**. El botón por renglón sigue para forzar a mano.

Aplica a **cualquier producto, incluido peso/granel** (el umbral se expresa en piezas o kg según el producto — clave para los forrajes del papá, "desde 1 saco / 20 kg").

> Fuentes: [Descuentos y precios de mayoreo — eleventa.com](https://eleventa.com/aprender/descuentos-precio-mayoreo) · [Foro Eleventa: "Manejar más niveles de precio"](https://puntodeventa.uservoice.com/forums/13335-sugerencias-para-eleventa-punto-de-venta/suggestions/296969-manejar-mas-niveles-de-precio-menudeo-medio-mayo). Resumen en [Investigacion_Eleventa §9](../04-investigacion/Investigacion_Eleventa.md).

**Fuera de alcance (ambas partes):** descuentos ad-hoc por % o monto (`CTRL+D` de Eleventa, no crítico), descuento a toda la venta, e integración de báscula física. Se planean aparte si el papá los pide operando.

---

## 1. Dependencia y secuencia

- **9A depende del Sprint 8 (teclado), ya en `main`.** El control de nivel es un **botón por renglón** (no una F-key); reusa el andamiaje del carrito del Sprint 8 en `cobro-client.tsx` (renglones navegables por ↑/↓, el concepto de "renglón activo") — el botón de nivel vive en cada renglón, alcanzable por Tab.
- **9B depende de 9A** (usa la tabla y el `crear_venta` que 9A entrega; **no** lleva migración propia — la columna del umbral ya nace en 9A).
- **Ramas:** `feat/niveles-precio-9a` **desde `main` tras el merge del Sprint 8**; `feat/niveles-precio-9b` **desde `main` tras el merge de 9A**. No en paralelo, para no reconciliar el mismo `switch` de teclas ni el mismo `crear_venta` dos veces.
- **Sin F-keys** (decisión final, ver [Mapa_de_Teclas_Decisiones.md](../02-producto/Mapa_de_Teclas_Decisiones.md)): el nivel se cambia con el **botón por renglón** (Tab+Enter o toque), no con una tecla de función. El teclado universal (Enter, Esc, ↑↓, Supr, "?") no se toca.

---

## 2. Modelo de datos (se entrega COMPLETO en 9A)

Una sola migración, en 9A: `supabase/migrations/<siguiente-número>_niveles_precio.sql` (correlativo disponible al construir; hoy el último es `20260707000004`). **9B no lleva migración.**

### 2.1 El precio "normal" NO se mueve
El precio base sigue en **`producto.precio`** (nivel implícito "Normal / menudeo"). Así no migramos datos existentes ni tocamos la lógica de precio ya probada. Los **niveles adicionales** viven en la tabla nueva.

### 2.2 Tabla `precio_nivel`
```sql
create table if not exists public.precio_nivel (
  id              uuid        primary key default gen_random_uuid(),
  tenant_id       uuid        not null references public.tenant(id) on delete cascade,
  producto_id     uuid        not null references public.producto(id) on delete cascade,
  nombre          text        not null,              -- "medio mayoreo", "mayoreo"…
  precio          integer     not null,              -- centavos; > 0
  cantidad_minima numeric(12,3),                     -- NULL = solo manual (botón); > 0 = umbral automático (lo USA 9B)
  orden           smallint    not null default 0,    -- orden de despliegue / ciclo del botón de nivel
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  constraint precio_nivel_precio_pos check (precio > 0),
  constraint precio_nivel_cantidad_pos check (cantidad_minima is null or cantidad_minima > 0)
);

create index if not exists idx_precio_nivel_producto on public.precio_nivel (tenant_id, producto_id);
alter table public.precio_nivel
  add constraint uc_precio_nivel_nombre unique (tenant_id, producto_id, nombre);

create or replace trigger trg_precio_nivel_updated
  before update on public.precio_nivel
  for each row execute function public.set_updated_at();
```
> **`cantidad_minima` nace en 9A aunque el cobro no la use hasta 9B.** Es forward-compatible: mantiene la migración única y hace de 9B un cambio **sin base de datos** (menos riesgo).

**Es catálogo, no libro financiero.** Igual que `producto.precio` (AGENTS.md, candado de escritura): **NO** va bajo `SECURITY DEFINER`. Se edita directo por PostgREST con **RLS por tenant**, y `venta_linea` congela el precio realmente cobrado, así que un nivel mal configurado se corrige reescribiéndolo sin falsear historia. A diferencia de `producto` (borrado lógico), aquí **sí** se permite `DELETE` (el dueño quita un nivel que ya no usa).
```sql
alter table public.precio_nivel enable row level security;
grant select, insert, update, delete on public.precio_nivel to authenticated;

drop policy if exists precio_nivel_rw on public.precio_nivel;
create policy precio_nivel_rw on public.precio_nivel
  for all to authenticated
  using  (tenant_id = public.current_tenant_id())
  with check (tenant_id = public.current_tenant_id());
```
> ⚠️ **Default ACL (lección Sprint 5):** el proyecto abre escritura por default en tablas nuevas. Aquí lo queremos (catálogo editable), pero el aislamiento **debe** venir de la policy por tenant. Prueba obligatoria en `rls_isolation.sql`: un tenant NO ve/edita niveles de otro.

### 2.3 `venta_linea.nivel_precio` (rastro para ticket y reportes)
```sql
alter table public.venta_linea
  add column if not exists nivel_precio text not null default 'normal';  -- snapshot del nombre del nivel aplicado
```
El dinero ya queda en `precio_unitario`/`importe`. `nivel_precio` es un **snapshot barato del nombre** (o `'normal'`) para imprimir el nivel en el ticket y para que Reportes conteste "¿cuánto vendí en cada nivel?". Filas viejas = `'normal'`. No cambia el candado de `venta_linea`.

---

# PARTE 9A — Niveles de precio + mayoreo manual (botón por renglón)

**Qué entrega:** el dueño define varios precios con nombre por producto; el cajero los fuerza con un **botón por renglón** (que cicla Normal → niveles → Normal, Tab+Enter o toque, sin F-keys); todo el camino del dinero cerrado y probado. **Ya supera a Eleventa** (multi-nivel). Sin auto por cantidad todavía. **✅ Construido y en `main` (11-jul-2026).**

## 3A. `crear_venta()` — el candado del dinero

**No cambia la firma** (7 args). La elección de nivel viaja **dentro de cada objeto de `_lineas`** como `nivel_id` (uuid del nivel forzado, o ausente/null = precio normal). `create or replace` **sin `drop`**. Partir de la versión vigente (`20260707000003_reportes_ganancia_honesta.sql`).

**Contrato de línea:** `{ producto_id, cantidad, nivel_id? }`.
- `nivel_id` **null/ausente** → cobra `producto.precio`, `nivel_precio = 'normal'`.
- `nivel_id` **presente** → busca ese nivel en `precio_nivel` para `(tenant, producto)`; si no existe → **truena**; si existe → cobra **su `precio` actual** (recalculado del catálogo, jamás del cliente) y snapshot `nivel_precio = nivel.nombre`.

Cambios **dentro del loop de líneas**, solo ahí:
```sql
-- nuevas variables: v_nivel_id uuid; v_precio_aplicado integer; v_nivel_nombre text; v_nivel public.precio_nivel%rowtype;
v_nivel_id := nullif(v_linea ->> 'nivel_id', '')::uuid;

if v_nivel_id is null then
  v_precio_aplicado := v_producto.precio;
  v_nivel_nombre    := 'normal';
else
  select * into v_nivel
    from public.precio_nivel
   where id = v_nivel_id and producto_id = v_producto.id and tenant_id = v_tenant_id;
  if not found then
    raise exception 'Nivel de precio inválido para "%".', v_producto.nombre;
  end if;
  v_precio_aplicado := v_nivel.precio;
  v_nivel_nombre    := v_nivel.nombre;
end if;

-- ... validación de cantidad unidad/peso IDÉNTICA a hoy ...

v_importe := round(v_precio_aplicado * v_cantidad);   -- usa el precio del nivel aplicado
v_subtotal := v_subtotal + v_importe;

insert into public.venta_linea
  (venta_id, tenant_id, producto_id, nombre, precio_unitario, costo_unitario,
   cantidad, importe, nivel_precio, created_at)
values
  (v_venta_id, v_tenant_id, v_producto.id, v_producto.nombre,
   v_precio_aplicado, v_producto.costo, v_cantidad, v_importe, v_nivel_nombre, v_creado_en);
```

**Por qué mantiene el candado (no negociable):**
- El cliente manda un **`nivel_id`, jamás un precio**. El servidor cobra el `precio` que ese nivel tiene **en el catálogo ahora** — misma filosofía con la que ya recalcula `producto.precio`.
- `nivel_id` de otro producto o inexistente → **truena** (no cae silenciosamente al normal).
- `costo_unitario` se congela igual → la **ganancia honesta de Reportes** sigue correcta: `ganancia = importe(al nivel) − costo·cantidad`.
- **La cantidad-umbral NO es regla de seguridad**, es sugerencia de UX (9B). Como forzar a mano permite cualquier nivel con cualquier cantidad (igual que Eleventa con su F11), no existe el invariante "mayoreo exige N piezas". Por eso el servidor **no valida umbral**: solo cobra el nivel que se le indica. La auto-selección (9B) resuelve a un `nivel_id` explícito **en el cliente antes de enviar**. Esto mantiene `crear_venta` mínimo y el candado nítido.

`grant execute` se re-emite igual (misma firma).

## 4A. Frontend de 9A

### 4A.1 Catálogo — editor de niveles (sin umbral todavía)
Archivos: `agregar-form.tsx`, `catalogo-client.tsx`, actions del catálogo, `src/lib/types.ts`.
- **Tipos:** `PrecioNivel { id, nombre, precio, cantidad_minima: number|null, orden }`; `Producto` gana `niveles: PrecioNivel[]` (embebido vía PostgREST: `producto` select con `precio_nivel(...)`). Precio "normal" sigue en `Producto.precio`.
- **Editor de niveles** (alta y edición del producto): mini-lista para **agregar/editar/quitar** niveles, cada uno con **nombre** y **precio**. *(El campo **cantidad mínima** se agrega en 9B, junto con su comportamiento — no mostrar un campo que aún no hace nada.)*
- **Guarda de UX (no bloquea):** avisar si un nivel cuesta **más** que el precio normal.
- **Tabla del catálogo:** indicador compacto por fila (ej. "Normal $20 · +2 niveles"); el detalle se edita al abrir el producto. No una columna por nivel.
- **Acciones servidor:** CRUD de `precio_nivel` scoped por tenant (RLS aísla); validar `precio>0` en la action.
- **Rol:** consistente con `precio` (editable por cajero y dueño-admin; restricción por campo **diferida**, AGENTS.md). **Anotar que definir niveles es candidato a "solo dueño-admin"** en el pase de roles.

### 4A.2 Cobro — forzar nivel con un control por renglón (SIN F-keys)
Archivo: `cobro-client.tsx`.
- **Estado por línea:** `CarritoLinea` gana `nivelForzado: string | null` (`null` = Normal; `string` = id de nivel). *(En 9A no hay "auto"; el resting state es Normal.)*
- **Precio de la línea y total:** usan el precio del `nivelForzado` (o `producto.precio` si es Normal).
- **Control de nivel por renglón (EL MECANISMO — decisión de Abraham 9-jul, NO F-keys):** cada renglón del carrito muestra un **botón/pastilla con el nivel actual** ("Normal", "Mayoreo"…). Al activarlo **cicla** `Normal → nivel₁ → … → nivelₙ → Normal` por `orden` — los niveles **primero** (no Normal), para que el primer toque caiga directo en el primer nivel (= "mayoreo" en el caso de un solo nivel, un solo golpe). El dueño ordena por `orden` (menudeo→mayoreo). **Operable por teclado y por toque:** es un `<button>` real — alcanzable por **Tab** y activable con **Enter/Espacio** (comportamiento nativo, ≥44×44px para tablet). Si el producto no tiene niveles, el control **no aparece** (o deshabilitado con aviso corto). **Nada de F11 ni ninguna F-key** (ver [Mapa_de_Teclas_Decisiones.md](../02-producto/Mapa_de_Teclas_Decisiones.md)).
- **Indicador visual:** renglón que no es Normal resaltado (token `--color-warning`, el amarillo de stock bajo — guiño a Eleventa) con la **etiqueta del nivel** en el propio botón (ej. `Mayoreo`). Contraste AA en claro/oscuro.
- **Envío a la action:** `LineaCarritoInput` gana `nivel_id?: string | null` = `nivelForzado`. Default del RPC (`null` → Normal) cubre ventas viejas y offline.

### 4A.3 Ticket (pantalla **y** papel)
- `LineaTicket` gana `nivel?: string`; recibo en pantalla y `construirTicket` muestran el nivel en las líneas que **no** son Normal.
- **Papel físico (agente Go) — DECIDIDO: sí se imprime, minimal.** Marcar **solo las líneas que no son Normal** con un sufijo/etiqueta corta del nombre del nivel (ej. `Mayoreo`), no una columna nueva — el térmico de 58 mm es angosto. Da transparencia al cliente de mayoreo y **evita disputas** ("no me diste mi precio"), a costo bajo (mismo patrón que el sufijo "kg" de venta por peso). Añadir el nombre del nivel al JSON del ticket + renderizarlo en el agente. **Nota operativa:** esto obliga a **recompilar/reinstalar el agente Go** (un solo `.exe`); coordinar con la prueba física pendiente. El precio impreso ya era correcto (sale del importe) — esto solo agrega el nombre del nivel.

### 4A.4 Offline
El `nivel_id` viaja como campo más del objeto de línea serializado a IndexedDB. **Verificar** que la cola no filtre `nivel_id`. Venta con nivel cobrada offline → sincroniza con `nivel_id` intacto; el servidor lo revalida al subir.

## 5A. Verificación de 9A
> AGENTS.md: **el dinero se prueba con aserciones SQL, no con capturas.** ≤5 capturas.

**`rls_isolation.sql` (obligatorias):**
- ✅ Aislamiento por tenant de `precio_nivel` (no lee/escribe niveles de otro).
- ✅ Nivel forzado cobra su precio: `precio_unitario == nivel.precio`, `importe == round(nivel.precio·cantidad)`, `nivel_precio == nivel.nombre`, cuadra.
- ✅ Sin `nivel_id` → Normal: `precio_unitario == producto.precio`, `nivel_precio == 'normal'`.
- ✅ `nivel_id` inválido/ajeno **truena**.
- ✅ El cliente no impone precio (importe/total falso no altera el cobro).
- ✅ Peso + nivel cuadra con redondeo a 3 decimales.
- ✅ Ticket mixto (una línea Normal + una nivel) cuadra, cada `nivel_precio` correcto.
- ✅ Ganancia honesta: `costo_unitario` se congela igual con nivel que sin nivel.

**Camino feliz (una vez, base real):** crear 2 niveles a un producto en `/catalogo` → en `/cobro` agregarlo → el **botón de nivel del renglón** (Tab+Enter o clic) cicla y baja el precio, renglón amarillo con el nombre del nivel → agregar un producto Normal → cobrar efectivo → corte/ticket reflejan niveles. ≤5 capturas. Claro/oscuro y responsive por diseño (leer el componente).

**Cierre:** `tsc` / `next build` / `npm run db:test` verdes una vez.

## DoD 9A
- [x] Migración completa (`precio_nivel` con RLS/CHECKs/unique/DELETE + `cantidad_minima` presente + `venta_linea.nivel_precio`) + prueba de aislamiento. → `20260709000001_niveles_precio.sql`
- [x] `crear_venta` cobra el precio del nivel **recalculado del catálogo**, congela precio aplicado + snapshot `nivel_precio`, costo sin cambio, `nivel_id` inválido truena. → 8 aserciones §5A en `rls_isolation.sql`, todas verdes.
- [x] Catálogo: alta/edición/borrado de niveles (nombre, precio) + indicador + advertencia suave. → `niveles-editor.tsx` + actions CRUD por tenant.
- [x] Cobro: **botón por renglón** fuerza/cicla el nivel (Tab+Enter, sin mouse) + tocable en tablet + etiqueta/resaltado; total correcto; no rompe el Sprint 8 ni el táctil.
- [x] Ticket muestra el nivel en pantalla **y en papel** (agente Go, solo líneas no-Normal, minimal). → código listo + 2 tests Go. **Falta reinstalar el agente `.exe` en la tienda** (paso físico, con la prueba de Abraham).
- [x] Offline: venta con nivel sincroniza con `nivel_id` intacto. → `nivel_id` viaja dentro de `LineaCarritoInput` en la cola; el servidor revalida al subir.
- [x] Pruebas SQL en verde; camino feliz verificado; `tsc`/`build`/`db:test` verdes. → camino feliz en navegador: folio C1-000043, total $180 al nivel Mayoreo.
- [ ] Revisado por Abraham en pantalla real. *(pendiente)*

## Desglose 9A (historias, en orden)
1. **Datos + candado:** migración + `crear_venta` por `nivel_id` + pruebas SQL. *(El corazón.)*
2. **Tipos + carga:** `PrecioNivel`, `Producto.niveles`, `LineaCarritoInput.nivel_id`, `CarritoLinea.nivelForzado`.
3. **Catálogo:** editor de niveles (nombre/precio) + indicador + actions CRUD.
4. **Cobro:** total por nivel, botón de nivel por renglón (ciclo, Tab+Enter + toque), etiqueta/resaltado.
5. **Ticket** (pantalla + papel Go, minimal) + **verificación offline + camino feliz + cierre.**

---

# PARTE 9B — Automático por cantidad

**Qué entrega:** que el precio **baje solo** al alcanzar una cantidad (por caja/saco), lo que Eleventa no tiene. **Sin migración** (la columna `cantidad_minima` ya existe desde 9A) — es puro frontend, casi sin riesgo de dinero (el cobro sigue enviando un `nivel_id` que 9A ya sabe cobrar).

## 4B. Frontend de 9B

### 4B.1 Catálogo — agregar el umbral
- En el editor de niveles (9A), añadir el campo **cantidad mínima** por nivel (en piezas o kg según `producto.vendido_por`; vacío = "solo manual con el botón por renglón").
- **Guarda de UX:** avisar si dos niveles comparten la misma `cantidad_minima`.

### 4B.2 Cobro — auto-selección por cantidad
- **Helper puro** `resolverNivel(producto, cantidad, nivelManual)`:
  - Si `nivelManual !== undefined` → devolver `nivelManual` (Normal o nivel forzado), **ignorando umbral**.
  - Si `nivelManual === undefined` (**modo auto**) → entre los niveles con `cantidad_minima != null && cantidad >= cantidad_minima`, elegir el de **mayor `cantidad_minima`**; si ninguno → Normal.
- **Estado por línea:** `nivelForzado` (9A) pasa a `nivelManual: string | null | undefined`, donde **`undefined` = modo auto** (nuevo resting state por default al agregar).
- **Recalcular al cambiar la cantidad** (el auto puede saltar de nivel al subir/bajar piezas).
- **El botón de nivel por renglón** ahora cicla incluyendo el estado Auto, manteniendo los niveles primero (mismo criterio que 9A): `Auto → nivel₁ → … → nivelₙ → Normal → Auto`. El resting state por default pasa a **Auto**; forzar **Normal** (raro) queda al final antes de volver a Auto.
- **Etiqueta:** además del nombre del nivel, indicar si vino por **`auto`** o **`manual`** (ej. `Mayoreo · auto` vs `Mayoreo · manual`).
- **Envío:** el cliente **resuelve** a un `nivel_id` explícito (o null) con el helper **antes** de enviar — el contrato con `crear_venta` (9A) no cambia.

### 4B.3 Offline
La auto-selección es cliente, así que **funciona offline** (los `niveles` viajan embebidos en el caché). El servidor revalida el `nivel_id` resuelto al sincronizar.

## 5B. Verificación de 9B
- ✅ **Prueba unitaria del helper `resolverNivel`** (lógica pura, sin navegador): bajo umbral → Normal; en/arriba → nivel correcto; varios umbrales → el mayor alcanzado; `nivelManual` definido ignora umbral; peso (umbral en kg).
- **Camino feliz (una vez):** producto con un nivel con umbral → en `/cobro` subir la cantidad hasta cruzarlo y ver el precio bajar solo → bajarla y ver que regresa → forzar con el botón con poca cantidad. ≤3 capturas.
- **Cierre:** `tsc` / `next build` / `npm run db:test` verdes (sin cambios de DB, pero corre la suite igual).

## DoD 9B
- [x] Campo **cantidad mínima** en el editor de niveles (piezas/kg según producto) + advertencia de umbrales repetidos.
- [x] Cobro: **auto por cantidad** (baja solo al cruzar el umbral; sube/baja al cambiar piezas) con el **botón por renglón para forzar/ciclar** incluyendo estado Auto; etiqueta dice el nivel y si fue auto o manual.
- [x] Helper `resolverNivel` con prueba unitaria en verde (11 casos, `npm run test:unit`); funciona offline (el `nivel_id` se resuelve antes de encolar).
- [x] Camino feliz verificado en navegador contra la base real; `tsc`/`build`/`db:test` verdes.
- [ ] Revisado por Abraham en pantalla real. *(pendiente)*

## Desglose 9B (historias, en orden)
1. **Helper `resolverNivel` + prueba unitaria** (aislado, sin UI).
2. **Catálogo:** campo cantidad mínima + advertencia.
3. **Cobro:** integrar el helper (modo auto por default), recálculo por cantidad, ciclo del botón con Auto, etiqueta auto/manual.
4. **Verificación offline + camino feliz + cierre.**

---

## 6. Casos borde (referencia para ambas partes)
1. **Producto sin niveles:** el botón de nivel no aparece (o deshabilitado con aviso). `nivel_id` inexistente en el RPC (offline tras borrar el nivel) → **truena**. *(9A)*
2. **Nivel más caro que el normal / umbrales repetidos:** permitido; solo advertencia en catálogo. *(9A precio, 9B umbral)*
3. **Bajar la cantidad bajo el umbral en modo auto:** el precio **regresa** al nivel que corresponda (o Normal); en forzado, se queda. *(9B)*
4. **Peso + niveles:** `cantidad_minima` en kg, `precio` por kg, redondeo a 3 decimales idéntico. *(9A precio, 9B umbral)*
5. **Editar un nivel con el producto ya en un carrito abierto:** el carrito usó el snapshot al agregarlo; el RPC recobra del catálogo al cobrar — igual que hoy con `precio`.
6. **Ciclo del botón idempotente:** volver a Auto/Normal reproduce la resolución esperada.
7. **3–4 niveles (caso realista):** el ciclo del botón y el selector táctil siguen usables; el editor puede sugerir un máximo razonable.

## 7. Nota de arquitectura (por qué este esquema)
El precio "normal" se queda en `producto.precio` para no migrar datos ni tocar la lógica probada. Los niveles extra en `precio_nivel` (1..N) hacen el modelo **extensible sin re-migrar**: hoy N niveles con umbral opcional; mañana vigencia por fecha, nivel por cliente, o promociones, sin rediseñar. La auto-selección vive en el cliente (WYSIWYG y offline); el servidor solo **cobra el nivel que se le indica recalculando su precio** — el candado del dinero queda tan simple y auditable como hoy. Partir el sprint en 9A/9B concentra el riesgo de dinero en 9A (con toda la migración y las pruebas SQL) y deja 9B como una capa de UX sin base de datos.
