"use client";
// Config del agente de impresión local, POR DISPOSITIVO — cada mostrador tiene
// su propio agente instalado con su propio token, así que vive en localStorage
// (no en la base: no es dato del tenant, es del equipo físico).
//
// El token ya NO se teclea a mano: lo fija el emparejamiento de un clic
// (Configuración → Conectar impresora), que genera un token aleatorio, lo manda
// al agente (POST /emparejar) y lo guarda aquí. `transporte`/`etiquetaImpresora`
// son solo para MOSTRAR qué quedó conectado ("Impresora conectada: …"); la
// verdad de la config vive en el agente (config.json), esto es su reflejo local.
// Ver docs/03-tecnico/Arquitectura_de_Impresion.md §5.

const CLAVE_STORAGE = "ensoulve:agente-impresion";

export interface ConfigAgenteLocal {
  puerto: number;
  token: string;
  /** Transporte elegido (solo para mostrar el estado en la UI). */
  transporte?: "red" | "usb";
  /** Etiqueta de la impresora conectada (nombre USB o IP), para mostrarla. */
  etiquetaImpresora?: string;
  /**
   * Ancho FÍSICO del rollo de papel (mm), 58 u 80. Ajuste POR INSTALACIÓN —
   * cada tienda/impresora es distinta, no es un valor fijo de la plataforma.
   * La verdad vive en el agente (config.json); esto es su reflejo local, solo
   * para prellenar el selector y mostrar el estado ("Impresora conectada").
   */
  anchoPapel?: 58 | 80;
}

// Mismo puerto por defecto que el agente (ConfigDefecto.Puerto) — deben coincidir
// para que la config de fábrica funcione sin tocar nada en el navegador.
export const PUERTO_DEFECTO_AGENTE = 9430;

const CONFIG_VACIA: ConfigAgenteLocal = { puerto: PUERTO_DEFECTO_AGENTE, token: "" };

export function leerConfigAgente(): ConfigAgenteLocal {
  if (typeof window === "undefined") return CONFIG_VACIA;
  try {
    const crudo = window.localStorage.getItem(CLAVE_STORAGE);
    if (!crudo) return CONFIG_VACIA;
    const datos = JSON.parse(crudo) as Partial<ConfigAgenteLocal>;
    return {
      puerto:
        typeof datos.puerto === "number" && Number.isInteger(datos.puerto) && datos.puerto > 0
          ? datos.puerto
          : PUERTO_DEFECTO_AGENTE,
      token: typeof datos.token === "string" ? datos.token : "",
      transporte: datos.transporte === "usb" || datos.transporte === "red" ? datos.transporte : undefined,
      etiquetaImpresora:
        typeof datos.etiquetaImpresora === "string" && datos.etiquetaImpresora.length > 0
          ? datos.etiquetaImpresora
          : undefined,
      anchoPapel: datos.anchoPapel === 58 || datos.anchoPapel === 80 ? datos.anchoPapel : undefined,
    };
  } catch {
    return CONFIG_VACIA;
  }
}

export function guardarConfigAgente(config: ConfigAgenteLocal): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(CLAVE_STORAGE, JSON.stringify(config));
}
