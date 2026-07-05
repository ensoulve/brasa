// Pruebas del transporte USB y del RUTEO red-vs-usb, SIN impresora física ni
// PowerShell: se inyecta una Impresora armada con crearImpresora() y
// transportes-espía, así se ejerce la lógica de ruteo REAL (no un doble),
// capturando a qué transporte fue el trabajo y con qué bytes/nombre.

import { test } from "node:test";
import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import type http from "node:http";
import { crearServidor } from "../src/servidor";
import { crearImpresora } from "../src/impresora";
import type { ConfigAgente, ConfigImpresora, Transporte } from "../src/config";
import { TICKET_EFECTIVO, TICKET_TARJETA } from "./fixtures";

const ORIGEN_OK = "http://localhost:3000";
const TOKEN = "token-de-prueba";

interface Espia {
  usb: { nombre: string; bytes: Buffer }[];
  red: { destino: ConfigImpresora; bytes: Buffer }[];
}

function armarEspia(impresorasInstaladas: string[] = ["EPSON TM-T20III", "Microsoft Print to PDF"]) {
  const registro: Espia = { usb: [], red: [] };
  const impresora = crearImpresora({
    async enviarUsb(bytes, nombre) {
      registro.usb.push({ nombre, bytes });
    },
    async enviarRed(bytes, destino) {
      registro.red.push({ destino, bytes });
    },
    async listarInstaladas() {
      return impresorasInstaladas;
    },
  });
  return { registro, impresora };
}

async function conServidor(
  config: ConfigAgente,
  impresora: ReturnType<typeof armarEspia>["impresora"],
  fn: (base: string) => Promise<void>,
): Promise<void> {
  const servidor: http.Server = crearServidor(config, impresora);
  await new Promise<void>((r) => servidor.listen(0, "127.0.0.1", r));
  const dir = servidor.address() as AddressInfo;
  try {
    await fn(`http://127.0.0.1:${dir.port}`);
  } finally {
    await new Promise<void>((r) => servidor.close(() => r()));
  }
}

function configBase(transporte: Transporte, impresoraUsb = ""): ConfigAgente {
  return {
    puerto: 0,
    transporte,
    impresora: { ip: "10.0.0.9", puerto: 9100 },
    impresoraUsb,
    origenesPermitidos: [ORIGEN_OK],
    token: TOKEN,
  };
}

function encabezados(): Record<string, string> {
  return { "content-type": "application/json", "x-agente-token": TOKEN, origin: ORIGEN_OK };
}

test("ruteo USB: manda el ESC-POS correcto a la impresora seleccionada, no por red", async () => {
  const { registro, impresora } = armarEspia();
  await conServidor(configBase("usb", "EPSON TM-T20III"), impresora, async (base) => {
    const res = await fetch(`${base}/imprimir`, {
      method: "POST",
      headers: encabezados(),
      body: JSON.stringify(TICKET_EFECTIVO),
    });
    assert.equal(res.status, 200);
    const cuerpo = (await res.json()) as { ok: boolean; transporte: string };
    assert.equal(cuerpo.ok, true);
    assert.equal(cuerpo.transporte, "usb");

    assert.equal(registro.red.length, 0, "no debió mandar por red");
    assert.equal(registro.usb.length, 1, "debió mandar un trabajo por USB");
    const trabajo = registro.usb[0];
    assert.ok(trabajo !== undefined);
    assert.equal(trabajo.nombre, "EPSON TM-T20III", "debe ir a la impresora seleccionada");
    // Los bytes son el ESC-POS real de escpos.ts (no un doble): folio, negocio,
    // corte y pulso de cajón (venta en efectivo).
    const texto = trabajo.bytes.toString("latin1");
    assert.ok(texto.includes("C1-000025"), "el ESC-POS debe traer el folio");
    assert.ok(texto.includes("TIENDA PILOTO (COMERCIO)"), "el ESC-POS debe traer el negocio");
    assert.ok(trabajo.bytes.includes(Buffer.from([0x1d, 0x56])), "debe traer el corte (GS V)");
    assert.ok(trabajo.bytes.includes(Buffer.from([0x1b, 0x70])), "debe traer el pulso de cajón (ESC p)");
  });
});

