// Servidor HTTP del agente. Escucha SOLO en loopback (127.0.0.1 — el bind lo
// hace index.ts), nunca en la IP de la LAN: así una máquina cualquiera de la
// red no lo alcanza (Arquitectura_de_Impresion.md §3.5). Loopback además está
// exento del Local Network Access de Chrome (§3.2), así que la app HTTPS puede
// llamarlo sin prompt ni mixed-content.
//
// Endpoints:
//   GET  /salud     -> health-check para que la app detecte al agente. Sin
//                      token (no expone nada sensible ni imprime).
//   POST /imprimir  -> body = TicketVenta. Exige token por instalación. Manda
//                      el ESC-POS a la impresora de red.
//
// Defensa: CORS restringido a los orígenes de config + token en /imprimir, para
// que una página web cualquiera no pueda imprimir ni abrir el cajón (§3.5).

import http from "node:http";
import type { ConfigAgente } from "./config";
import { renderizarTicket } from "./escpos";
import { enviarPorRed } from "./impresora-red";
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

export function crearServidor(config: ConfigAgente): http.Server {
  return http.createServer((req, res) => {
    void manejar(req, res, config).catch((e: unknown) => {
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

  if (req.method === "POST" && req.url === "/imprimir") {
    const token = req.headers["x-agente-token"];
    if (typeof token !== "string" || token !== config.token) {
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
      const bytes = renderizarTicket(ticket);
      await enviarPorRed(bytes, config.impresora);
      responder(res, 200, { ok: true, folio: ticket.folio, bytes: bytes.length });
    } catch (e) {
      responder(res, 502, { error: `No se pudo imprimir: ${(e as Error).message}` });
    }
    return;
  }

  responder(res, 404, { error: "No encontrado." });
}
