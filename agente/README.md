# Agente de impresión ENSOULVE — v1 (red + USB)

Programa local que imprime los tickets de ENSOULVE Brasa en una impresora
térmica, por **red** (ESC-POS por TCP:9100) o por **USB** (impresora instalada
de Windows, en modo RAW). Es el "puente" que la nube necesita para hablarle a
una impresora local: el navegador no puede abrir sockets TCP crudos ni tocar el
spooler, este agente sí. Ver la arquitectura completa en
[`../docs/03-tecnico/Arquitectura_de_Impresion.md`](../docs/03-tecnico/Arquitectura_de_Impresion.md).

> **Alcance de esta versión:** red (paso 2) **y USB** (paso 3). La app ya está
> integrada — health-check + `POST /imprimir` con fallback al navegador si el
> agente no responde (paso 4, ver `src/lib/impresion/imprimir.ts` en la raíz
> del repo). Quedan pendientes: la UI completa de configuración/autodetección y
> el instalador/servicio de Windows (paso 5). Ambos transportes ya imprimen de
> punta a punta y son verificables **sin impresora física** (red con un mock
> TCP, USB con stub del envío RAW).

## Cómo funciona

```
                                                    transporte "red":
App web (/cobro) --POST /imprimir (TicketVenta)--> Agente --ESC-POS TCP--> Impresora de red :9100
                                                   (127.0.0.1)
                                                    transporte "usb":
                                                          '------ ESC-POS RAW (spooler Windows) --> Impresora USB instalada
```

- Escucha **solo en loopback `127.0.0.1`** (nunca en la IP de la LAN). Loopback
  está exento del Local Network Access de Chrome, así que la app HTTPS lo llama
  sin prompt ni mixed-content.
- El **render ESC-POS es común** a los dos transportes (`src/escpos.ts`); solo
  cambia por dónde salen los bytes (`src/impresora-red.ts` / `src/impresora-usb.ts`),
  ruteado por `src/impresora.ts` según `config.transporte`.
- El contrato del ticket (`TicketVenta`) **no se duplica**: se reutiliza el
  mismo tipo que arma la app (`src/lib/impresion/ticket.ts`) vía
  [`src/tipos.ts`](src/tipos.ts). Si la app cambia la forma del ticket, el
  agente deja de compilar hasta alinearse.
- Seguridad (§3.5): loopback + CORS restringido a los orígenes de la app +
  **token por instalación** en `/imprimir` y `/impresoras`.

## Método de impresión USB (decisión)

USB usa el **spooler de Windows en modo RAW**, invocado desde Node lanzando
`powershell.exe` con un P/Invoke a `winspool.drv` (`OpenPrinter` →
`StartDocPrinter` con datatype **`RAW`** → `WritePrinter` → …). Es el patrón
"RawPrinterHelper" documentado por Microsoft, portado a PowerShell.

**Por qué este método y no un addon nativo** (`printer`, `@thiagoelg/node-printer`):

- **Empaqueta limpio.** El agente se empaquetará como binario de Windows (Node
  SEA / pkg, ver §3.1). Un addon nativo (node-gyp / prebuilds) es justo lo que
  rompe o complica ese empaquetado. Este método **no tiene dependencias
  nativas**: solo lanza `powershell.exe`, presente en todo Windows. El binario
  final no lleva nada extra que bundlear.
- **RAW de verdad.** El datatype `RAW` del spooler garantiza que los bytes
  ESC-POS lleguen **verbatim** a la impresora, sin pasar por el renderizado de
  texto/gráficos del driver (que los destrozaría).
- **Sin drivers por marca.** Usa la impresora ya instalada en Windows por su
  **nombre**; funciona con cualquiera que tenga driver en esa PC.

Detalles: los bytes viajan a PowerShell en base64 por variable de entorno (un
ticket pesa < 1 KB, muy por debajo del límite de 32 KB de una variable de
entorno en Windows) — sin archivo temporal que limpiar ni inyección en la línea
de comandos. Costo aceptado: cada impresión lanza un proceso de PowerShell que
compila el P/Invoke (~200-400 ms), imperceptible frente al spool físico de un
ticket.

