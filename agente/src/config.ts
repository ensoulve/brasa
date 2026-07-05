// Configuración del agente. Orden de precedencia (de menor a mayor):
//   1. valores por defecto (abajo)
//   2. archivo config.json (junto al agente; gitignored — trae el token real)
//   3. variables de entorno (útil para pruebas y para el instalador)
// No hay secretos commiteados: config.json no se sube, y config.example.json
// solo trae un token de relleno.

import { readFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

export interface ConfigImpresora {
  ip: string;
  puerto: number;
}

/** Transporte hacia la impresora: red (TCP:9100) o USB (spooler RAW Windows). */
export type Transporte = "red" | "usb";

export interface ConfigAgente {
  /** Puerto del servidor loopback del agente. */
  puerto: number;
  /** Transporte activo. Default "red" (compatibilidad con la config de hoy). */
  transporte: Transporte;
  /** Impresora de red destino (TCP RAW / JetDirect, típico 9100). Se usa si transporte="red". */
  impresora: ConfigImpresora;
  /** Nombre de la impresora instalada de Windows. Se usa si transporte="usb". */
  impresoraUsb: string;
  /** Orígenes web autorizados para CORS (la app). */
  origenesPermitidos: string[];
  /** Token por instalación: la app lo manda en cada trabajo. */
  token: string;
}

export const CONFIG_DEFECTO: ConfigAgente = {
  puerto: 9430,
  transporte: "red",
  impresora: { ip: "192.168.1.50", puerto: 9100 },
  impresoraUsb: "",
  origenesPermitidos: ["http://localhost:3000"],
  token: "CAMBIA-ESTE-TOKEN-POR-UNO-UNICO-POR-INSTALACION",
};

const RAIZ_AGENTE = resolve(dirname(fileURLToPath(import.meta.url)), "..");

type ConfigParcial = {
  puerto?: number;
  transporte?: Transporte;
  impresora?: Partial<ConfigImpresora>;
  impresoraUsb?: string;
  origenesPermitidos?: string[];
  token?: string;
};

// "usb"/"red" y nada más — cualquier otra cosa cae al default para no arrancar
// con un transporte inválido.
function normalizarTransporte(v: unknown): Transporte | undefined {
  return v === "usb" || v === "red" ? v : undefined;
}

function leerArchivo(ruta: string): ConfigParcial {
  if (!existsSync(ruta)) return {};
  try {
    return JSON.parse(readFileSync(ruta, "utf8")) as ConfigParcial;
  } catch (e) {
    throw new Error(`config: no se pudo leer ${ruta}: ${(e as Error).message}`);
  }
}

function desdeEntorno(): ConfigParcial {
  const env = process.env;
  const parcial: ConfigParcial = {};
  if (env.AGENTE_PUERTO) parcial.puerto = Number(env.AGENTE_PUERTO);
  if (env.AGENTE_TRANSPORTE) parcial.transporte = normalizarTransporte(env.AGENTE_TRANSPORTE);
  if (env.IMPRESORA_IP || env.IMPRESORA_PUERTO) {
    parcial.impresora = {};
    if (env.IMPRESORA_IP) parcial.impresora.ip = env.IMPRESORA_IP;
    if (env.IMPRESORA_PUERTO) parcial.impresora.puerto = Number(env.IMPRESORA_PUERTO);
  }
  if (env.IMPRESORA_USB) parcial.impresoraUsb = env.IMPRESORA_USB;
  if (env.AGENTE_ORIGENES) {
    parcial.origenesPermitidos = env.AGENTE_ORIGENES.split(",").map((o) => o.trim()).filter(Boolean);
  }
  if (env.AGENTE_TOKEN) parcial.token = env.AGENTE_TOKEN;
  return parcial;
}

/**
 * Arma la configuración final combinando defaults + archivo + entorno.
 * `rutaConfig` permite apuntar a otro archivo (por defecto: config.json junto
 * al agente, o el que indique AGENTE_CONFIG).
 */
export function cargarConfig(rutaConfig?: string): ConfigAgente {
  const ruta = rutaConfig ?? process.env.AGENTE_CONFIG ?? resolve(RAIZ_AGENTE, "config.json");
  const archivo = leerArchivo(ruta);
  const entorno = desdeEntorno();

  return {
    puerto: entorno.puerto ?? archivo.puerto ?? CONFIG_DEFECTO.puerto,
    // Una config vieja (sin `transporte`) cae a "red" -> las instalaciones de
    // red que ya existen siguen funcionando idénticas.
    transporte:
      entorno.transporte ?? normalizarTransporte(archivo.transporte) ?? CONFIG_DEFECTO.transporte,
    impresora: {
      ip: entorno.impresora?.ip ?? archivo.impresora?.ip ?? CONFIG_DEFECTO.impresora.ip,
      puerto:
        entorno.impresora?.puerto ?? archivo.impresora?.puerto ?? CONFIG_DEFECTO.impresora.puerto,
    },
    impresoraUsb: entorno.impresoraUsb ?? archivo.impresoraUsb ?? CONFIG_DEFECTO.impresoraUsb,
    origenesPermitidos:
      entorno.origenesPermitidos ?? archivo.origenesPermitidos ?? CONFIG_DEFECTO.origenesPermitidos,
    token: entorno.token ?? archivo.token ?? CONFIG_DEFECTO.token,
  };
}
