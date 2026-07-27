# ENSOULVE Brasa — Arquitectura de Impresión (decisión + plan)

*Cómo imprime ENSOULVE Brasa en cualquier negocio, con cualquier impresora. Fecha: 3 de julio de 2026.*
**Para qué:** cerrar la arquitectura de impresión del Sprint 6 y de toda la plataforma. Decisión de Abraham (30-jun / 3-jul-2026): **el mejor sistema, el más completo, desde el principio** — impresión pro de verdad (térmica ESC-POS, cajón de dinero, silenciosa, USB o red), con impresión por navegador solo como red de seguridad para quien no quiera instalar nada. Esto **cierra** la decisión que quedaba abierta en [Arquitectura_Tecnica.md](Arquitectura_Tecnica.md) §7 ("Raspberry Pi vs. app de escritorio") y detalla el puente que [Hardware_Perifericos_e_Impresion.md](Hardware_Perifericos_e_Impresion.md) §3 dejó planteado.

> **Principio rector:** es una **plataforma** que se vende a muchos negocios. "Funciona en un negocio y en otro no" es inaceptable. La arquitectura tiene que ser **agnóstica a la impresora** (marca, modelo, USB o red) y funcionar **offline** (la venta y su ticket no se detienen sin internet).

---

## 1. El problema (por qué no es "manda a imprimir y ya")

Una app web en la nube **no puede hablarle directo a una impresora local**. El navegador no permite abrir sockets TCP crudos ni acceso directo a USB por seguridad (confirmado: las librerías ESC-POS "no funcionan dentro del navegador porque los navegadores no abren sockets TCP"). Por eso **todos** los POS en la nube (Square, Toast, Loyverse, Odoo) usan un **puente local**: un componente que corre en un equipo del negocio, recibe el trabajo desde la nube y le habla a la impresora en su idioma (**ESC-POS**). El puente es lo que hace que funcione con cualquier impresora.

---

## 2. La solución: dos capas complementarias

### Capa 1 — Agente de impresión local ENSOULVE (el camino pro, default)

Un programa de escritorio chico que se instala **una vez** en la PC del mostrador. Corre en segundo plano, escucha en `localhost`, recibe el trabajo desde la app web y le habla **ESC-POS** directo a la impresora — sea **USB o de red**, sin importar la marca. Saca el ticket térmico nítido, **abre el cajón de dinero** con su pulso, corta el papel, e imprime **sin diálogos** (silencioso). Es lo que hace que se sienta como un POS de verdad.

### Capa 2 — Impresión por navegador (la red de seguridad, sin instalar)

Para quien no quiera instalar el agente: la app arma el ticket a 58/80 mm con CSS (`@page { size: 80mm auto }`) y usa `window.print()`. Imprime en **cualquier equipo con driver** (térmica, tinta, lo que sea). Se puede volver casi silenciosa con Chrome en modo `--kiosk-printing` + impresora predeterminada. Menos control (sin cajón, puede mostrar diálogo), pero es el piso universal: **si imprime en esa PC, imprime desde nuestra app.**

La app **detecta** si el agente está presente (health-check al `localhost`): si está → camino pro (silencioso, cajón); si no → fallback por navegador. El negocio elige su nivel; nosotros cubrimos ambos desde el día 1.

---

## 3. Diseño del agente

### 3.1 Stack
- **Go 1.20** (elegido por su soporte extendido hasta Windows 7, crítico para terminales antiguas): Permite compilar un binario estático ligero, sin dependencias de runtime (ni Node ni .NET).
- Empaquetado como **servicio de Windows de auto-arranque** mediante Inno Setup y `golang.org/x/sys/windows/svc`. Cuenta con autodetección USB mediante winspool e impresión a red mediante sockets TCP (RAW:9100). Generación ESC-POS propia byte-a-byte.
- **Windows primero** (el mostrador del papá y casi todo Comercio corre Windows, hoy en Eleventa). macOS/Linux después — portando el acceso a impresión al CUPS local.