## Requisitos

- Node.js ≥ 20.
- **Red:** impresora térmica accesible por IP en la red local (RAW/JetDirect, :9100).
- **USB:** Windows, con la impresora **instalada** (su driver) y su nombre exacto.

## Instalar

```bash
cd agente
npm install
```

## Configurar

Copia el ejemplo y edítalo (el archivo real está gitignored — trae el token):

```bash
cp config.example.json config.json
```

```jsonc
{
  "puerto": 9430,                    // puerto del agente en loopback
  "transporte": "red",               // "red" o "usb"
  "impresora": { "ip": "192.168.1.50", "puerto": 9100 },  // se usa si transporte="red"
  "impresoraUsb": "EPSON TM-T20III Receipt",              // se usa si transporte="usb"
  "origenesPermitidos": [            // los orígenes de la app (CORS)
    "http://localhost:3000",
    "https://ensoulve-brasa.ensoulve.workers.dev"
  ],
  "token": "pon-aqui-un-token-unico" // la app lo manda en cada trabajo
}
```

**`transporte`** elige por dónde imprime:
- `"red"` (default) — usa `impresora.ip`/`impresora.puerto`. Es lo de siempre;
  una config vieja **sin** el campo `transporte` sigue funcionando igual (cae a
  `"red"`).
- `"usb"` — usa `impresoraUsb`, el **nombre exacto** de una impresora instalada
  en Windows. Consulta los nombres disponibles con `GET /impresoras` (abajo) o
  con `Get-Printer` en PowerShell.

También se puede sobreescribir por variables de entorno (útil para pruebas y
para el instalador): `AGENTE_PUERTO`, `AGENTE_TRANSPORTE` (`red`/`usb`),
`IMPRESORA_IP`, `IMPRESORA_PUERTO`, `IMPRESORA_USB` (nombre), `AGENTE_ORIGENES`
(separadas por coma), `AGENTE_TOKEN`, `AGENTE_CONFIG` (ruta a otro archivo de
config).

### `origenesPermitidos` (CORS): incluye SIEMPRE dev y producción

El navegador manda la cabecera `Origin` según desde dónde se cargó la página
de `/cobro` — no según a dónde apunta la petición (que siempre es
`http://127.0.0.1:<puerto>`, loopback). El agente compara ese `Origin` contra
`origenesPermitidos` y rechaza con `403` el que no esté en la lista. Como el
mismo agente en la PC del mostrador puede recibir trabajos tanto de la app
corriendo en local (`npm run dev`) como del sitio real desplegado, la lista
debe traer **los dos** orígenes a la vez — no es "uno u otro":

```jsonc
"origenesPermitidos": [
  "http://localhost:3000",                        // npm run dev (local)
  "https://ensoulve-brasa.ensoulve.workers.dev"    // producción (Cloudflare Workers)
]
```

Si el mostrador **solo** va a usar la app en producción (el caso normal de una
tienda ya en piloto), el origen de `localhost:3000` no hace daño dejarlo — un
origen de más en la lista no abre ninguna puerta, CORS solo permite lo que
esté explícitamente listado. Si cambia el dominio de producción (dominio
propio en vez de `*.workers.dev`, por ejemplo), hay que agregarlo aquí.

Nota aparte: peticiones **sin** cabecera `Origin` (un `curl`, un script, el
propio instalador) no pasan por este candado — pero `/imprimir` igual exige el
token. El candado real contra "cualquiera imprime" es el token, no CORS; CORS
solo evita que un sitio web ajeno intente llamarlo por su cuenta.

## Correr

```bash
npm start        # levanta el agente en http://127.0.0.1:<puerto>
npm run dev      # igual, recargando al guardar
```

Endpoints:

- `GET /salud` → `{ ok: true, servicio, version }`. Health-check para que la
  app detecte al agente. Sin token.
- `GET /impresoras` → `{ ok: true, impresoras: string[] }`. Lista las
  impresoras instaladas del SO (Windows) para elegir la USB en el setup. Header
  `x-agente-token: <token>`. Respuestas: `200`, `401` (token), `403` (origen).
