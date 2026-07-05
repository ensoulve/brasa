// Despachador de impresión: elige el transporte (red o USB) según la config y
// manda los bytes ESC-POS ya renderizados. El render (escpos.ts) es común a
// ambos transportes — aquí NO se re-renderiza nada, solo se rutea.
//
// Está armado con inyección de dependencias (crearImpresora recibe las
// funciones de transporte) para poder probar el RUTEO y el envío USB sin
// hardware ni PowerShell: los tests inyectan stubs; producción usa las reales
// (impresoraReal). Así se prueba la lógica de ruteo de verdad, no un doble.

import type { ConfigAgente, ConfigImpresora } from "./config";
import { enviarPorRed } from "./impresora-red";
import { enviarPorUsb, listarImpresorasInstaladas } from "./impresora-usb";

export interface Impresora {
  /** Manda los bytes al transporte que diga config.transporte. */
  enviar(bytes: Buffer, config: ConfigAgente): Promise<void>;
  /** Nombres de impresoras instaladas del SO (para elegir la USB en el setup). */
  listarInstaladas(): Promise<string[]>;
}

export interface TransportesImpresion {
  enviarRed: (bytes: Buffer, destino: ConfigImpresora) => Promise<void>;
  enviarUsb: (bytes: Buffer, nombreImpresora: string) => Promise<void>;
  listarInstaladas: () => Promise<string[]>;
}

export function crearImpresora(transportes: TransportesImpresion): Impresora {
  return {
    async enviar(bytes, config) {
      if (config.transporte === "usb") {
        if (!config.impresoraUsb) {
          throw new Error("Transporte USB seleccionado pero sin impresora configurada (config.impresoraUsb).");
        }
        await transportes.enviarUsb(bytes, config.impresoraUsb);
      } else {
        await transportes.enviarRed(bytes, config.impresora);
      }
    },
    listarInstaladas: transportes.listarInstaladas,
  };
}

// Implementación de producción: los transportes reales (red por TCP, USB por
// spooler RAW de Windows).
export const impresoraReal: Impresora = crearImpresora({
  enviarRed: enviarPorRed,
  enviarUsb: enviarPorUsb,
  listarInstaladas: listarImpresorasInstaladas,
});