test("ruteo USB con tarjeta: va por USB y NO trae pulso de cajón", async () => {
  const { registro, impresora } = armarEspia();
  await conServidor(configBase("usb", "EPSON TM-T20III"), impresora, async (base) => {
    const res = await fetch(`${base}/imprimir`, {
      method: "POST",
      headers: encabezados(),
      body: JSON.stringify(TICKET_TARJETA),
    });
    assert.equal(res.status, 200);
    assert.equal(registro.usb.length, 1);
    const trabajo = registro.usb[0];
    assert.ok(trabajo !== undefined);
    assert.ok(!trabajo.bytes.includes(Buffer.from([0x1b, 0x70])), "tarjeta no abre cajón");
    assert.ok(trabajo.bytes.includes(Buffer.from([0x1d, 0x56])), "tarjeta sí corta el papel");
  });
});

test("ruteo red: con transporte=red va por red, no por USB", async () => {
  const { registro, impresora } = armarEspia();
  await conServidor(configBase("red"), impresora, async (base) => {
    const res = await fetch(`${base}/imprimir`, {
      method: "POST",
      headers: encabezados(),
      body: JSON.stringify(TICKET_EFECTIVO),
    });
    assert.equal(res.status, 200);
    const cuerpo = (await res.json()) as { transporte: string };
    assert.equal(cuerpo.transporte, "red");
    assert.equal(registro.usb.length, 0, "no debió mandar por USB");
    assert.equal(registro.red.length, 1, "debió mandar por red");
    assert.deepEqual(registro.red[0]?.destino, { ip: "10.0.0.9", puerto: 9100 });
  });
});

test("transporte=usb sin impresoraUsb -> 502 y no manda nada", async () => {
  const { registro, impresora } = armarEspia();
  await conServidor(configBase("usb", ""), impresora, async (base) => {
    const res = await fetch(`${base}/imprimir`, {
      method: "POST",
      headers: encabezados(),
      body: JSON.stringify(TICKET_EFECTIVO),
    });
    assert.equal(res.status, 502);
    assert.equal(registro.usb.length, 0);
    assert.equal(registro.red.length, 0);
  });
});

test("GET /impresoras con token: lista las impresoras instaladas del SO", async () => {
  const { impresora } = armarEspia(["EPSON TM-T20III", "HP LaserJet", "Microsoft Print to PDF"]);
  await conServidor(configBase("usb", "EPSON TM-T20III"), impresora, async (base) => {
    const res = await fetch(`${base}/impresoras`, { headers: { "x-agente-token": TOKEN, origin: ORIGEN_OK } });
    assert.equal(res.status, 200);
    const cuerpo = (await res.json()) as { ok: boolean; impresoras: string[] };
    assert.equal(cuerpo.ok, true);
    assert.deepEqual(cuerpo.impresoras, ["EPSON TM-T20III", "HP LaserJet", "Microsoft Print to PDF"]);
  });
});

test("GET /impresoras sin token -> 401", async () => {
  const { impresora } = armarEspia();
  await conServidor(configBase("usb", "EPSON TM-T20III"), impresora, async (base) => {
    const res = await fetch(`${base}/impresoras`, { headers: { origin: ORIGEN_OK } });
    assert.equal(res.status, 401);
  });
});

test("crearImpresora: transporte usb sin nombre lanza error claro (unidad)", async () => {
  const { impresora } = armarEspia();
  await assert.rejects(
    () => impresora.enviar(Buffer.from([1, 2, 3]), configBase("usb", "")),
    /impresora configurada/i,
  );
});