- `POST /imprimir` → body = `TicketVenta`. Header `x-agente-token: <token>`.
  Renderiza el ESC-POS y lo manda al transporte configurado (red o USB).
  Respuestas: `200` (`{ ok, folio, bytes, transporte }`), `401` (token), `403`
  (origen no permitido), `400` (ticket inválido), `502` (no se pudo hablar con
  la impresora — incluye "USB seleccionado sin impresora configurada").

## Verificar / probar

### Automático, SIN impresora (lo que corre en CI)

```bash
npm run typecheck   # tsc estricto (incluye el tipo compartido de la app)
npm test            # pruebas contra un mock de impresora TCP
```

Las pruebas cubren:

- **ESC-POS correcto** (`test/escpos.test.ts`): un `TicketVenta` de ejemplo
  produce los bytes con negocio, folio, líneas, subtotal/total, forma de pago y
  **cambio**; **pulso de cajón** (`ESC p`) cuando la venta es en efectivo y
  **NO** cuando es tarjeta; **corte de papel** (`GS V`) siempre.
- **Integración por RED de punta a punta** (`test/servidor.test.ts`): se levanta
  un **mock de impresora** (servidor TCP en loopback que captura los bytes) y el
  servidor del agente; un `POST /imprimir` válido hace que el mock reciba
  exactamente el ESC-POS esperado (folio, negocio, corte, cajón). Además:
  `GET /salud` responde ok; sin token → `401`; token equivocado → `401`;
  origen no permitido → `403`; JSON malformado → `400`; ticket sin líneas →
  `400`.
- **Ruteo red-vs-USB y transporte USB** (`test/usb.test.ts`): con un **stub**
  del envío RAW (sin PowerShell ni impresora), confirma que con `transporte:"usb"`
  el ESC-POS correcto va a la **impresora seleccionada** (folio, negocio, corte,
  cajón), que con `transporte:"red"` va por red y no por USB (y viceversa), que
  `transporte:"usb"` sin `impresoraUsb` da `502`, y que `GET /impresoras`
  devuelve la lista (con token) o `401` (sin token).

### Manual, viendo lo que se manda (sin impresora)

En una terminal:

```bash
npm run mock-impresora    # simula la impresora en 127.0.0.1:9100
```

En otra, corre el agente apuntándolo al mock y mándale un ticket:

```bash
IMPRESORA_IP=127.0.0.1 IMPRESORA_PUERTO=9100 AGENTE_TOKEN=demo npm start
```

```bash
curl -s http://127.0.0.1:9430/salud
curl -s -X POST http://127.0.0.1:9430/imprimir \
  -H "content-type: application/json" \
  -H "x-agente-token: demo" \
  -d '{"area":"ticket","negocio":"TIENDA PILOTO","folio":"C1-000025","fecha":"2026-07-04T18:30:00.000Z","cajero":"Cajero Piloto","lineas":[{"nombre":"Coca cola","cantidad":1,"precioUnitario":1850,"importe":1850}],"subtotal":1850,"total":1850,"pagos":[{"forma":"efectivo","monto":1850,"recibido":5000,"cambio":3150}],"abrirCajon":true}'
```

El mock imprimirá en su consola el contenido del ticket recibido.

### Manual, con impresora de RED real (pendiente — para Abraham)

Cierra el "primer hito físico" del plan por red. No requiere cambios de código:

1. Conecta la impresora térmica a la red y averigua su **IP** (etiqueta, panel
   de la impresora, o el router). Confirma que soporta **RAW/JetDirect en el
   puerto 9100** (la mayoría de las Epson TM y compatibles lo hacen).
2. En `config.json`, pon `"transporte": "red"`, esa IP en `impresora.ip` (y
   `puerto` si no es 9100) y un `token` real.
3. `npm start`.
4. Manda el `curl` de arriba (con el token real y `http://127.0.0.1:<puerto>`).
   Debe **salir el ticket impreso** y, como `abrirCajon: true`, **abrirse el
   cajón** si hay uno conectado a la impresora por RJ11/RJ12.
