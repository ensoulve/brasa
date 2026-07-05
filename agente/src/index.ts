// Punto de entrada del agente de impresión ENSOULVE.
// Carga la config y levanta el servidor SOLO en loopback (127.0.0.1).

import { cargarConfig } from "./config";
import { crearServidor } from "./servidor";

const config = cargarConfig();
const servidor = crearServidor(config);

// El segundo argumento "127.0.0.1" es la clave de seguridad: el agente NO
// escucha en la IP de la LAN, solo en loopback (Arquitectura_de_Impresion.md §3.5).
servidor.listen(config.puerto, "127.0.0.1", () => {
  console.log(
    `Agente de impresión ENSOULVE escuchando en http://127.0.0.1:${config.puerto} (solo loopback)`,
  );
  if (config.transporte === "usb") {
    console.log(`  Transporte: USB (spooler RAW) -> impresora "${config.impresoraUsb || "(sin configurar)"}"`);
  } else {
    console.log(`  Transporte: red -> ${config.impresora.ip}:${config.impresora.puerto}`);
  }
  console.log(`  Orígenes permitidos: ${config.origenesPermitidos.join(", ")}`);
  if (config.token === "CAMBIA-ESTE-TOKEN-POR-UNO-UNICO-POR-INSTALACION") {
    console.warn("  ⚠ Estás usando el token de ejemplo. Cámbialo en config.json antes de producción.");
  }
});