### 3.2 Transporte navegador ↔ agente: **loopback `127.0.0.1`** (decisión crítica)
El agente escucha en **`127.0.0.1:PORT` (loopback)**, NO en la IP de la LAN. Esto es clave por el nuevo **Local Network Access de Chrome** (v141, 30-sep-2025): una página HTTPS que llama a una **IP privada** (`192.168.x.x`) o a un dominio `.local` dispara un **prompt de permiso** y checks de mixed-content. Pero **`127.0.0.1/8` y `::1` son "potentially trustworthy"** y están **exentos** — una página HTTPS puede llamar a `http://127.0.0.1:PORT` **sin prompt ni bloqueo de mixed-content**. Al escuchar en loopback, esquivamos por completo ese problema. La app hace `POST` del trabajo (JSON) al agente; WebSocket para estado/heartbeat.

### 3.3 Transporte agente ↔ impresora (aquí sí, cualquier impresora)
El agente es **nativo**, no tiene las restricciones del navegador, así que él sí puede:
- **Red (Ethernet/WiFi):** abre TCP a `IP_impresora:9100` (RAW/JetDirect) vía `tcp://ip`. Ideal para la nube (Epson TM-m30, TSP650, genéricas de red).
- **USB:** imprime por la **impresora instalada de Windows por nombre, en modo RAW** (a través del spooler) — así no peleamos con drivers de USB por marca; si la impresora tiene driver en esa PC, el agente le manda ESC-POS crudo.
- **Autodetección:** lista impresoras de red (escaneo) + impresoras instaladas del SO para que el negocio elija la suya y haga una **prueba de impresión** en el setup.

### 3.4 Cajón de dinero
Pulso ESC/POS (`openCashDrawer()`), cajón conectado a la impresora por RJ11/RJ12. La impresora lo abre al cobrar.

### 3.5 Seguridad
- El agente **solo escucha en loopback** (no alcanzable desde la LAN).
- **CORS** restringido al/los origen(es) de nuestra app.
- **Token por instalación**: la app incluye un token que el agente valida, para que una página cualquiera no pueda imprimir ni abrir el cajón por su cuenta.

### 3.6 Multi-área (vertical Restaurante, futuro)
El agente puede tener **varias impresoras configuradas** (cocina, barra, parrilla) y **rutear** el trabajo por su campo `area` — igual que Soft Restaurant. El payload del trabajo lleva `area` **desde el día 1** aunque Comercio use una sola, para no rehacerlo al llegar Restaurante.

---

## 4. Construir vs. usar algo existente (decisión: construir)