5. Repite con `"abrirCajon": false` (o un pago con tarjeta) y confirma que el
   cajón **no** se abre.

### Manual, con impresora USB real (pendiente — para Abraham / "mañana")

La impresión USB se probó **sin hardware** hasta el nombre de la impresora
(stub del envío RAW) y se confirmó en esta máquina Windows que el mecanismo
real (PowerShell + winspool) corre: `GET /impresoras` lista las impresoras
instaladas, y un envío a un nombre inexistente falla con el error claro
esperado. Falta el envío físico a una térmica USB. Pasos (Windows):

1. Conecta la impresora térmica por USB y **instala su driver** (el de la marca,
   p. ej. Epson). Debe aparecer en *Configuración → Bluetooth y dispositivos →
   Impresoras y escáneres*.
2. Averigua su **nombre exacto**: corre el agente y consulta
   `curl -s -H "x-agente-token: demo" http://127.0.0.1:9430/impresoras`
   (o `Get-Printer | Select Name` en PowerShell). Copia el nombre tal cual.
3. En `config.json`, pon `"transporte": "usb"`, `"impresoraUsb": "<ese nombre>"`
   y un `token` real. `npm start` (el log debe decir `Transporte: USB … -> "<nombre>"`).
4. Manda el mismo `curl` de `POST /imprimir` de arriba. Debe **salir el ticket**
   y, con `abrirCajon: true`, **abrirse el cajón** conectado a la impresora.
   Repite con tarjeta / `abrirCajon:false` y confirma que el cajón **no** abre.
5. Si sale texto tipo `@...ESC...` o caracteres raros en vez del ticket, el
   driver **no** está imprimiendo en RAW — verifica que sea una impresora ESC-POS
   real (no una láser/tinta) y que el nombre sea el correcto.

Qué observar en el papel (red o USB): nombre del negocio centrado, folio +
fecha, cajero, las líneas con importe alineado a la derecha, subtotal/TOTAL, la
forma de pago con el cambio, y el corte de papel al final.

**Reportar:** modelo/marca de la impresora, transporte usado (red/USB), y una
foto del ticket. Con eso se valida el hito físico y se cierra el paso 3.

## Estructura

```
agente/
  src/
    index.ts          # entrypoint: carga config, levanta el servidor en loopback
    servidor.ts       # HTTP: /salud, /impresoras, /imprimir; CORS + token
    escpos.ts         # TicketVenta -> bytes ESC-POS (node-thermal-printer) [común]
    impresora.ts      # despachador: rutea a red o USB según config.transporte
    impresora-red.ts  # transporte red: envía los bytes por TCP a IP:9100
    impresora-usb.ts  # transporte USB: spooler RAW de Windows (PowerShell/winspool)
    validar.ts        # valida el cuerpo del POST (no confía en el cliente)
    config.ts         # defaults + config.json + entorno (transporte red/usb)
    formato.ts        # dinero/fecha (réplica del formato de la app)
    tipos.ts          # reexport SOLO de tipos de src/lib/impresion/ticket.ts (app)
  test/
    escpos.test.ts    # bytes ESC-POS correctos
    servidor.test.ts  # integración por red contra el mock (envío, token, CORS, validación)
    usb.test.ts       # ruteo red-vs-usb + transporte USB (stub) + /impresoras
    mock-impresora.ts # impresora TCP simulada (reusable + `npm run mock-impresora`)
    fixtures.ts       # TicketVenta de ejemplo
  config.example.json # plantilla (sin secretos)
```

## Notas de build

Este agente corre con `tsx` (TypeScript directo, sin paso de compilación a JS),
así que `npm run build` es el **type-check estricto** (`tsc --noEmit`) — esa es
la puerta de calidad. El empaquetado a binario de Windows + servicio de
auto-arranque es el paso 5 del plan, no de esta entrega.

El transporte USB se eligió **sin dependencias nativas** (solo lanza
`powershell.exe`, ver "Método de impresión USB" arriba) justamente para que ese
empaquetado futuro (Node SEA / pkg) quede limpio: no hay addon de node-gyp ni
prebuilds que bundlear, y el script de PowerShell viaja como constante dentro
del propio código.
