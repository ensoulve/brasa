# Agente de impresión ENSOULVE — v1 (red)

Programa local que imprime los tickets de ENSOULVE Brasa en una impresora
térmica **de red** (ESC-POS por TCP:9100). Es el "puente" que la nube necesita
para hablarle a una impresora local: el navegador no puede abrir sockets TCP
crudos, este agente sí. Ver la arquitectura completa en
[`../docs/03-tecnico/Arquitectura_de_Impresion.md`](../docs/03-tecnico/Arquitectura_de_Impresion.md).

> **Alcance de esta versión:** solo impresora de **red** (paso 2 del plan).
> La app ya está integrada — health-check + `POST /imprimir` con fallback al
> navegador si el agente no responde (paso 4, ver
> `src/lib/impresion/imprimir.ts` en la raíz del repo). Quedan pendientes: USB
> (spooler RAW de Windows, paso 3), la UI completa de configuración/
> autodetección y el instalador/servicio de Windows (paso 5). Este agente ya
> imprime de punta a punta y es verificable **sin impresora física** con un
> mock.

## Cómo funciona

```
App web (/cobro)  --POST /imprimir (TicketVenta JSON)-->  Agente (127.0.0.1)
                                                              |
                                                              | ESC-POS por TCP
                                                              v
                                                     Impresora de red :9100
```

- Escucha **solo en loopback `127.0.0.1`** (nunca en la IP de la LAN). Loopback
  está exento del Local Network Access de Chrome, así que la app HTTPS lo llama
  sin prompt ni mixed-content.
- El contrato del ticket (`TicketVenta`) **no se duplica**: se reutiliza el
  mismo tipo que arma la app (`src/lib/impresion/ticket.ts`) vía
  [`src/tipos.ts`](src/tipos.ts). Si la app cambia la forma del ticket, el
  agente deja de compilar hasta alinearse.
- Seguridad (§3.5): loopback + CORS restringido a los orígenes de la app +
  **token por instalación** en `/imprimir`.

## Requisitos

- Node.js ≥ 20.
- La impresora térmica accesible por IP en la red local (RAW/JetDirect, :9100).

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
  "impresora": { "ip": "192.168.1.50", "puerto": 9100 },
  "origenesPermitidos": [            // los orígenes de la app (CORS)
    "http://localhost:3000",
    "https://ensoulve-brasa.ensoulve.workers.dev"
  ],
  "token": "pon-aqui-un-token-unico" // la app lo manda en cada trabajo
}
```

También se puede sobreescribir por variables de entorno (útil para pruebas y
para el instalador): `AGENTE_PUERTO`, `IMPRESORA_IP`, `IMPRESORA_PUERTO`,
`AGENTE_ORIGENES` (separadas por coma), `AGENTE_TOKEN`, `AGENTE_CONFIG` (ruta a
otro archivo de config).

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
- `POST /imprimir` → body = `TicketVenta`. Header `x-agente-token: <token>`.
  Renderiza el ESC-POS y lo manda a la impresora de red. Respuestas: `200`
  (impreso), `401` (token), `403` (origen no permitido), `400` (ticket
  inválido), `502` (no se pudo hablar con la impresora).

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
- **Integración de punta a punta** (`test/servidor.test.ts`): se levanta un
  **mock de impresora** (servidor TCP en loopback que captura los bytes) y el
  servidor del agente; un `POST /imprimir` válido hace que el mock reciba
  exactamente el ESC-POS esperado (folio, negocio, corte, cajón). Además:
  `GET /salud` responde ok; sin token → `401`; token equivocado → `401`;
  origen no permitido → `403`; JSON malformado → `400`; ticket sin líneas →
  `400`.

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

### Manual, con impresora REAL (pendiente — para Jesús)

Esto es lo único que falta para cerrar el "primer hito físico" del plan
(imprimir un ticket real desde el agente). No requiere cambios de código:

1. Conecta la impresora térmica a la red y averigua su **IP** (etiqueta, panel
   de la impresora, o el router). Confirma que soporta **RAW/JetDirect en el
   puerto 9100** (la mayoría de las Epson TM y compatibles lo hacen).
2. En `config.json`, pon esa IP en `impresora.ip` (y `puerto` si no es 9100) y
   un `token` real.
3. `npm start`.
4. Manda el `curl` de arriba (con el token real y `http://127.0.0.1:<puerto>`).
   Debe **salir el ticket impreso** y, como `abrirCajon: true`, **abrirse el
   cajón** si hay uno conectado a la impresora por RJ11/RJ12.
5. Repite con `"abrirCajon": false` (o un pago con tarjeta) y confirma que el
   cajón **no** se abre.

Qué observar en el papel: nombre del negocio centrado, folio + fecha, cajero,
las líneas con importe alineado a la derecha, subtotal/TOTAL, la forma de pago
con el cambio, y el corte de papel al final.

**Reportar:** modelo/marca de la impresora, si fue por IP fija o DHCP, y una
foto del ticket. Con eso se valida el paso 2 y se decide el arranque del paso 3
(USB).

## Estructura

```
agente/
  src/
    index.ts          # entrypoint: carga config, levanta el servidor en loopback
    servidor.ts       # HTTP: /salud, /imprimir; CORS + token
    escpos.ts         # TicketVenta -> bytes ESC-POS (node-thermal-printer)
    impresora-red.ts  # envía los bytes por TCP a IP:9100
    validar.ts        # valida el cuerpo del POST (no confía en el cliente)
    config.ts         # defaults + config.json + entorno
    formato.ts        # dinero/fecha (réplica del formato de la app)
    tipos.ts          # reexport SOLO de tipos de src/lib/impresion/ticket.ts (app)
  test/
    escpos.test.ts    # bytes ESC-POS correctos
    servidor.test.ts  # integración contra el mock (envío, token, CORS, validación)
    mock-impresora.ts # impresora TCP simulada (reusable + `npm run mock-impresora`)
    fixtures.ts       # TicketVenta de ejemplo
  config.example.json # plantilla (sin secretos)
```

## Notas de build

Este agente corre con `tsx` (TypeScript directo, sin paso de compilación a JS),
así que `npm run build` es el **type-check estricto** (`tsc --noEmit`) — esa es
la puerta de calidad. El empaquetado a binario de Windows + servicio de
auto-arranque es el paso 5 del plan, no de esta entrega.