| Opción | Veredicto | Por qué |
|---|---|---|
| **[PrintNode](https://www.printnode.com/)** (agente + relay en la nube, ~$10+/mes) | ❌ **Descartado** | Rutea los trabajos **por la nube** → se cae con el internet. **Rompe nuestro requisito offline** (el POS debe imprimir sin internet, [Arquitectura_Tecnica.md](Arquitectura_Tecnica.md) §6). Además costo por seat recurrente. |
| **[QZ Tray](https://qz.io/)** (LGPL, gratis) | ❌ **Descartado** | Viable técnicamente (ESC/POS, loopback), pero exige **Java 11+** en cada PC (instalación pesada para una tienda chica) y un **certificado de pago renovable** (1–5 años) para impresión **silenciosa**; y aun así habría que construir encima la autodetección y el ruteo por área. No encaja para una plataforma vendida a muchos changarros. |
| **Agente propio (Go)** | ✅ **Elegido** | **Offline nativo** (es local, imprime sin internet), **sin Java**, **sin licencia por certificado**, control total (autodetección, ruteo por área, nuestra marca y onboarding), **reusable** en todos los clientes, compatible con Windows 7 nativamente. Es IP de plataforma. El costo es el build inicial — justificado. |

*(Nota histórica: Inicialmente se prototipó en Node.js, pero se reescribió a Go para soportar sistemas operativos antiguos como Windows 7 de manera robusta sin depender de un entorno de ejecución).*

**Raspberry Pi vs. app de escritorio (decisión que estaba abierta en Arquitectura §7): app de escritorio.** El mostrador ya tiene una PC (Windows) corriendo el navegador; un agente en esa misma PC evita hardware extra, costo y logística. La Raspberry Pi queda como opción para negocios sin PC siempre encendida (p. ej. una impresora de cocina aislada), no como el camino default.

---

## 5. Distribución
- **Instalador de Windows** (p. ej. Inno Setup) que instala el agente, lo registra como **servicio de auto-arranque** y abre el puerto loopback. Es un paso del **onboarding** (parte del alta del cliente, [Arquitectura_Tecnica.md](Arquitectura_Tecnica.md) §5).
- **Auto-actualización — ✅ CONSTRUIDA y VALIDADA en VM (Sprint 11B, 13-jul-2026).** El agente consulta un **manifiesto de versión firmado** (`internal/actualizador`); si hay versión nueva, descarga el `.exe`, verifica **sha256 + firma minisign** (llave pública embebida; la privada vive cifrada fuera del repo), se reemplaza por rename (`minio/selfupdate`) y **el servicio se relanza con el binario nuevo** mediante un **helper desprendido** (`sc start` tras un respiro — NO por SCM recovery, que no dispara ante una parada limpia del servicio; se validó leyendo el evento 7031 ausente en la VM). Probado end-to-end en **Win10 (amd64) y Win7 32-bit (386)**: `/salud` pasa de la versión vieja a la nueva y el servicio queda RUNNING. Va junto con el **agente tonto** (11A: el render del ticket se mueve a la app para que un cambio de layout no obligue a reinstalar el `.exe`). **Release PUBLICADO y VIVO ([PR #40](https://github.com/ensoulve/brasa/pull/40), 13-jul noche):** `agente-manifest.json` firmado (v2, amd64+386) + `agente-2.{amd64,386}.exe` + portables/instalador refrescados en `public/descargas/`, servidos en `https://brasa.ensoulve.com/descargas/` (HTTP 200; `sha256`+firma OK contra la llave embebida) — el primer install de la tienda ya nace con auto-update. Ver [Sprint_11 §4 y §12.5](../06-entrega/Sprint_11_Agente_Sin_Friccion.md). *Menor, no bloquea:* mover los `.exe` a R2 si el repo pesa + CI por tag `agente-vN` (la herramienta `cmd/firmar` ya genera el manifiesto).
- **🔖 PENDIENTE AGENDADO — firma de código del `.exe` (antes de vender a terceros).** Decisión de Abraham (12-jul-2026): **se difiere** el certificado de code-signing comercial — no hay presupuesto y **no hace falta para el piloto** (la única instalación manual se pasa con un clic de "ejecutar de todas formas" en una PC propia; las auto-actualizaciones no disparan SmartScreen porque el agente escribe el `.exe` sin pasar por el navegador → sin Mark-of-the-Web). **Hacerlo cuando el agente se instale en PCs de clientes terceros** (donde nadie de ENSOULVE estará para autorizar el aviso). Opción recomendada por costo/facilidad: **Azure Trusted Signing** (~$120 USD/año, en la nube sin token físico, confianza SmartScreen instantánea) — verificar elegibilidad entonces (requisito de antigüedad de la organización / preview para individuos). No existe certificado gratis para software cerrado (los gratis son solo open-source). Sustento e investigación: [Sprint_11 §7 y §11](../06-entrega/Sprint_11_Agente_Sin_Friccion.md).
- macOS/Linux: más adelante, mismo código Node.

---

## 6. Plan de construcción (pasos para Claude Code)

El agente es un **sub-proyecto** (su propio programa + instalador), la pieza más grande del piloto. Se construye por pasos, cada uno verificable:

1. ✅ **Núcleo del ticket (compartido).** Plantilla del ticket ([Hardware_Perifericos_e_Impresion.md](Hardware_Perifericos_e_Impresion.md) §4) + módulo que arma el **payload del trabajo** (`area`, líneas, totales, forma de pago, flag de cajón) — compartido por el agente (→ ESC/POS) y el fallback (→ HTML). Acción de "imprimir" en `/cobro`. *(Sonnet 5 · Extra.)* — **HECHO, mergeado (PR #10, `TicketVenta` en `src/lib/impresion/ticket.ts`).**
2. ✅ **Agente v1 — red.** Agente Node, servidor loopback, `node-thermal-printer`, impresión por **TCP:9100**, cajón, prueba de impresión, config de IP. Probar de punta a punta desde la app web contra una impresora de red. *(Opus 4.8 · Extra — nuevo codebase + hardware.)* — **HECHO, mergeado (PR #11). Pruebas contra mock TCP; falta la prueba física con impresora de red real.**
3. ✅ **Agente v1 — USB.** Transporte por impresora instalada de Windows (RAW por spooler) + autodetección/listado (`GET /impresoras`). *(Opus 4.8 · Extra.)* — **HECHO, mergeado (PR #13). Spooler RAW por PowerShell/winspool, sin dependencias nativas. Falta la UI de setup completa (con el instalador) y la prueba física USB.**
4. ✅ **Integración en la app.** Health-check del agente en loopback; si está → camino agente (silencioso, cajón); si no → fallback por navegador. Indicador + ajustes. *(Sonnet 5 · Extra.)* — **HECHO, mergeado (PR #12, `src/lib/impresion/imprimir.ts`).**
5. ✅ **Agente en Go (`.exe` universal) + instalador + auto-arranque. — HECHO, MERGEADO y en producción (PRs #14, #15 y #18).** Reemplaza el viejo "empaquetar el `.exe` de Node" (cancelado: Node no corre en Win7).
   - **5a · Agente reescrito en Go — HECHO (PR #14).** Carpeta `agente-go/`, un solo `.exe` estático sin dependencias (Go 1.20, `windows/amd64` y `windows/386`), mismo contrato HTTP que el Node → la app no cambia. Config del directorio del `.exe` (`os.Executable`), BOM-tolerante, loopback puro, USB por winspool directo por syscall, red por TCP:9100. 28 pruebas en verde. Corre en Win7→Win11, así que la PC más vieja obtiene la experiencia completa (silencioso + cajón + ESC-POS crudo).
   - **5b · Instalador formal (servicio de Windows) + emparejamiento de un clic — HECHO (PRs #15 y #18).** Instalador Inno Setup (`ensoulve-agente-impresion-setup.exe` en `public/descargas/`) que instala el agente Go, lo registra como servicio de Windows con auto-arranque (`AUTO_START` / `LocalSystem`, vía `x/sys/windows/svc`). En la app (Configuración → Impresora) el botón "Conectar" auto-empareja el token (exige Origin permitido, token vacío no autoriza) y deja configurar y elegir la impresora de la lista. Cero terminal a mano. Verificado de extremo a extremo.
   - **Ancho de papel configurable (PR #17):** Se añadió el soporte para ancho configurable (58 mm / 32 caracteres y 80 mm / 48 caracteres) guardado en caliente en el `config.json` del agente y respetado tanto en ESC-POS como en el fallback de navegador (`recibo-termico.tsx`).
6. **Fallback por navegador** pulido (ticket 58/80 mm, doc de `--kiosk-printing`). Piso universal para PCs donde no se instale el agente.
7. **Envío opcional de ticket por WhatsApp — HECHO.** Se implementó el formateo legible (Markdown) y el envío gratuito directo del ticket a través de redirección a `wa.me/52{telefono}` al cobrar de mostrador exitosamente.
8. **(Restaurante, futuro)** ruteo multi-área. *(Opus 4.8 · Extra.)*

**Primer hito físico (pendiente):** imprimir un ticket real desde la app web a una impresora real. Todo el software (pasos 1-4 mergeados + agente Go del paso 5a) está probado sin hardware (mock TCP para red, ESC-POS byte-exacto para USB). Para la prueba física ayuda saber si la impresora del piloto es USB o de red — la **foto de la etiqueta** sirve para eso, no para la arquitectura (que ya es agnóstica). Con el `.exe` de Go, la prueba se hace en la propia PC de la tienda (incluida Win7) sin instalar Node ni .NET.

---

## 7. Decisiones cerradas aquí
- **Impresión = agente local propio + fallback por navegador**, ambos desde el arranque. El **fallback por navegador es el piso universal** (corre en cualquier PC, incluida Windows 7, con `window.print()` del recibo térmico); el **agente es la capa de mejora** (silencioso, ESC-POS crudo, cajón) donde se pueda instalar.
- **Motor del agente de Windows = Go (decisión 5-jul-2026).** El agente Node de los PRs #11/#13 **no corre en Windows 7** (Node abandonó Win7 en 2020) — y el objetivo es que **hasta la PC más vieja tenga la experiencia completa**, no un fallback de segunda. Se **reescribe el agente de Windows en Go** (compilado con **Go 1.20**, la última versión que soporta Win7/8/10/11): produce **un solo `.exe` estático sin dependencias de runtime** (ni Node ni .NET), para `windows/amd64` **y** `windows/386` (Win7 de 32 bits). Mismo **contrato HTTP** que el agente Node (`/salud`, `/impresoras`, `/imprimir`, mismo JSON, mismo token, loopback `127.0.0.1`) → **la app no cambia**. El agente Node queda como **prototipo de referencia** (se porta su lógica 1:1: ESC-POS, ruteo red/USB, token, CORS, validación). Descartado **.NET Framework** como motor (depende de que el framework esté presente; Go es "copiar y correr"). *(Detalle del porqué: [ESTADO_DEL_PROYECTO.md](../_meta/ESTADO_DEL_PROYECTO.md) bitácora 5-jul.)*
- **Agente en loopback `127.0.0.1`** para esquivar el Local Network Access de Chrome.
- **Host = app de escritorio en la PC del mostrador** (no Raspberry Pi por default).
- **No PrintNode** (rompe offline), **no QZ Tray** (Java + certificado de pago).
- **USB por spooler RAW de Windows, red por TCP:9100.** Cajón por pulso ESC/POS. Payload con `area` desde el día 1.

## Documentos relacionados
- [Hardware_Perifericos_e_Impresion.md](Hardware_Perifericos_e_Impresion.md) — impresoras compatibles y **formatos/plantillas de ticket** (§4).
- [Arquitectura_Tecnica.md](Arquitectura_Tecnica.md) — §6 offline, §7 impresión (este doc lo detalla y cierra su decisión abierta).
- [../06-entrega/Backlog_Piloto_Comercio.md](../06-entrega/Backlog_Piloto_Comercio.md) — Sprint 6 (impresión + panel del dueño).
- [../00-equipo/Guia_de_Prompts_para_Code.md](../00-equipo/Guia_de_Prompts_para_Code.md) — formato + modelo·nivel para los prompts de construcción del agente.

## Fuentes (investigación externa, 3-jul-2026)
- Chrome Local Network Access / loopback exento: [developer.chrome.com/blog/local-network-access](https://developer.chrome.com/blog/local-network-access) · [chromestatus 5152728072060928](https://chromestatus.com/feature/5152728072060928)
- `node-thermal-printer` (ESC/POS, USB/red/cajón): [npmjs.com/package/node-thermal-printer](https://www.npmjs.com/package/node-thermal-printer)
- QZ Tray (Java + certificado para silencioso): [qz.io/docs/licensing](https://qz.io/docs/licensing) · [qz.io/docs/faq](https://qz.io/docs/faq)
- Node como servicio de Windows: [github.com/coreybutler/node-windows](https://github.com/coreybutler/node-windows)
