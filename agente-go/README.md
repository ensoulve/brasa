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
  instalación** en `/imprimir` y `/impresoras`.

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
- **Sin dependencias:** solo stdlib de Go (`syscall`), CGO desactivado → el `.exe`
  es estático y no arrastra nada.

---

## Para Jesús — usar el agente en una PC de la tienda

1. **Copia dos archivos** a una carpeta cualquiera de la PC (p. ej. `C:\ensoulve\`):
   - el `.exe` que toque:
     - **`agente-impresion-amd64.exe`** para Windows de **64 bits** (7/8/10/11), o
     - **`agente-impresion-386.exe`** para Windows de **32 bits** (Win7 viejo).
     - ¿No sabes? Configuración → Sistema → Acerca de → "Tipo de sistema". Si
       dice x64 usa `amd64`; si dice x86 usa `386`. El de 32 bits (`386`) corre
       también en 64 bits, así que ante la duda, ese.
   - **`config.json`** (copia `config.example.json`, renómbralo y edítalo).
2. **Edita `config.json`** al lado del `.exe` (el agente lo lee **de su misma
   carpeta**, no importa desde dónde lo abras):
   - `transporte`: `"red"` (impresora de red) o `"usb"` (impresora instalada).
   - Si **red**: `impresora.ip` (y `puerto` si no es 9100).
   - Si **usb**: `impresoraUsb` = el **nombre exacto** de la impresora. Para ver
     los nombres, arranca el agente y abre en el navegador de esa PC o con `curl`:
     `http://127.0.0.1:9430/impresoras` con el header `x-agente-token`.
   - `token`: pon uno **único** (el mismo que la app tenga configurado).
   - `origenesPermitidos`: deja `http://localhost:3000` (dev) **y** el dominio de
     producción. Un origen de más no abre ninguna puerta.
   - Se puede editar en el **Bloc de notas** sin problema (el agente tolera el BOM
     que Notepad suele agregar).
3. **Doble-clic al `.exe`.** Se abre una ventana de consola que dice
   `Agente de impresión ENSOULVE escuchando en http://127.0.0.1:9430`. Déjala
   abierta (es el agente corriendo). La app lo detecta solo e imprime en silencio.

> Esto es el "paso 5a" del plan (llevar el `.exe` a la tienda sin depender de la
> laptop). El instalador + servicio de auto-arranque (que lo levante solo al
> prender la PC, sin ventana) es el paso 5b, después.

### `config.json` — campos

```jsonc
{
  "puerto": 9430,                    // puerto del agente en loopback
  "transporte": "red",               // "red" o "usb"
  "impresora": { "ip": "192.168.1.50", "puerto": 9100 }, // si transporte="red"
  "impresoraUsb": "EPSON TM-T20III Receipt",             // si transporte="usb"
  "origenesPermitidos": [
    "http://localhost:3000",
    "https://ensoulve-brasa.ensoulve.workers.dev"
  ],
  "token": "pon-aqui-un-token-unico" // la app lo manda en cada trabajo
}
```

También se puede sobreescribir por variables de entorno (útil para el instalador):
`AGENTE_PUERTO`, `AGENTE_TRANSPORTE` (`red`/`usb`), `IMPRESORA_IP`,
`IMPRESORA_PUERTO`, `IMPRESORA_USB`, `AGENTE_ORIGENES` (separadas por coma),
`AGENTE_TOKEN`, `AGENTE_CONFIG` (ruta a otro archivo de config). El entorno gana
sobre el archivo, y el archivo sobre los valores por defecto.

### Endpoints

- `GET /salud` → `{ ok, servicio, version }`. Health-check. **Sin token.**
- `GET /impresoras` → `{ ok, impresoras: string[] }`. Impresoras instaladas del
  SO. Header `x-agente-token`. Respuestas: `200`, `401` (token), `403` (origen).
- `POST /imprimir` → body = `TicketVenta` (JSON). Header `x-agente-token`. Manda
  el ESC-POS al transporte configurado. Respuestas: `200`
  (`{ ok, folio, bytes, transporte }`), `401`, `403`, `400` (ticket inválido),
  `502` (no se pudo hablar con la impresora, incl. "USB sin impresora configurada").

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
`GOARCH=amd64` y `386`, `-trimpath -ldflags "-s -w"`. **Sin dependencias
externas** (`go.mod` no tiene `require`): todo es stdlib, así que `go build` es
reproducible y offline.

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
- **Integración por RED** (`servidor_test.go`): un mock TCP en loopback recibe
  exactamente el ESC-POS esperado; `/salud` ok; sin token → `401`; token malo →
  `401`; origen no permitido → `403`; JSON malo → `400`; ticket sin líneas → `400`.
- **Ruteo red-vs-USB** (`usb_test.go`, con el envío stubbeado): `usb` va a la
  impresora seleccionada; `red` va por red; `usb` sin `impresoraUsb` → `502`;
  `/impresoras` con/sin token.
- **Config** (`config_test.go`): archivo, defaults, el entorno gana al archivo,
  transporte inválido cae a `red`, y **tolera BOM** (Notepad).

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
    agente/main.go            # entrypoint: carga config, escucha en loopback
    mock-impresora/main.go    # impresora de red simulada (dev/pruebas)
  internal/agente/
    tipos.go                  # TicketVenta (portado del tipo de la app)
    config.go                 # defaults + config.json (junto al .exe) + entorno
    formato.go                # dinero/fecha (réplica es-MX de la app)
    cp1252.go                 # codificación Windows-1252 (como iconv-lite)
    escpos.go                 # TicketVenta -> bytes ESC-POS [común a red y USB]
    validar.go                # valida el cuerpo del POST (no confía en el cliente)
    impresora.go              # despachador: rutea a red o USB según config
    impresora_red.go          # transporte red: TCP a IP:9100
    impresora_usb_windows.go  # transporte USB: winspool RAW + EnumPrinters (Windows)
    impresora_usb_other.go    # stub USB para no-Windows (compila/testea en cualquier SO)
    servidor.go               # HTTP: /salud, /impresoras, /imprimir; CORS + token
    *_test.go                 # pruebas (ESC-POS byte a byte, servidor, ruteo, config)
  config.example.json         # plantilla (sin secretos)
  build.ps1 / build.sh        # build reproducible de los dos targets
  .gitignore                  # *.exe y config.json fuera de git (artefacto / secreto)
```

## Diferencias con el agente Node (a propósito)

- **USB nativo, sin PowerShell.** El Node lanzaba `powershell.exe` con un P/Invoke;
  aquí se llama `winspool.drv` directo por `syscall`. Mismo resultado (RAW por el
  spooler), sin proceso hijo ni base64. Empaqueta aún más limpio.
- **Tolera BOM en `config.json`.** Si se edita en Notepad (que agrega BOM), el
  agente lo quita antes de parsear en vez de tronar al arrancar.
- **Un `.exe` estático**, no `tsx`/Node. El `.exe` está **fuera de git**
  (artefacto); se genera con `build.ps1`/`build.sh`.
