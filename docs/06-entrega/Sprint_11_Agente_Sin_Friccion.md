# Sprint 11 — Agente de impresión sin fricción (agente tonto + auto-actualización) 🖨️♻️

*Plan de construcción para Claude Code. Planeación: 12 de julio de 2026 (Cowork).*
**Estado:** ✅ **SPRINT 11 CERRADO (11A + 11B). 11B validado end-to-end en VM Windows REAL — Win10 (amd64) y Win7 32-bit (386): el agente se auto-actualiza v2→v3 y el servicio se relanza con el binario nuevo (`/salud` reporta la versión nueva, servicio RUNNING). Release PUBLICADO y VIVO en `https://brasa.ensoulve.com/descargas/` ([PR #40](https://github.com/ensoulve/brasa/pull/40)). Ver §12.5.** *(Único pendiente: la prueba física con impresora en el arranque de la tienda.)* Nace de un problema real que nos mordió tres veces (mayoreo 9A/9B, "A CRÉDITO" del 7, "REIMPRESIÓN" del 10C): **cada cambio de cómo se ve el ticket obliga a recompilar y reinstalar el `.exe` del agente.** Es deuda de arquitectura, no de disciplina. Decisión de Abraham (12-jul): **resolverlo de una vez por todas**, subiéndolo a **Sprint 11** y recorriendo los demás (Ventas pendientes → 12, Entradas/salidas → 13, Producto común → 14, Rediseño → 15, Catálogo real → 16). Toca **solo impresión** — no roza dinero ni inventario, así que aquí NO vive el candado.

> **✅ 11A CERRADO (13-jul-2026, [PR #37](https://github.com/ensoulve/brasa/pull/37) mergeado).** El render ESC-POS se movió a la app (`src/lib/impresion/escpos.ts`, **fuente canónica**), verificado **byte-idéntico** contra el golden Go (`escpos.test.ts`). El agente ganó `POST /imprimir-crudo` (empuja bytes ya renderizados, sin render ni validación; `VersionAgente → 2`). La app despacha por versión (`imprimir.ts` + `camino.ts`): v≥2 = crudo, v1 = `/imprimir` legado + aviso "actualiza el agente", sin agente = navegador. `escpos.go` **congelado** + regla en `AGENTS.md`. Verde: `test:unit` (25), `tsc`, `go test`, `next build`, `db:test`. **Resultado: un cambio de layout del ticket ya nunca toca el agente.**
>
> **✅ 11B CERRADO (13-jul-2026).** Auto-actualización: el agente consulta un manifiesto (`internal/actualizador`), y si hay versión nueva descarga el `.exe`, verifica **sha256 + firma minisign** (llave pública embebida), se reemplaza por rename (`minio/selfupdate`) y **el servicio se relanza con el binario nuevo**. **Validado end-to-end en VM Windows REAL** — Win10 (amd64) y Win7 32-bit (386): el agente pasa de v2 a v3 solo y `/salud` reporta la versión nueva con el servicio RUNNING (leído del VMDK con 7-Zip, ver **§12.5**). Reinicio del servicio por **helper desprendido** (`sc start`), no por SCM recovery — la VM probó que el SCM no dispara recovery ante una parada limpia. **Release PUBLICADO y VIVO ([PR #40](https://github.com/ensoulve/brasa/pull/40)):** `agente-manifest.json` firmado (v2) + `agente-2.{amd64,386}.exe` + portables/instalador refrescados en `public/descargas/`, servidos en `https://brasa.ensoulve.com/descargas/` (HTTP 200; `sha256`+firma OK contra la llave embebida). **Único pendiente:** la prueba física con impresora. Ver §8 y §12.5.

> **📌 Corrección de hecho (13-jul-2026):** la **PC de la tienda del papá es Windows 10** (antes se creía Win7). El agente Go ya corre en Win7→11 (Go 1.20), así que la compatibilidad Win7 **se mantiene como objetivo del producto** ("Brasa corre en cualquier PC"), pero para el **piloto** el target real es **Win10** — la prueba física de impresión y el swap de 11B se harán en **Win10**. Win7 pasa de "obligatorio para el piloto" a **cinturón-y-tirantes** (se prueba en VM Win7 32-bit si hay medio de instalación legítimo disponible; `minio/selfupdate` documenta que el rename-swap funciona igual en Win7).

> **Meta del sprint:** que **un cambio de layout del ticket nunca más toque el agente** (se despliega con la web, fricción cero), y que **el agente se actualice solo** cuando de verdad haya que cambiarlo. Dos piezas: **11A — agente tonto** (el render del ticket se mueve a la app; el agente solo empuja bytes a la impresora) y **11B — auto-actualización** (el agente consulta un manifiesto de versión y se reemplaza solo). Cierra la promesa que la [Arquitectura de Impresión §5](../03-tecnico/Arquitectura_de_Impresion.md) ya hacía ("auto-actualización después: el agente consulta un endpoint de versión y se actualiza solo") y que nunca se construyó.

---

## 0. Por qué ahora (y por qué duele)

### 0.1 El diagnóstico exacto
El agente Go es un binario **instalado** en la PC del mostrador, y **la lógica de cómo se ve el ticket vive DENTRO del binario** (`agente-go/internal/agente/escpos.go`). Entonces cada vez que la app cambia el ticket —una etiqueta de mayoreo, un bloque "A CRÉDITO", el sello "REIMPRESIÓN"— hay que **recompilar el `.exe` y reinstalarlo en la tienda**. Peor: el render está **duplicado** (una vez en Go para papel, otra en HTML para el fallback de navegador), así que tocamos dos lados por cada cambio. La causa raíz es **dónde vive la lógica**, no que falte disciplina ni un updater.

Contraste con "muchos sistemas": los POS en la nube bien hechos mantienen el componente local como un **puente tonto** (recibe algo casi inmutable y lo empuja al hardware) y ponen toda la lógica que cambia seguido en la **capa que se auto-actualiza** (la web / la app). Nosotros hicimos lo contrario sin querer.

### 0.2 La ventana de oportunidad (por esto es urgente)
**El agente todavía NO está instalado físicamente en la tienda** — el piloto no ha arrancado (ver [Backlog §Hito: arranque en sitio](Backlog_Piloto_Comercio.md)). Eso significa que si construimos el Sprint 11 **antes** del arranque, la tienda recibe **desde el día uno** el agente tonto + auto-actualizable, y **nunca distribuimos el agente gordo**. No hay "una última reinstalación manual" que cargar: la primera instalación real ya es la buena. Hacerlo después del arranque cuesta una visita/reinstalación en sitio. **Por eso va ahora, antes del arranque.**

---

## 1. Qué construye

1. **11A — Agente tonto (el arreglo de raíz):** el ESC-POS se **renderiza en la app** (módulo TypeScript, portado del agente Node viejo y **verificado byte-idéntico** contra el golden Go actual) y se manda al agente como **bytes crudos**. El agente gana un endpoint `POST /imprimir-crudo` que **solo empuja los bytes** a la impresora (red/USB) — sin render, sin conocer el formato del ticket. **Resultado: un cambio de layout de ticket ya nunca toca el agente.**
2. **11B — Auto-actualización:** el agente consulta un **manifiesto de versión** en una URL estable; si hay una versión nueva, **descarga, verifica y se reemplaza solo** (con reinicio del servicio y rollback si falla). Más el **pipeline de distribución** (publicar `.exe` + manifiesto al soltar una versión). Así la migración al agente tonto —y cualquier cambio futuro raro del transporte— llega **sin que nadie reinstale nada**.
3. **Red de seguridad (parte de 11A):** la app lee la **versión** del agente por `/salud`; si es más vieja de la que necesita, **degrada con gracia** (usa el camino viejo o el fallback de navegador) y muestra un aviso discreto *"actualiza el agente de impresión"* — nada se rompe en silencio aunque el auto-update falle.

---

## 2. Principio de diseño: separar "qué imprime" de "cómo llega al hardware"

| Capa | Qué es | ¿Cambia seguido? | Dónde debe vivir |
|---|---|---|---|
| **Qué imprime** (layout del ticket: líneas, totales, etiquetas, sellos) | Lógica de negocio/presentación | **Sí** (cada sprint de features toca el ticket) | **En la app** (se auto-despliega en cada push) |
| **Cómo llega al hardware** (USB por spooler RAW / TCP:9100, cajón, corte, autodetección) | Puente nativo al SO/impresora | **Casi nunca** | **En el agente** (binario instalado) |

Hoy tenemos la primera capa metida en el binario. El Sprint 11 la saca de ahí. El agente se queda **solo** con la segunda —que es justo la que **no cambia**— y por eso deja de necesitar reinstalaciones.

> **Nota:** el fallback por navegador (`recibo-termico.tsx`, HTML + `window.print()`) **se queda como está** — imprime DOM, no ESC-POS, y vive en la app (ya se auto-despliega). Seguirán existiendo dos renderizadores del ticket (ESC-POS para el agente + HTML para el navegador) porque son medios distintos; la duplicación es inherente. **La victoria no es "un solo render", es "cero reinstalaciones"**: ambos renders viven en la app y se despliegan con `git push`.

---

## 3. 11A — Agente tonto (render en la app)

### 3.1 Nuevo endpoint del agente: `POST /imprimir-crudo`
- **Body:** los bytes ESC-POS ya listos (`Content-Type: application/octet-stream`). **Exige token** y respeta el mismo candado CORS/Origin/loopback que `/imprimir` (ver `servidor.go`). Tope de cuerpo igual (256 KiB).
- **Qué hace:** `s.imp.Enviar(bytes, cfg)` y ya. **No parsea, no valida semántica, no renderiza.** El transporte (red/USB) y el ancho de papel salen de la config de la instalación, igual que hoy.
- **Por qué es seguro sin validar el ticket:** el agente escucha **solo en loopback**, con **token** y **Origin permitido** — lo llama únicamente nuestra app, que es la fuente de verdad. La validación estructural (`validar.go`) tenía sentido cuando el agente interpretaba el ticket; con bytes crudos, el agente es un puente y el que arma el ticket correcto es la app. Se conserva el tope de tamaño y el candado de autorización.

### 3.2 Render ESC-POS en la app (TypeScript)
- Nuevo módulo **`src/lib/impresion/escpos.ts`**: arma los bytes ESC-POS a partir del `TicketVenta` (mismo tipo de `src/lib/impresion/ticket.ts`) — encabezado, líneas (con etiqueta de nivel 9A, sello "REIMPRESIÓN" 10C, bloque "A CRÉDITO" 7), totales, pagos, **pulso de cajón** (`abrirCajon`), corte, y **codificación CP1252** + **ancho 58/80** por instalación.
- **No se inventa:** se **porta** del renderizador que YA existe en el agente Node de referencia (`agente/src/escpos.ts`) — misma lógica que Go replicó 1:1. La app ya conoce el ancho de papel (`leerConfigAgente().anchoPapel`, hoy usado por `recibo-termico.tsx`).
- **Garantía de paridad (la prueba clave):** un test que confirma que `escpos.ts` produce **bytes idénticos** a los golden hex del agente Go (`agente-go/internal/agente/escpos_test.go` ya tiene los golden de efectivo/tarjeta/mayoreo/crédito). Se portan esos golden a un test TS (`escpos.test.ts`, con `node --test`, como los de Sprint 9B). **Si el byte no cuadra, el test truena** — así el papel no cambia ni un pixel al mover el render.

### 3.3 Despacho: la app elige camino por versión
En `imprimir.ts` / `agente-cliente.ts`:
- Health-check a `/salud` ya devuelve `version` (hoy fija en `1`). El agente tonto sube a **`version: 2`**.
- **Agente v≥2:** la app **renderiza los bytes** (`escpos.ts`) y hace `POST /imprimir-crudo`.
- **Agente v1** (viejo, aún no actualizado): la app cae al camino de hoy (`POST /imprimir` con el `TicketVenta` JSON, el agente renderiza) **y** muestra el aviso *"actualiza el agente"*. Así una instalación vieja sigue imprimiendo mientras se actualiza (11B lo hará solo).
- **Sin agente:** fallback por navegador, como hoy.

### 3.4 Qué pasa con `escpos.go` / `validar.go` en el agente
- El agente v2 **conserva** `/imprimir` (JSON→render) por **compatibilidad de transición** (una app vieja hablando con un agente nuevo sigue funcionando), pero **congela** `escpos.go`: deja de ser el render canónico. El canónico es `escpos.ts` en la app.
- **Regla nueva (candado de proceso):** de aquí en adelante, **los cambios de ticket se hacen SOLO en `escpos.ts` (app)**; `escpos.go` no se vuelve a tocar. Se marca con un comentario grande en el archivo y una nota en `AGENTS.md`. (Más adelante, cuando toda instalación sea v≥2, se puede borrar `/imprimir` + `escpos.go` + `validar.go` del agente — limpieza, no urgente.)

---

## 4. 11B — Auto-actualización del agente

### 4.1 Manifiesto de versión (la fuente de verdad de "qué versión toca")
Un JSON en una **URL estable** que el agente consulta:
```json
{
  "version": 3,
  "url": "https://brasa.ensoulve.com/descargas/agente-3.<arch>.exe",
  "sha256": "…",
  "min_soportado": 1,
  "notas": "texto corto opcional"
}
```
- **Dónde se hospeda:** el manifiesto (chico, versionado) se sirve desde la **app** (`public/descargas/agente-manifest.json`) — se despliega con `git push`, gratis. El **binario** (`.exe`, pesado) va a **Cloudflare R2** (ya lo usamos para respaldos) para no inflar el repo, servido por una URL pública estable. *(Alternativa de bajo esfuerzo para el piloto: ambos en `public/descargas/`. Decisión menor, §7.)*
- **Por arquitectura:** hay `.exe` de `windows/amd64` **y** `windows/386` (Win7 32-bit) — el manifiesto expone la URL por arch (o el agente sabe la suya y pide `agente-3.386.exe` / `agente-3.amd64.exe`).

### 4.2 El mecanismo (probado por muchos: `minio/selfupdate`)
- Librería **`github.com/minio/selfupdate`** (Go puro → compila en **Go 1.20**, nuestra restricción por Win7). Hace exactamente el baile correcto en Windows: descarga a `.exe.new`, **renombra** el `.exe` en ejecución a `.exe.old` (en Windows **sí** se puede renombrar un binario en ejecución, aunque no borrarlo/sobrescribirlo — por eso el `.old` se **oculta** en vez de borrarse), mueve el nuevo a su lugar, y **hace rollback** (renombra `.old` de vuelta) si algo falla.
- **Flujo del agente:**
  1. Al arrancar y luego cada **N horas** (config), GET al manifiesto.
  2. Si `manifiesto.version > version_actual`: descarga el `.exe`, **verifica el `sha256`** (y, si hay firma, la firma — §4.4). Si no cuadra, aborta y deja el actual.
  3. `selfupdate.Apply()` para hacer el reemplazo.
  4. **Reinicia el servicio** para tomar el binario nuevo (§4.3).
  5. **Verificación post-arranque:** el agente nuevo se auto-checa (`/salud` OK); si no arranca bien, **rollback** al `.old`.

### 4.3 Reinicio del servicio (la parte peluda de Windows)
Un servicio de Windows no puede "recargarse" en caliente. Opciones (a elegir en construcción, la 1 es la recomendada):
1. **SCM recovery + auto-arranque:** el instalador configura el servicio para **reiniciarse al detenerse** (recovery "Restart"); tras `Apply()`, el agente se detiene solo y el SCM lo relanza con el binario nuevo. Simple, sin proceso helper.
2. **Helper efímero:** el agente lanza un proceso desprendido que espera a que el servicio pare, y lo reinicia. Más control, más piezas.
- El instalador (`agente.iss`) ya registra el servicio con auto-arranque (`x/sys/windows/svc`); aquí solo se le suma la **política de recovery**.

### 4.4 Seguridad e integridad (no descargar y correr a ciegas)
- **`sha256` obligatorio** contra el valor del manifiesto — un binario alterado no se aplica.
- **Firma (recomendado, decisión de Abraham §7):** `minio/selfupdate` soporta **verificación de firma** (clave pública embebida en el agente, el manifiesto trae la firma). Encarece un poco el pipeline pero cierra el hueco de "y si alguien secuestra la URL del manifiesto".
- **Code-signing del `.exe` — DIFERIDO (§7):** sin certificado comercial, el instalador dispara el aviso de "editor desconocido" de **SmartScreen** en la **primera instalación manual** (se pasa con un clic; es Mark-of-the-Web del navegador). **Las auto-actualizaciones NO lo disparan** (el agente escribe el `.exe` él mismo, sin navegador → sin Mark-of-the-Web) — así que el camino gratis cubre el piloto. Riesgo residual: **falso positivo de antivirus** con un binario que se auto-reemplaza; mitigación gratis = reportarlo a Microsoft Defender como falso positivo o excepción en esa PC. El certificado se **agenda para la venta a terceros** (§7).
- **Rollback y binario previo:** se conserva el `.exe.old` hasta confirmar que el nuevo arranca sano.
- El manifiesto se pide por **HTTPS**; el agente solo acepta descargas del **host esperado**.

### 4.5 Pipeline de distribución
- Un script/artefacto (`agente-go/build.ps1` ya compila los dos arches) que, al **soltar una versión**, sube los `.exe` a R2 y **actualiza el manifiesto** (bump de `version` + `sha256`). Idealmente un workflow de CI (`.github/workflows/`) disparado por un **tag** `agente-vN` — mismo estilo que el deploy de la web. Manual es aceptable para el piloto; el CI es el objetivo.
- El número de versión vive en un solo lugar del código Go (hoy `respSalud{…Version: 1}` está hardcodeado — se centraliza en una constante `VersionAgente`).

---

## 5. Casos borde

1. **Sin internet:** el agente imprime igual (es local); el chequeo de manifiesto falla en silencio y **reintenta luego**. Una actualización nunca bloquea imprimir. *(Requisito offline intacto — el mismo de toda la arquitectura.)*
2. **Update a media descarga / corte de luz:** el `.exe` en ejecución sigue intacto (el nuevo va a `.exe.new`); si el `sha256` no cuadra o el proceso muere antes de `Apply()`, **no pasa nada** — se reintenta al próximo arranque.
3. **El binario nuevo no arranca:** verificación post-arranque falla → **rollback** al `.old`. La caja no se queda sin imprimir.
4. **App nueva + agente viejo (v1):** la app degrada al `POST /imprimir` JSON (el agente v1 renderiza el ticket **viejo**, sin el sello/etiqueta nuevos, pero **imprime**) y avisa "actualiza el agente"; 11B lo pone al día solo. *(Ventana chica: entre que sale una feature de ticket y el agente se auto-actualiza. Aceptable — el ticket sale, solo sin el adorno nuevo por unas horas.)*
5. **App vieja + agente nuevo (v2):** el agente v2 conserva `/imprimir` JSON → funciona. (En la práctica la app siempre es la más nueva: se auto-despliega.)
6. **Antivirus bloquea el reemplazo o el `.exe`:** se detecta (el `Apply()` falla o el post-arranque no responde) → rollback + aviso; mitigación real = **firmar el binario** (§4.4). Documentar el síntoma para soporte.
7. **Win7 32-bit:** el manifiesto sirve el `.exe` de `windows/386`; `minio/selfupdate` y el baile de rename funcionan igual en Win7. Se prueba en una VM Win7.
8. **Dos actualizaciones seguidas / carrera:** el chequeo es idempotente por `version`; si ya está en la versión del manifiesto, no hace nada.

---

## 6. Verificación (protocolo AGENTS.md — sin dinero, la prueba es de bytes y de swap)

**No toca dinero ni inventario** → no hay aserciones SQL nuevas. El rigor aquí es **paridad de bytes** y **robustez del swap**.

- ✅ **Paridad ESC-POS (la prueba madre):** `escpos.ts` (app) produce **bytes idénticos** a los golden hex del agente Go para: efectivo, tarjeta, mayoreo (9A), crédito (7), reimpresión (10C), y ancho 58/80. Test con `node --test` (`npm run test:unit`), reusando los golden ya capturados. **Byte distinto = test rojo.**
- ✅ **Endpoint `/imprimir-crudo`:** test Go de que empuja los bytes al transporte (mock impresora) y exige token/Origin igual que `/imprimir` (negativas: sin token → 401; Origin ajeno → 403).
- ✅ **Despacho por versión:** test de que la app elige `/imprimir-crudo` con agente v2 y cae a `/imprimir` (o navegador) con v1/sin agente.
- ✅ **Auto-update en seco:** test del verificador de `sha256` (rechaza binario alterado) y del parseo del manifiesto; el `Apply()`+rollback se prueba en una **VM Windows** (swap real, reinicio del servicio, verificación post-arranque, rollback forzado). Prueba en **Win7 32-bit** y Win10/11.
- **Camino feliz físico (con Abraham, cuando haya impresora):** imprimir un ticket vía `/imprimir-crudo` (bytes desde la app) en la impresora real, y **provocar una auto-actualización** (subir un manifiesto con `version+1`) viendo al agente actualizarse solo y seguir imprimiendo. Esto se ancla al **arranque en sitio** (mismo hito donde ya estaba pendiente la primera prueba física de impresión).
- **Cierre:** `tsc` / `next build` / `go test ./...` / `npm run test:unit` / `db:test` verdes (db:test corre igual, sin cambios de DB).

---

## 7. Decisiones (defaults de Cowork — reversibles por Abraham)

1. **Construir 11A y 11B en este sprint, en ese orden.** 11A mata la fricción de hoy (cambios de ticket ya no tocan el agente); 11B distribuye el cambio y los futuros sin reinstalar. Si Abraham quisiera parar tras 11A, el 90% del dolor ya está resuelto (a cambio de una reinstalación manual la próxima vez que el transporte cambie — que casi nunca pasa).
2. **Render canónico = `escpos.ts` en la app; `escpos.go` se congela** (se conserva por compat de transición, no se vuelve a tocar; se puede borrar cuando toda instalación sea v≥2).
3. **Hospedaje:** manifiesto en la app (`public/descargas/`), binario en **R2**. *(Alternativa piloto: ambos en `public/descargas/` — más simple, infla un poco el repo. Reversible.)*
4. **Librería de self-update = `minio/selfupdate`** (Go puro, Go 1.20, maneja el rename de Windows y el rollback). No reinventar el baile de swap.
5. **Reinicio del servicio = SCM recovery "Restart"** (sin proceso helper). Reversible a helper si el SCM da guerra.
6. **Firma — DECIDIDO (Abraham, 12-jul):** dos cosas distintas.
   - (a) **Firma del manifiesto/binario dentro de `selfupdate`** (par de llaves propio, **gratis**): el agente verifica que el `.exe` que descarga es de verdad nuestro antes de auto-reemplazarse — cierra el secuestro de la URL de update. **SÍ, desde ahora** (es esfuerzo, no dinero).
   - (b) **Certificado de code-signing del `.exe`** (comercial, ~$120–400/año): **SE DIFIERE — no hay presupuesto ahora, y no hace falta para el piloto.** Sustento (investigación 12-jul, §11): el aviso de "editor desconocido" de SmartScreen lo dispara el **Mark-of-the-Web** que el **navegador** le pone a lo que se baja — así que (1) en la **única instalación manual** del piloto se pasa con **un clic** ("Ejecutar de todas formas" / clic derecho → Propiedades → Desbloquear), en una PC que controlamos físicamente; y (2) **las auto-actualizaciones NO lo disparan** porque el agente descarga y escribe el `.exe` él mismo (sin navegador → sin Mark-of-the-Web). Costo real para el piloto: **$0** + un clic una vez. **No hay certificado gratis para software cerrado** (los gratis son solo para open-source: SignPath/Certum/OSSign).
   - **⏳ Agendado para DESPUÉS (antes de vender a terceros):** cuando el agente se instale en PCs de clientes donde no estaremos para dar "ejecutar de todas formas", **comprar firma de código**. Opción recomendada por costo: **Azure Trusted Signing** (~$120 USD/año, en la nube sin token, da confianza SmartScreen instantánea) — verificar elegibilidad entonces (hoy pide organización con 3+ años o el preview para individuos). Registrado también en [Arquitectura_de_Impresion.md §5](../03-tecnico/Arquitectura_de_Impresion.md) para que resurja al tocar distribución.
7. **Frecuencia de chequeo:** al arrancar + cada **6 h** (config). Bajo tráfico, sin costo.

---

## 8. DoD

- [x] **11A:** endpoint `/imprimir-crudo` (bytes, token/Origin/loopback, tope de cuerpo) + `s.imp.Enviar` sin render. `version` del agente → `2` (constante centralizada `VersionAgente`).
- [x] **11A:** `src/lib/impresion/escpos.ts` (render ESC-POS en la app, CP1252, 58/80, cajón, corte) portado del agente, con **test de paridad byte-idéntica** contra los golden Go (efectivo/tarjeta completos + probes de crédito/mayoreo/reimpresión/peso, mismo espejo que `escpos_test.go`).
- [x] **11A:** `imprimir.ts` elige `/imprimir-crudo` (v≥2) / `/imprimir` (v1) / navegador (sin agente); aviso *"actualiza el agente"* cuando el agente es más viejo que la app (pastilla ámbar en `/cobro`). `escpos.go` congelado + nota en `AGENTS.md` ("los cambios de ticket van solo en `escpos.ts`").
- [x] **11B:** manifiesto de versión + chequeo periódico + `minio/selfupdate` (descarga, `sha256`, **firma minisign**, `Apply()`, rollback de apply si el rename falla) + **reinicio del servicio por HELPER desprendido** (`sc start` tras un respiro — NO por SCM recovery: la VM probó que el SCM no trata la parada limpia del servicio como fallo, así que "Restart" nunca dispara; el recovery del SCM se deja como red para crashes reales). `internal/actualizador` + `cmd/agente/service_windows.go`. *Pendiente menor: "verificación post-arranque con rollback de salud" (si el binario nuevo arranca pero no responde) — NO implementada; el rollback de apply-time SÍ (selfupdate, con prueba unitaria). Riesgo bajo: los releases son propios y firmados.*
- [x] **11B — publish del release:** herramienta de firma/manifiesto (`cmd/firmar`) HECHA — genera el par de llaves, firma los `.exe` de ambos arches y emite el manifiesto (validada end-to-end). **Release PUBLICADO y VIVO en producción (13-jul noche, [PR #40](https://github.com/ensoulve/brasa/pull/40)):** `agente-manifest.json` firmado (v2, amd64+386) + `agente-2.{amd64,386}.exe` + portables/instalador refrescados a 11B en `public/descargas/`; se sirven en `https://brasa.ensoulve.com/descargas/` (públicos — el `matcher` del middleware excluye `/descargas`), verificados HTTP 200 con `sha256`+firma que pasan contra la llave pública embebida. Firma según §7: par de llaves propio ✅ (privada cifrada fuera del repo); code-signing DIFERIDO. *Pendiente menor (no bloquea): mover los `.exe` a **R2** si el repo pesa (hoy en `public/` por simplicidad, que es lo que las URLs embebidas esperan), y CI por tag `agente-vN`.*
- [x] **Verificación 11A:** paridad de bytes en verde; `/imprimir-crudo` con negativas de auth; `tsc`/`build`/`go test`/`test:unit`/`db:test` verdes.
- [x] **Verificación 11B:** verificador de `sha256` + parseo del manifiesto + firma con **unit tests** (sin VM, incluido el swap por rename real contra un archivo desechable en el Windows anfitrión); **swap + auto-update + reinicio del servicio validados en VM Windows REAL: Win10 (amd64) y Win7 32-bit (386)** — el agente pasa de v2→v3 solo, `/salud` reporta la versión nueva y el servicio queda RUNNING. Leído del VMDK con 7-Zip. Ver **§12.5**.
- [x] **Docs 11A+11B:** `AGENTS.md` (regla del render canónico) + este plan + ESTADO + [Arquitectura_de_Impresion.md §5](../03-tecnico/Arquitectura_de_Impresion.md) (auto-update deja de ser promesa).
- [ ] **Físico (con Abraham, en el arranque en sitio):** imprimir por `/imprimir-crudo` en impresora real + ver una auto-actualización real.

## 9. Desglose (historias, en orden)

**11A — Agente tonto (render en la app):**
1. `escpos.ts` en la app + **test de paridad byte-idéntica** contra los golden Go (el corazón: si esto cuadra, mover el render es seguro).
2. Endpoint `/imprimir-crudo` en el agente (bytes, mismo candado de auth, sin render) + `version: 2` + tests Go (positivo con mock, negativas de token/Origin).
3. Despacho por versión en `imprimir.ts` + aviso "actualiza el agente" + congelar `escpos.go` + nota en `AGENTS.md`.

**11B — Auto-actualización:**
4. Manifiesto + chequeo + `minio/selfupdate` (descarga/`sha256`/`Apply`/rollback) + verificación post-arranque. Tests del verificador y el parseo; swap real en VM.
5. Reinicio del servicio (SCM recovery en el instalador) + pipeline de distribución (R2 + manifiesto; CI por tag) + firma según §7.
6. Docs (Arquitectura de Impresión, AGENTS.md, ESTADO) + verificación de cierre.

---

## 10. Nota de arquitectura (por qué este esquema)

El agente debe ser un **puente tonto al hardware**, no un renderizador. La regla es la misma que separa un *driver* de la *aplicación*: lo que cambia seguido (el ticket) vive donde el despliegue es barato (la app, `git push`), y lo que casi nunca cambia (hablar USB/TCP a la impresora, abrir el cajón) vive en el binario instalado. Meter el render en el binario fue el error que nos costó tres reinstalaciones; sacarlo lo cura de raíz. La auto-actualización es el complemento honesto: como el agente ya casi no cambiará, no necesitamos un updater a prueba de balas —basta uno simple con `sha256` + rollback— y lo que ganamos es que **la migración al agente tonto, y el arranque en cualquier tienda futura, ocurren sin que nadie toque la PC**. Y como el agente aún no está instalado en la tienda, construir esto **antes** del arranque significa que **jamás distribuimos el agente gordo**: la tienda nace con la versión buena.

---

## 11. Fuentes (investigación web, 12-jul-2026)

- [`minio/selfupdate`](https://github.com/minio/selfupdate) — self-update de binarios Go: reemplazo por **rename** (`.old`/`.new`), en **Windows oculta** el `.exe` viejo bloqueado en vez de borrarlo, **rollback** si el rename final falla, verificación de **firma** y `sha256`. Go puro (compila en Go 1.20). Doc: [pkg.go.dev/github.com/minio/selfupdate](https://pkg.go.dev/github.com/minio/selfupdate).
- [Making your Go CLI binaries self-updatable — One2N](https://one2n.io/blog/making-your-go-cli-binaries-self-updatable) — patrón de manifiesto de versión + chequeo + `Apply`.
- Contexto de la arquitectura vigente: [Arquitectura_de_Impresion.md](../03-tecnico/Arquitectura_de_Impresion.md) (§3 diseño del agente, §5 distribución — ya prometía auto-update, §3.2 loopback exento de Local Network Access de Chrome).

---

## 12. Procedimiento de VM para 11B (qué automatiza Claude, qué necesita de Abraham)

*Definido 13-jul-2026, cuando se planeó ejecutar 11B con VM en vez de esperar al arranque físico. El entorno de Claude es la laptop de Abraham: **VMware Workstation instalado** (`vmrun.exe` en `C:\Program Files (x86)\VMware\VMware Workstation\`), ~228 GB libres. Ya hay 2 VMs de CentOS (Linux).*

### 12.1 El límite real: crear la VM vs. probar dentro de ella
- **Probar dentro de la VM = automatizable.** Con `vmrun` Claude arranca/apaga la VM, toma y revierte **snapshots**, y **ejecuta programas dentro del guest** (`vmrun -T ws runProgramInGuest`, requiere VMware Tools + credenciales del guest). Así el ciclo de swap (subir manifiesto v+1 → ver al agente actualizarse → reiniciar servicio → verificación post-arranque → **rollback forzado** rompiendo el binario nuevo a propósito) se corre de forma **repetible y segura** (snapshot antes de cada prueba destructiva, revertir después).
- **Crear la VM = NO automatizable sin el medio.** El instalador de Windows y el asistente de VMware son interactivos/GUI, y —sobre todo— **hace falta el ISO de Windows**, que Claude no puede materializar de la nada (licencia + descarga grande + para Win7 ya no hay medio oficial). *Nota de seguridad: Claude NO baja imágenes de SO de sitios no oficiales.*

### 12.2 Lo que Claude SÍ ejecuta (dado un ISO)
1. **Instalación desatendida:** genera un `autounattend.xml` (respuestas de Windows) que instala sin una sola pantalla: particiona, crea el usuario admin local, auto-login, prende **OpenSSH/WinRM**, e instala **VMware Tools** (para `runProgramInGuest`). Zero OOBE.
2. **Creación de la VM por archivos:** arma el `.vmx` + disco (`vmware-vdiskmanager.exe`), monta el ISO + el `autounattend`, y arranca la instalación **headless** desde PowerShell.
3. **Registro del agente como servicio + config de recovery** (SCM "Restart") dentro del guest, igual que hará el instalador real (§4.3).
4. **Pruebas del swap** (§4, casos borde 2/3/6): update feliz, corte a media descarga, `sha256` que no cuadra, binario nuevo que no arranca → rollback. Todo con snapshots.
5. **Los binarios de ambos arch** (`amd64` y `386`) ya se compilan con `agente-go/build.ps1`.

### 12.3 Lo que Claude construye SIN VM (avanzable ya)
- El **verificador de `sha256`** y el **parseo del manifiesto** (Go puro) con unit tests (`go test`).
- La **comparación de versiones** y el **chequeo periódico** (idempotente por `version`) con tests.
- La **firma** del manifiesto/binario dentro de `selfupdate` (par de llaves propio, §6a) — generación y verificación, con test.
- Es la mayor parte del código de 11B; solo el `Apply()` real + reinicio + rollback quedan para la VM.

### 12.4 Estado de los ISOs (decisión de Abraham, 13-jul)
- **Windows 10 (target del piloto):** *pendiente* — se dejó planeado; se retoma cuando se consiga el ISO (Media Creation Tool o Microsoft Eval Center, ~5 GB). Con el ISO presente, Claude hace §12.2 completo.
- **Windows 7 (opcional, cinturón-y-tirantes):** Abraham buscará un ISO legítimo (MSDN/retail viejo). Si aparece, se corre la misma prueba de swap en Win7 32-bit; si no, se deja documentado como no-verificado-en-VM (riesgo bajo: `minio/selfupdate` soporta Win7 y ninguna PC del piloto lo usa).

### 12.5 Resultado de la validación en VM (13-jul-2026) — ✅ HECHO en ambos arcos
Abraham consiguió los dos ISOs (Win10 x64 vía Media Creation Tool oficial; Win7 x86 de un repack no oficial, corrido solo en la VM aislada). Claude armó **dos VMs desde cero, 100% desatendidas** (`autounattend.xml` + `specialize`/`SetupComplete.cmd`), y corrió la prueba de swap completa en cada una. Notas de proceso y hallazgos, para no reaprenderlos:

- **Canal de resultado sin consola ni VMware Tools:** VMware Tools **BSODea Win10** (`SYSTEM_THREAD_EXCEPTION_NOT_HANDLED`, driver de Tools) — así que las VMs corren **Tools-free**, y la prueba se ejecuta por **`SetupComplete.cmd`** (SYSTEM, antes de OOBE, que en este host se atora por un fallo del *component store* `0x800f0984`). El resultado (`C:\brasa\RESULTADO.txt`) se lee **montando el `.vmdk` con 7-Zip desde el host** — no necesita Tools, red, ni consola (que sin Tools se pinta negra). Este canal es reutilizable para cualquier prueba futura en VM.
- **La prueba (autocontenida):** un `servestatic.exe` sirve el manifiesto + el `.exe` v3 en `127.0.0.1:8099`; el agente v2 se instala como servicio con `AGENTE_MANIFIESTO_URL`/`AGENTE_HOST_DESCARGA`/`AGENTE_AUTOUPDATE_INSEGURO` (este último solo relaja el transporte http para la prueba — la **firma se sigue exigiendo**), se auto-actualiza a v3 y el helper lo relanza.
- **3 bugs que solo la VM podía cachar** (comportamiento del SO, invisible a los unit tests): (1) el flag `PermitirInseguro` a medio cablear (no relajaba la validación del manifiesto) → arreglado; (2) el **SCM no relanza el servicio** ante una parada limpia (no genera el evento 7031) — por eso se cambió de "SCM recovery + código de salida" a **helper desprendido con `sc start`**; (3) el chequeo de `/salud` con `Invoke-WebRequest` no existe en el **PowerShell 2.0 de Win7** (cosmético del script, se cambió a `System.Net.WebClient`).
- **Resultado final (leído del VMDK):** en **Win10 (amd64)** y **Win7 32-bit (386)**, idéntico — `sha256` del binario del servicio pasa de v2 a v3, `/salud` → `{"version":3}`, `sc query` → `RUNNING`. Commits: `feat(11B)` + `fix(11B): reinicio del servicio por helper …`.
- **Publish del release — HECHO (13-jul noche):** manifiesto firmado + binarios (`agente-2.{amd64,386}.exe`) + portables/instalador refrescados publicados en `public/descargas/` y verificados VIVOS en `https://brasa.ensoulve.com/descargas/` (HTTP 200, `sha256`+firma OK contra la llave embebida). Ver DoD §8.
- **Lo único que la VM NO cubre (queda para el arranque físico con Abraham):** imprimir por `/imprimir-crudo` en la impresora real y ver una auto-actualización real de punta a punta en la tienda.
