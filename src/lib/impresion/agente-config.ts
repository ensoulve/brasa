"use client";
// Config del agente de impresión local, POR DISPOSITIVO — cada mostrador
// tiene su propio agente instalado con su propio puerto/token, así que vive
// en localStorage (no en la base: no es dato del tenant, es del equipo
// físico). La UI completa de setup (autodetección, instalador) es un paso
// posterior — esto es lo mínimo funcional para el paso 4 del plan
// (ver docs/03-tecnico/Arquitectura_de_Impresion.md §5).

const CLAVE_STORAGE = "ensoulve:agente-impresion";

export interface ConfigAgenteLocal {
  puerto: number;
  token: string;
}

// Mismo puerto por defecto que agente/src/config.ts (CONFIG_DEFECTO.puerto)
// — son dos archivos distintos (uno corre en el navegador, otro en Node) que
// no pueden compartirse directo, pero deben coincidir para que la config de
// ejemplo del agente funcione "de fábrica" sin tocar nada en el navegador.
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
    };
  } catch {
    return CONFIG_VACIA;
  }
}

export function guardarConfigAgente(config: ConfigAgenteLocal): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(CLAVE_STORAGE, JSON.stringify(config));
}
