# Agente de impresión ENSOULVE — versión Go (Windows 7 → 11)

Reescritura en **Go** del agente de impresión ([`../agente/`](../agente/), Node
+ TypeScript). Mismo trabajo, mismo contrato HTTP, pero compilado a **un solo
`.exe` estático sin dependencias de runtime** (ni Node, ni .NET, ni PowerShell):
se **copia y corre** en cualquier PC Windows, **incluida Windows 7** (la PC de la
tienda del piloto), donde Node ya no arranca.

> **Por qué existe.** Node abandonó Windows 7 en 2020; el agente Node de los PRs
> #11/#13 no corre ahí. La decisión del 5-jul-2026
> ([`../docs/03-tecnico/Arquitectura_de_Impresion.md`](../docs/03-tecnico/Arquitectura_de_Impresion.md)
> §7) fue reescribir el agente de Windows en **Go 1.20** (la última versión del
> toolchain con soporte Win7/8/10/11) → un binario que le da la experiencia
> completa (ESC-POS crudo silencioso, cajón, USB o red) hasta a la PC más vieja.
> El agente Node **queda como referencia** (no se borró); su lógica se portó 1:1.

El **contrato HTTP es idéntico** al del agente Node, así que **la app no cambia**
(mismo `/salud`, `/impresoras`, `/imprimir`, mismo JSON, mismo token, loopback
`127.0.0.1`). El renderizado ESC-POS se verificó **byte por byte** contra la
salida real de `node-thermal-printer` (ver `internal/agente/escpos_test.go`).

> **Experiencia de un clic (paso 5b).** Ya no hace falta editar `config.json` ni
> `localStorage` a mano: hay un **instalador** ([`instalador/agente.iss`](instalador/agente.iss),
> Inno Setup) que registra el agente como **servicio de Windows** con auto-arranque,
> y en la app (**Configuración → Impresora**) un botón **"Conectar"** que **empareja
> solo** (genera un token, `POST /emparejar`) y **elige la impresora** (`POST
> /configurar`). Dos endpoints nuevos habilitan esto; el resto (`/salud`,
> `/impresoras`, `/imprimir`) no cambia. Ver "Instalación de un clic" abajo.

---

## Cómo funciona

```
                                                    transporte "red":
App web (/cobro) --POST /imprimir (TicketVenta)--> Agente --ESC-POS TCP--> Impresora de red :9100
                                                   (127.0.0.1)
                                                    transporte "usb":
                                                          '------ ESC-POS RAW (spooler Windows) --> Impresora USB instalada
```

- Escucha **solo en loopback `127.0.0.1`** (`net.Listen("tcp","127.0.0.1:<puerto>")`,
  nunca en la IP de la LAN). Loopback está exento del Local Network Access de
  Chrome, así que la app HTTPS lo llama sin prompt ni mixed-content. Sin `admin`,
  sin `urlacl` (por eso un `TcpListener` propio, no `HttpListener`).
- El **render ESC-POS es común** a los dos transportes (`internal/agente/escpos.go`);
  solo cambia por dónde salen los bytes, ruteado por `config.transporte`.
- Seguridad: loopback + **CORS** restringido a `origenesPermitidos` + **token por
  instalación** en `/imprimir`, `/impresoras` y `/configurar`. El token lo fija el
  **emparejamiento** (`POST /emparejar`, solo desde un Origin permitido). Un token
  **vacío** (agente recién instalado, sin emparejar) **no autoriza a nadie** → esos
  endpoints responden `401` hasta que la app empareje.

### USB = spooler RAW de Windows, nativo

El transporte USB usa el **spooler de Windows en modo RAW** por `winspool.drv`
(`OpenPrinter` → `StartDocPrinter` datatype **`RAW`** → `StartPagePrinter` →
`WritePrinter` → …). Es el mismo mecanismo del agente Node, pero en Go se llama
`winspool.drv` **directo por `syscall`** (stdlib) — sin lanzar `powershell.exe`,
sin base64, sin proceso hijo. `GET /impresoras` lista las impresoras instaladas
con `EnumPrinters` (equivalente al `Get-CimInstance Win32_Printer` del Node).

- **RAW de verdad:** los bytes ESC-POS llegan **verbatim** a la impresora, sin el
  re-render del driver (que los destrozaría).
- **Sin drivers por marca:** usa la impresora instalada de Windows por su nombre;
  funciona con cualquiera que tenga driver en esa PC.
