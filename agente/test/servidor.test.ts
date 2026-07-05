// Prueba de integración del servidor del agente contra el MOCK de impresora,
// SIN hardware: levanta el mock TCP y el servidor del agente en loopback, y
// ejerce POST /imprimir de punta a punta (render -> envío por red -> el mock
// recibe los bytes), más los candados de seguridad (token, CORS) y validación.

import { test } from "node:test";
import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import { crearServidor } from "../src/servidor";
import type { ConfigAgente } from "../src/config";
import { iniciarMockImpresora, type MockImpresora } from "./mock-impresora";
import { TICKET_EFECTIVO } from "./fixtures";

const ORIGEN_OK = "http://localhost:3000";
const TOKEN = "token-de-prueba";

async function conAgente(
  fn: (base: string, mock: MockImpresora, config: ConfigAgente) => Promise<void>,
): Promise<void> {
  const mock = await iniciarMockImpresora();
  const config: ConfigAgente = {
    puerto: 0,
    transporte: "red",
    impresora: { ip: "127.0.0.1", puerto: mock.puerto },
    impresoraUsb: "",
    origenesPermitidos: [ORIGEN_OK],
    token: TOKEN,
  };
  const servidor = crearServidor(config);
  await new Promise<void>((r) => servidor.listen(0, "127.0.0.1", r));
  const dir = servidor.address() as AddressInfo;
  const base = `http://127.0.0.1:${dir.port}`;
  try {
    await fn(base, mock, config);
  } finally {
    await new Promise<void>((r) => servidor.close(() => r()));
    await mock.cerrar();
  }
}

test("GET /salud responde ok (health-check para detectar al agente)", async () => {
  await conAgente(async (base) => {
    const res = await fetch(`${base}/salud`);
    assert.equal(res.status, 200);
    const cuerpo = (await res.json()) as { ok: boolean; servicio: string };
    assert.equal(cuerpo.ok, true);
    assert.equal(cuerpo.servicio, "agente-impresion-ensoulve");
  });
});

test("POST /imprimir válido: imprime y el mock recibe los bytes ESC-POS", async () => {
  await conAgente(async (base, mock) => {
    const res = await fetch(`${base}/imprimir`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-agente-token": TOKEN, origin: ORIGEN_OK },
      body: JSON.stringify(TICKET_EFECTIVO),
    });
    assert.equal(res.status, 200);
    const cuerpo = (await res.json()) as { ok: boolean; folio: string; bytes: number };
    assert.equal(cuerpo.ok, true);
    assert.equal(cuerpo.folio, "C1-000025");
    assert.ok(cuerpo.bytes > 0);

    // El envío se resuelve antes de responder 200, así que el mock ya recibió.
    assert.equal(mock.transmisiones.length, 1, "el mock debe haber recibido un trabajo");
    const recibido = mock.transmisiones[0];
    assert.ok(recibido !== undefined);
    const texto = recibido.toString("latin1");
    assert.ok(texto.includes("C1-000025"), "el mock debe recibir el folio");
    assert.ok(texto.includes("TIENDA PILOTO (COMERCIO)"), "el mock debe recibir el negocio");
    assert.ok(recibido.includes(Buffer.from([0x1d, 0x56])), "el mock debe recibir el corte");
    assert.ok(recibido.includes(Buffer.from([0x1b, 0x70])), "el mock debe recibir el pulso de cajón");
  });
});

test("POST /imprimir sin token -> 401 y no imprime", async () => {
  await conAgente(async (base, mock) => {
    const res = await fetch(`${base}/imprimir`, {
      method: "POST",
      headers: { "content-type": "application/json", origin: ORIGEN_OK },
      body: JSON.stringify(TICKET_EFECTIVO),
    });
    assert.equal(res.status, 401);
    assert.equal(mock.transmisiones.length, 0, "no debe imprimir sin token");
  });
});

test("POST /imprimir con token equivocado -> 401", async () => {
  await conAgente(async (base, mock) => {
    const res = await fetch(`${base}/imprimir`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-agente-token": "otro", origin: ORIGEN_OK },
      body: JSON.stringify(TICKET_EFECTIVO),
    });
    assert.equal(res.status, 401);
    assert.equal(mock.transmisiones.length, 0);
  });
});

test("origen no permitido -> 403 (CORS), aunque el token sea válido", async () => {
  await conAgente(async (base, mock) => {
    const res = await fetch(`${base}/imprimir`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-agente-token": TOKEN,
        origin: "https://sitio-malicioso.example",
      },
      body: JSON.stringify(TICKET_EFECTIVO),
    });
    assert.equal(res.status, 403);
    assert.equal(mock.transmisiones.length, 0);
  });
});

test("origen permitido recibe cabecera CORS de eco", async () => {
  await conAgente(async (base) => {
    const res = await fetch(`${base}/salud`, { headers: { origin: ORIGEN_OK } });
    assert.equal(res.headers.get("access-control-allow-origin"), ORIGEN_OK);
  });
});

test("cuerpo malformado (JSON inválido) -> 400", async () => {
  await conAgente(async (base) => {
    const res = await fetch(`${base}/imprimir`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-agente-token": TOKEN, origin: ORIGEN_OK },
      body: "{ esto no es json",
    });
    assert.equal(res.status, 400);
  });
});

test("ticket sin líneas -> 400 (validación estructural)", async () => {
  await conAgente(async (base) => {
    const res = await fetch(`${base}/imprimir`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-agente-token": TOKEN, origin: ORIGEN_OK },
      body: JSON.stringify({ ...TICKET_EFECTIVO, lineas: [] }),
    });
    assert.equal(res.status, 400);
  });
});
