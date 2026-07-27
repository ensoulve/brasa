# Prompt de arranque — Claude Code · Sprint 9A

*Pegar esto en una sesión de Claude Code dentro de `ensoulve-brasa`. Acotado a 9A (9B es después).*

> ⚠️ **Prompt ya ejecutado (9A está en `main`, 11-jul) + reconciliado.** Se redactó antes de la decisión de Abraham (9-jul) de eliminar las F-keys, por eso su versión original decía "F11". El mecanismo real construido es un **botón de nivel por renglón** (Tab+Enter o toque, ≥44px), NO F11 — ver [Mapa_de_Teclas_Decisiones.md](../02-producto/Mapa_de_Teclas_Decisiones.md). Las menciones de "F11" se corrigieron abajo al botón real.

---

Vas a construir el **Sprint 9A — Niveles de precio + mayoreo manual (botón por renglón)** del POS ENSOULVE Brasa (vertical Comercio).

## Antes de escribir código, lee en este orden
1. `docs/06-entrega/Sprint_9_Precio_Mayoreo.md` — **es tu especificación**. Construye SOLO la **PARTE 9A** (secciones §2, §3A, §4A, §5A, DoD 9A y "Desglose 9A"). **NO** hagas nada de 9B (auto por cantidad) — esa es otra rama después.
2. `AGENTS.md` — patrones no-negociables del repo (candado de escritura, default ACL, Next 16 async, Tailwind v4 sin prefixes responsivos, sesión-por-request, protocolo de verificación).
3. `docs/_meta/ESTADO_DEL_PROYECTO.md` (sección "Dónde retomamos") y `CLAUDE.md`.
4. La versión vigente de `crear_venta` está en `supabase/migrations/20260707000003_reportes_ganancia_honesta.sql` — parte de ahí.

## Rama y dependencia del Sprint 8
- Rama: **`feat/niveles-precio-9a`** desde `main`.
- **El backend de 9A NO depende del Sprint 8** (migración + `crear_venta` + pruebas SQL + tipos + editor de catálogo son independientes): hazlos primero.
- **Solo la historia de cobro (el botón de nivel por renglón en `cobro-client.tsx`) toca el andamiaje de teclado del Sprint 8** (rama `feat/teclado-cobro`, aún sin mergear). Antes de esa historia: si el Sprint 8 **ya está en `main`**, rebasa y continúa; si **no**, deja esa historia al final y coordina/rebasa sobre el Sprint 8 para no chocar con su navegación por teclado del carrito. El control es un `<button>` real alcanzable por **Tab** (no reclama ninguna F-key ni toca el `switch` de teclas); solo confirma que convive con el foco del carrito del Sprint 8.

## Orden de trabajo (historias 9A)
1. **Datos + candado (el corazón):** migración `supabase/migrations/<siguiente-correlativo>_niveles_precio.sql` con la tabla `precio_nivel` (RLS por tenant, CHECKs, unique nombre, DELETE permitido, columna `cantidad_minima` presente aunque 9A no la use aún) + `venta_linea.nivel_precio` + `crear_venta` recibiendo `nivel_id` por línea. Pruebas en `supabase/tests/rls_isolation.sql`. Sigue §2 y §3A **al pie de la letra**.
2. **Tipos + carga:** `PrecioNivel`, `Producto.niveles` (embebido vía PostgREST), `LineaCarritoInput.nivel_id`, `CarritoLinea.nivelForzado`.
3. **Catálogo:** editor de niveles (nombre + precio; **sin** campo cantidad mínima — eso es 9B) + indicador compacto en la tabla + advertencia suave si nivel > precio normal + actions CRUD.
4. **Cobro (toca Sprint 8):** total por nivel, un **botón de nivel por renglón** fuerza/cicla en la línea (`Normal → nivel₁ → … → nivelₙ → Normal`; primer toque = primer nivel), `<button>` real ≥44px operable por Tab+Enter y toque, etiqueta + resaltado `--color-warning`.
5. **Ticket** (pantalla + papel Go, minimal — solo líneas no-Normal; requiere reinstalar el agente) + **verificación offline + camino feliz + cierre**.

## No-negociables (o rompes el proyecto)
- **Candado del dinero:** `crear_venta` recibe **`nivel_id`, nunca un precio**; recalcula el precio desde `precio_nivel` en el servidor. `nivel_id` inexistente/ajeno → `raise exception` (no caer al normal). `costo_unitario` se congela igual que hoy. El servidor **no valida el umbral** (la cantidad_minima es UX de 9B, no regla de seguridad).
- **Grants por columna:** al tocar los grants de `producto`/`precio_nivel`, **verifica la lista de columnas vigente** en la última migración que los tocó antes de copiar (no asumas). `producto.existencia` sigue EXCLUIDA de INSERT/UPDATE. `precio_nivel` es catálogo (editable directo con RLS por tenant, no SECURITY DEFINER), pero su **aislamiento depende de la policy `using/with check` por tenant** — pruébalo (default ACL abre escritura por default, lección Sprint 5).
- **Verificación (protocolo AGENTS.md):** el dinero se prueba con **aserciones SQL en `rls_isolation.sql`**, no con capturas. ≤5 capturas, solo para confirmar que una superficie nueva pinta. Corre `tsc` / `next build` / `npm run db:test` **una vez al cierre**, no entre pasos.
- **Next 16 / Tailwind v4:** `cookies()`/`params` async; **nunca** uses `sm:`/`md:`/`lg:` en className (usa el patrón `<style>`+media query, ver `app-shell.tsx`); touch targets ≥44px.
- **No toques 9B, no toques el candado SECURITY DEFINER de `producto`, no rompas el flujo de teclado del Sprint 8.**
- **`main` es despliegue automático a producción:** trabaja en `feat/niveles-precio-9a`; **pide confirmación a Abraham antes de mergear/push a `main`**.

## Terminado cuando (DoD 9A — ver el detalle en el plan)
Migración + `crear_venta` por nivel + pruebas SQL en verde · editor de niveles en catálogo · botón de nivel en cobro (Tab+Enter, sin mouse) + táctil + etiqueta/resaltado · ticket con nivel (pantalla + papel) · venta con nivel offline sincroniza con `nivel_id` intacto · camino feliz verificado contra la base real · `tsc`/`build`/`db:test` verdes · revisado por Abraham.

Cuando termines, actualiza `docs/_meta/ESTADO_DEL_PROYECTO.md` (bitácora + "Dónde retomamos") y corre `graphify update .`.