- **Casi sin dependencias:** el transporte (winspool) es stdlib puro (`syscall`);
  la única dependencia externa es `golang.org/x/sys/windows/svc` (módulo oficial de
  Go) para el **servicio de Windows**. CGO desactivado → el `.exe` es **estático**
  y no arrastra runtime.

---

## Para Jesús — usar el agente en una PC de la tienda (Modo Rápido / Sin USB)

Para realizar pruebas rápidas en la tienda del papá hoy, **no necesitas llevar el agente en una memoria USB ni configurar archivos a mano**. El sistema web se encarga de todo el proceso de descarga y emparejamiento:

1. **Abre la Web de Brasa** en la PC de la tienda (en Windows 7 utiliza **Firefox ESR 115** para máxima compatibilidad).
2. Navega a **Configuración → Impresora**. Al detectar que el agente no está corriendo localmente, la web te presentará los enlaces de descarga directa.
3. **Descarga el ejecutable** según el tipo de Windows de la PC:
   - **Windows 64 bits (Recomendado)** para sistemas modernos.
   - **Windows 32 bits (Windows 7 / Viejo)** para PCs antiguas de 32 bits.
4. Abre la carpeta de descargas de la PC y **haz doble clic** sobre el archivo `.exe` descargado.
   - Se abrirá una ventana de comandos (consola) de Windows indicando que el agente está activo y escuchando en `http://127.0.0.1:9430`.
   - **Importante**: Mantén esta ventana abierta (puedes minimizarla) para procesar las impresiones.
5. Regresa al navegador y haz clic en **"Ya lo inicié, reintentar"**. El sistema detectará el agente y mostrará el botón **"Conectar"**.
6. Haz clic en **Conectar**. La app generará de manera segura un token único de instalación y emparejará el agente local (`POST /emparejar`), guardándolo directamente en su archivo `config.json`.
7. Elige el transporte (**USB** o **Red**):
   - Si eliges **USB**, selecciona la impresora térmica instalada de la lista que te cargará el agente de forma automática.
   - Si eliges **Red**, escribe la IP de la impresora.
8. Pulsa **Guardar impresora** (`POST /configurar`) y listo. Ya puedes realizar ventas de prueba desde `/cobro`.

---

## Configuración Manual (Alternativa)

Si por algún motivo necesitas configurar el agente escribiendo el archivo de configuración a mano:

1. **Copia dos archivos** a una carpeta cualquiera de la PC (p. ej. `C:\ensoulve\`):
   - el `.exe` que toque (`agente-impresion-amd64.exe` o `agente-impresion-386.exe`).
   - **`config.json`** (copia `config.example.json` y renómbralo).
2. **Edita `config.json`** al lado del `.exe` (el agente lo lee **de su misma carpeta**, no importa desde dónde lo ejecutes):
   - `transporte`: `"red"` (impresora de red) o `"usb"` (impresora de Windows).
   - Si **red**: `impresora.ip` (y `puerto` si no es 9100).
   - Si **usb**: `impresoraUsb` = el **nombre exacto** de la impresora. Para listar los nombres instalados en el sistema, puedes arrancar el agente y visitar `http://127.0.0.1:9430/impresoras` (requiere el token de seguridad en el encabezado `x-agente-token`).
   - `anchoPapel`: **58** u **80** (mm) — el ancho FÍSICO del rollo de esa impresora. Ajuste por instalación, no un valor fijo: cada tienda pone el suyo. Default 80 si se omite.
   - `token`: pon un token alfanumérico único.
   - `origenesPermitidos`: incluye `"http://localhost:3000"` y tu URL de producción en internet (ej. `"https://brasa.ensoulve.com"`).
   - Se puede editar con el **Bloc de notas** (el agente tolera la marca BOM de Notepad).
3. **Doble-clic al `.exe`** para correr en modo consola. La app lo detectará solo al usar el token correspondiente.

### `config.json` — campos

```jsonc
{
  "puerto": 9430,                    // puerto del agente en loopback
  "transporte": "red",               // "red" o "usb"
  "impresora": { "ip": "192.168.1.50", "puerto": 9100 }, // si transporte="red"
  "impresoraUsb": "EPSON TM-T20III Receipt",             // si transporte="usb"
  "anchoPapel": 80,                  // 58 o 80 (mm) — ancho físico del rollo, por instalación
  "origenesPermitidos": [
    "http://localhost:3000",
    "https://ensoulve-brasa.ensoulve.workers.dev"
  ],
  "token": "pon-aqui-un-token-unico" // la app lo manda en cada trabajo
}
```

También se puede sobreescribir por variables de entorno (útil para el instalador):
`AGENTE_PUERTO`, `AGENTE_TRANSPORTE` (`red`/`usb`), `IMPRESORA_IP`,
`IMPRESORA_PUERTO`, `IMPRESORA_USB`, `AGENTE_ANCHO_PAPEL` (`58`/`80`),
`AGENTE_ORIGENES` (separadas por coma), `AGENTE_TOKEN`, `AGENTE_CONFIG` (ruta a
otro archivo de config). El entorno gana sobre el archivo, y el archivo sobre
los valores por defecto.

**Dónde vive `config.json`** (de mayor a menor prioridad): `AGENTE_CONFIG` >
`%ProgramData%\ENSOULVE\agente\config.json` **si existe** (modo servicio: Program
Files es solo-lectura para el servicio, por eso el config va en ProgramData) >
`config.json` **junto al `.exe`** (modo portable/dev). El emparejamiento y la
elección de impresora reescriben ese mismo archivo.

### Endpoints

- `GET /salud` → `{ ok, servicio, version }`. Health-check. **Sin token.**
- `GET /impresoras` → `{ ok, impresoras: string[] }`. Impresoras instaladas del
  SO. Header `x-agente-token`. Respuestas: `200`, `401` (token), `403` (origen).
- `POST /imprimir` → body = `TicketVenta` (JSON). Header `x-agente-token`. Manda
  el ESC-POS al transporte configurado. Respuestas: `200`
  (`{ ok, folio, bytes, transporte }`), `401`, `403`, `400` (ticket inválido),
  `502` (no se pudo hablar con la impresora, incl. "USB sin impresora configurada").
- `POST /emparejar` → body `{ "token": "<str>" }`. Fija el token compartido y lo
  guarda en `config.json` (escritura **atómica**). **NO** exige token (lo está
  estableciendo) pero **SÍ** un **Origin de navegador permitido** (sin Origin o no
  permitido → `403`). Así la app empareja sola. Respuestas: `200` (`{ ok }`), `403`, `400`.
- `POST /configurar` → body `{ "transporte":"usb"|"red", "impresoraUsb"?, "impresora"?:{ip,puerto}, "anchoPapel"?:58|80 }`.
  Exige token. Elige transporte/impresora/ancho de papel **en caliente** y lo persiste
  (campos omitidos conservan su valor anterior). Respuestas: `200` (`{ ok }`), `401`,
  `400` (transporte o anchoPapel inválido).

---

## Instalación de un clic (recomendado): instalador + servicio

En vez de copiar el `.exe` a mano, para el piloto se usa un **instalador** que deja
el agente corriendo como **servicio de Windows** (arranca solo al prender la PC, sin
ventana) y luego se **conecta desde la app con un clic**.

### 1. Compilar el instalador (una vez, quien libera la versión)

Necesita **Inno Setup 6** (<https://jrsoftware.org/isdl.php>) y los binarios ya
compilados (`build.ps1`). Luego:

```powershell
powershell -ExecutionPolicy Bypass -File build.ps1        # genera dist\*.exe
"C:\Program Files (x86)\Inno Setup 6\ISCC.exe" instalador\agente.iss
# -> instalador\Output\ensoulve-agente-impresion-setup.exe   (artefacto, fuera de git)
```

El script ([`instalador/agente.iss`](instalador/agente.iss)) instala `agente.exe`
en `C:\Program Files\ENSOULVE\Agente\` (el binario de la arquitectura correcta),
crea `%ProgramData%\ENSOULVE\agente\config.json` (orígenes de la app, transporte
`red`, **token vacío** — lo fija el emparejamiento), **registra e inicia el
servicio** (`agente.exe install` + `start`), y **desinstala limpio** (stop +
uninstall + borra la config).

### 2. Instalar en la PC de la tienda (Jesús)

Doble-clic al `...-setup.exe` → Sí a la elevación (UAC) → siguiente. Listo: el
servicio queda corriendo y en auto-arranque. **No hay que tocar `config.json`.**

### 3. Conectar desde la app (un clic)

En la app: **Configuración → Impresora**.
- Si no hay agente → botón **"Descargar agente de impresión"** (el instalador) +
  "ya lo instalé, reintentar".
- Con el agente instalado (sin emparejar) → botón **"Conectar"**: la app genera un
  token, lo fija en el agente (`/emparejar`) y lo guarda; luego muestra la lista de
  impresoras (USB) o un campo de IP (red), y **SIEMPRE** un selector **58 mm / 80 mm**
  (el ancho del rollo de esa impresora — cada tienda pone el suyo) → **"Guardar
  impresora"** (`/configurar`).
- Estado final: **"Impresora conectada: <nombre> · <ancho>mm"** con opción **"Cambiar"**.

Sin teclear tokens ni puertos. Al cobrar, imprime en silencio (con corte y cajón).

### Modo servicio y subcomandos

El mismo `.exe` sirve para todo (lo usa el instalador; útil para depurar):

```
agente.exe            corre como servicio si lo lanzó Windows, o en consola (dev)
agente.exe install    registra el servicio con auto-arranque   [Administrador]
agente.exe uninstall  detiene y elimina el servicio            [Administrador]
agente.exe start      inicia el servicio                       [Administrador]
agente.exe stop       detiene el servicio                      [Administrador]
```

`agente.exe` sin argumentos detecta con `svc.IsWindowsService()`: bajo el
Administrador de Servicios corre como servicio (LocalSystem); en una consola normal
corre en primer plano con el banner (modo portable/dev de siempre).

---

## Compilar (los dos targets)

Requiere **Go 1.20** en el `PATH` (la última versión con soporte Windows 7).
Descarga: <https://go.dev/dl/> → `go1.20.14`.

```powershell
# Windows (PowerShell)
powershell -ExecutionPolicy Bypass -File build.ps1
```

```bash
# Cualquier SO (bash) — cross-compila a Windows
./build.sh
```

Ambos scripts producen en `dist/` (fuera de git):

```
agente-impresion-amd64.exe   # Windows 64 bits (7/8/10/11)
agente-impresion-386.exe     # Windows 32 bits (Win7 viejo)
mock-impresora-amd64.exe     # impresora de red simulada (para probar sin hardware)
mock-impresora-386.exe
```

Detalles del build: `CGO_ENABLED=0` (binario estático puro), `GOOS=windows`,
`GOARCH=amd64` y `386`, `-trimpath -ldflags "-s -w"`. Una sola dependencia de
build (`golang.org/x/sys` v0.15.0, pineada y resuelta por checksum en `go.sum`);
la primera compilación la baja del proxy de módulos (después queda en la caché de
Go). El binario resultante sigue siendo **estático** (CGO off) y sin runtime.

---

## Probar

### Automático, SIN impresora (lo que corre en CI)

```powershell
go vet ./...
go test ./...
```

Cubre (paridad con las pruebas del agente Node, más dos de "byte a byte"):

- **ESC-POS byte por byte** (`escpos_test.go`): el render de un `TicketVenta`
  coincide **exactamente** (hex completo) con la salida real de
  `node-thermal-printer`, incluyendo negocio, folio, fecha, líneas, subtotal/TOTAL,
  cambio, **pulso de cajón** (`ESC p`) solo en efectivo, y **corte** (`GS V`)
  siempre. Más el formato de dinero y fecha (`es-MX`).
- **Ancho de papel** (`escpos_test.go`): `AnchoCaracteres(80)==48`,
  `AnchoCaracteres(58)==32` (y cualquier valor no reconocido cae a 48); el
  `drawLine()` de un ticket renderizado a 58mm/80mm trae exactamente 32/48
  guiones (ni más ni menos); el plegado de texto (`println`) nunca produce una
  línea más larga que el ancho elegido.
- **Integración por RED** (`servidor_test.go`): un mock TCP en loopback recibe
  exactamente el ESC-POS esperado; `/salud` ok; sin token → `401`; token malo →
  `401`; origen no permitido → `403`; JSON malo → `400`; ticket sin líneas → `400`.
- **Ruteo red-vs-USB** (`usb_test.go`, con el envío stubbeado): `usb` va a la
  impresora seleccionada; `red` va por red; `usb` sin `impresoraUsb` → `502`;
  `/impresoras` con/sin token.
- **Config** (`config_test.go`): archivo, defaults, el entorno gana al archivo,
  transporte inválido cae a `red`, `anchoPapel` inválido cae a 80, y **tolera
  BOM** (Notepad).
- **Emparejar/configurar** (`emparejar_test.go`): token vacío no autoriza a
  nadie; `/emparejar` fija el token (exige Origin permitido); `/configurar`
  aplica y persiste transporte/impresora/**anchoPapel** en caliente, rechaza
  `anchoPapel` inválido (`400`), y conserva el ancho ya elegido si el body de un
  `/configurar` posterior no lo incluye.

### Manual, con el `.exe` real (sin impresora)

En una terminal, levanta el mock:

```powershell
dist\mock-impresora-amd64.exe          # simula la impresora en 127.0.0.1:9100
```

En una carpeta con `config.json` (transporte `red`, `impresora.ip` `127.0.0.1`,
`token` `demo`), corre el agente y mándale un ticket:

```powershell
dist\agente-impresion-amd64.exe        # lee config.json de SU carpeta

# En otra terminal:
curl http://127.0.0.1:9430/salud
curl -H "x-agente-token: demo" http://127.0.0.1:9430/impresoras
curl -X POST http://127.0.0.1:9430/imprimir -H "content-type: application/json" -H "x-agente-token: demo" -d "@ticket.json"
```

El mock imprime en su consola el ticket recibido.

Se verificó así con el `.exe` real (amd64) en Windows: `/salud` → `200`;
`/impresoras` → las impresoras reales del equipo (`EnumPrinters`); `/imprimir` →
`200` y el mock recibió el ESC-POS **byte-idéntico** al golden (652 bytes);
`401` sin token y `403` con origen no permitido. Falta la prueba física contra
una térmica real (USB y red) — para Jesús.

---

## Estructura

```
agente-go/
  cmd/
    agente/main.go            # entrypoint: subcomandos + consola/servicio
    agente/service_windows.go # servicio de Windows (svc/mgr/eventlog) + install/…
    agente/service_other.go   # stubs de servicio para no-Windows
    mock-impresora/main.go    # impresora de red simulada (dev/pruebas)
  internal/agente/
    tipos.go                  # TicketVenta (portado del tipo de la app)
    config.go                 # config.json (ProgramData/exe-dir) + entorno + escritura atómica
    arranque.go               # Preparar(): resuelve config, listener loopback, http.Server
    formato.go                # dinero/fecha (réplica es-MX de la app)
    cp1252.go                 # codificación Windows-1252 (como iconv-lite)
    escpos.go                 # TicketVenta -> bytes ESC-POS [común a red y USB]
    validar.go                # valida el cuerpo del POST (no confía en el cliente)
    impresora.go              # despachador: rutea a red o USB según config
    impresora_red.go          # transporte red: TCP a IP:9100
    impresora_usb_windows.go  # transporte USB: winspool RAW + EnumPrinters (Windows)
    impresora_usb_other.go    # stub USB para no-Windows (compila/testea en cualquier SO)
    servidor.go               # HTTP: /salud /impresoras /imprimir /emparejar /configurar
    *_test.go                 # pruebas (ESC-POS byte a byte, servidor, ruteo, config, emparejar)
  instalador/
    agente.iss                # instalador Inno Setup (servicio + config en ProgramData)
    config.default.json       # config semilla (token vacío) que instala en ProgramData
  config.example.json         # plantilla (sin secretos)
  build.ps1 / build.sh        # build reproducible de los dos targets
  .gitignore                  # *.exe, config.json, instalador/Output/ fuera de git
```

## Diferencias con el agente Node (a propósito)

- **USB nativo, sin PowerShell.** El Node lanzaba `powershell.exe` con un P/Invoke;
  aquí se llama `winspool.drv` directo por `syscall`. Mismo resultado (RAW por el
  spooler), sin proceso hijo ni base64. Empaqueta aún más limpio.
- **Tolera BOM en `config.json`.** Si se edita en Notepad (que agrega BOM), el
  agente lo quita antes de parsear en vez de tronar al arrancar.
- **Servicio de Windows nativo** (`golang.org/x/sys/windows/svc`), no `node-windows`
  ni NSSM. El mismo `.exe` se instala como servicio y se auto-arranca.
- **Un `.exe` estático**, no `tsx`/Node. El `.exe` está **fuera de git**
  (artefacto); se genera con `build.ps1`/`build.sh`.
