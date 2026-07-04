// Transporte agente -> impresora por RED (TCP RAW / JetDirect, típico :9100).
// El agente es nativo, así que sí puede abrir un socket TCP crudo (el
// navegador no — por eso existe el agente, ver Arquitectura_de_Impresion.md §1).
// USB (spooler RAW de Windows) queda para el paso 3; aquí solo red.

import net from "node:net";
import type { ConfigImpresora } from "./config";

const TIMEOUT_DEFECTO_MS = 5000;

/**
 * Manda los bytes ESC-POS ya renderizados a la impresora de red y resuelve
 * cuando terminó de escribir y cerró la conexión. Rechaza si no conecta a
 * tiempo o el socket falla — el servidor traduce eso a un 502 para la app.
 */
export function enviarPorRed(
  bytes: Buffer,
  destino: ConfigImpresora,
  timeoutMs: number = TIMEOUT_DEFECTO_MS,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const socket = net.createConnection({ host: destino.ip, port: destino.puerto });
    let resuelto = false;

    const fallar = (err: Error) => {
      if (resuelto) return;
      resuelto = true;
      socket.destroy();
      reject(err);
    };

    socket.setTimeout(timeoutMs);
    socket.on("timeout", () =>
      fallar(new Error(`Timeout conectando a la impresora ${destino.ip}:${destino.puerto}`)),
    );
    socket.on("error", (err) =>
      fallar(new Error(`Error de red con la impresora ${destino.ip}:${destino.puerto}: ${err.message}`)),
    );

    socket.on("connect", () => {
      socket.write(bytes, (err) => {
        if (err) return fallar(err);
        socket.end(); // fin de escritura -> cierre limpio
      });
    });

    socket.on("close", () => {
      if (resuelto) return;
      resuelto = true;
      resolve();
    });
  });
}
