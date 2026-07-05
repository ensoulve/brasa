// Servidor HTTP del agente. Escucha SOLO en loopback (127.0.0.1 — el bind lo
// hace index.ts), nunca en la IP de la LAN: así una máquina cualquiera de la
// red no lo alcanza (Arquitectura_de_Impresion.md §3.5). Loopback además está
// exento del Local Network Access de Chrome (§3.2), así que la app HTTPS puede
// llamarlo sin prompt ni mixed-content.
//
// Endpoints:
//   GET  /salud       -> health-check para que la app detecte al agente. Sin
//                        token (no expone nada sensible ni imprime).
//   GET  /impresoras  -> lista las impresoras instaladas del SO (para elegir la
//                        USB en el setup). Exige token (no expone nada, pero es
//                        info del equipo).
//   POST /imprimir    -> body = TicketVenta. Exige token por instalación. Manda
//                        el ESC-POS al transporte configurado (red o USB).
//
// Defensa: CORS restringido a los orígenes de config + token en /imprimir e
// /impresoras, para que una página web cualquiera no pueda imprimir, abrir el
// cajón ni curiosear el equipo (§3.5).

import http from "node:http";
import type { ConfigAgente } from "./config";
import { renderizarTicket } from "./escpos";
import { impresoraReal, type Impresora } from "./impresora";
import { validarTicket } from "./validar";

const LIMITE_CUERPO = 256 * 1024; // 256 KiB — un ticket es de KB; corta cuerpos absurdos.

function responder(res: http.ServerResponse, codigo: number, cuerpo: unknown): void {
  const json = JSON.stringify(cuerpo);
  res.writeHead(codigo, { "Content-Type": "application/json; charset=utf-8" });
  res.end(json);
}

function leerCuerpo(req: http.IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    let datos = "";
    let excedido = false;
    req.on("data", (chunk: Buffer) => {
      if (excedido) return;
      datos += chunk.toString("utf8");
      if (datos.length > LIMITE_CUERPO) {
        excedido = true;
        reject(new Error("Cuerpo demasiado grande."));
        req.destroy();
      }
    });
    req.on("end", () => { if (!excedido) resolve(datos); });
    req.on("error", reject);
  });
}

// `impresora` se puede inyectar (para pruebas sin hardware); por defecto usa la
// real (red por TCP + USB por spooler RAW de Windows).
export function crearServidor(config: ConfigAgente, impresora: Impresora = impresoraReal): http.Server {
  return http.createServer((req, res) => {
    void manejar(req, res, config, impresora).catch((e: unknown) => {
      // Red de seguridad: cualquier error no previsto -> 500, sin filtrar stack.
      if (!res.headersSent) responder(res, 500, { error: "Error interno del agente." });
      console.error("agente: error no controlado:", e);
    });
  });
}

async function manejar(
  req: http.IncomingMessage,
  res: http.ServerResponse,
  config: ConfigAgente,
  impresora: Impresora,
): Promise<void> {
  // --- CORS ---
  const origen = req.headers.origin;
  // Sin cabecera Origin = no es una petición de navegador (curl, el instalador,
  // pruebas server-to-server) -> no aplica el candado CORS, pero /imprimir
  // sigue exigiendo token.
  const origenPermitido = origen === undefined || config.origenesPermitidos.includes(origen);

  if (origen !== undefined && origenPermitido) {
    res.setHeader("Access-Control-Allow-Origin", origen);
    res.setHeader("Vary", "Origin");
    res.setHeader("Access-Control-Allow-Headers", "content-type, x-agente-token");
    res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  }

  if (origen !== undefined && !origenPermitido) {
    responder(res, 403, { error: "Origen no permitido." });
    return;
  }

  if (req.method === "OPTIONS") {
    res.writeHead(204);
    res.end();
    return;
  }

  // --- Rutas ---
  if (req.method === "GET" && req.url === "/salud") {
    responder(res, 200, { ok: true, servicio: "agente-impresion-ensoulve", version: 1 });
    return;
  }

  if (req.method === "GET" && req.url === "/impresoras") {
    if (!tokenValido(req, config)) {
      responder(res, 401, { error: "Token inválido o ausente." });
      return;
    }
    try {
      const impresoras = await impresora.listarInstaladas();
      responder(res, 200, { ok: true, impresoras });
    } catch (e) {
      responder(res, 502, { error: `No se pudieron listar las impresoras: ${(e as Error).message}` });
    }
    return;
  }

  if (req.method === "POST" && req.url === "/imprimir") {
    if (!tokenValido(req, config)) {
      responder(res, 401, { error: "Token inválido o ausente." });
      return;
    }

    let crudo: string;
    try {
      crudo = await leerCuerpo(req);
    } catch (e) {
      responder(res, 400, { error: (e as Error).message });
      return;
    }

    let ticket;
    try {
      ticket = validarTicket(JSON.parse(crudo));
    } catch (e) {
      responder(res, 400, { error: `Ticket inválido: ${(e as Error).message}` });
      return;
    }

    try {
      // El render (escpos.ts) es común a los dos transportes; la impresora
      // rutea a red o USB según config.transporte.
      const bytes = renderizarTicket(ticket);
      await impresora.enviar(bytes, config);
      responder(res, 200, { ok: true, folio: ticket.folio, bytes: bytes.length, transporte: config.transporte });
    } catch (e) {
      responder(res, 502, { error: `No se pudo imprimir: ${(e as Error).message}` });
    }
    return;
  }

  responder(res, 404, { error: "No encontrado." });
}

function tokenValido(req: http.IncomingMessage, config: ConfigAgente): boolean {
  const token = req.headers["x-agente-token"];
  return typeof token === "string" && token === config.token;
}
