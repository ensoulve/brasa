// Impresora de RED simulada para probar el agente SIN hardware. Levanta un
// servidor TCP en loopback que acepta la conexión del agente, acumula los
// bytes ESC-POS que recibe y los guarda por transmisión (una por conexión).
//
// Uso en pruebas: iniciarMockImpresora() -> apuntar la config del agente a su
// puerto -> tras un POST /imprimir, leer mock.transmisiones para afirmar los
// bytes. Uso manual: `npm run mock-impresora` deja el mock corriendo e imprime
// en consola lo que recibe (útil para inspeccionar a mano).

import net from "node:net";
import { pathToFileURL } from "node:url";

export interface MockImpresora {
  puerto: number;
  /** Bytes recibidos, una entrada por conexión (por trabajo de impresión). */
  transmisiones: Buffer[];
  cerrar: () => Promise<void>;
}

export function iniciarMockImpresora(puertoDeseado = 0): Promise<MockImpresora> {
  return new Promise((resolve, reject) => {
    const transmisiones: Buffer[] = [];

    const servidor = net.createServer((socket) => {
      const trozos: Buffer[] = [];
      socket.on("data", (d) => trozos.push(d));
      socket.on("end", () => transmisiones.push(Buffer.concat(trozos)));
      socket.on("error", () => { /* el agente cierra el socket; no es un fallo del mock */ });
    });

    servidor.on("error", reject);

    servidor.listen(puertoDeseado, "127.0.0.1", () => {
      const dir = servidor.address();
      if (dir === null || typeof dir === "string") {
        reject(new Error("mock-impresora: no se pudo obtener el puerto."));
        return;
      }
      resolve({
        puerto: dir.port,
        transmisiones,
        cerrar: () =>
          new Promise<void>((res) => {
            servidor.close(() => res());
          }),
      });
    });
  });
}

// Ejecutado directo (`npm run mock-impresora`): deja el mock corriendo en un
// puerto fijo e imprime en consola lo que recibe, para pruebas manuales.
// pathToFileURL() (no una concatenación manual de "file://") es necesario
// para que la comparación funcione en Windows: un path absoluto ahí es
// "C:\...", que pathToFileURL convierte a "file:///C:/..." (con la tercera
// barra de la letra de unidad) — una concatenación a mano se queda corta esa
// barra y la comparación nunca da true, así que el mock nunca arrancaba.
const ejecutadoDirecto =
  process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href;

if (ejecutadoDirecto) {
  const puerto = Number(process.env.MOCK_PUERTO ?? 9100);
  iniciarMockImpresora(puerto).then((mock) => {
    console.log(`Mock de impresora escuchando en 127.0.0.1:${mock.puerto} (TCP RAW / :9100 simulado)`);
    console.log("Esperando trabajos de impresión… (Ctrl+C para salir)\n");
    const intervalo = setInterval(() => {
      while (mock.transmisiones.length > 0) {
        const bytes = mock.transmisiones.shift();
        if (!bytes) continue;
        console.log(`--- Trabajo recibido (${bytes.length} bytes ESC-POS) ---`);
        // Texto legible (los bytes de control salen como puntos).
        console.log(bytes.toString("latin1").replace(/[\x00-\x1f]/g, "."));
        console.log("--- fin ---\n");
      }
    }, 200);
    process.on("SIGINT", () => {
      clearInterval(intervalo);
      void mock.cerrar().then(() => process.exit(0));
    });
  });
}
