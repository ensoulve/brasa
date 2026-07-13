"use client";
// Config + estado de conexión del agente de impresión local (Sprint 6 ·
// impresión, paso 4). Mismo patrón de refresco que useSincronizacion()
// (src/lib/offline/use-sincronizacion.ts): comprueba al montar, cada ~30s, y
// al recuperar el foco/visibilidad — así el indicador no se queda mintiendo
// mucho tiempo si el agente se cae o se prende a medio turno.

import { useCallback, useEffect, useRef, useState } from "react";
import { saludAgente } from "./agente-cliente";
import { VERSION_AGENTE_CRUDO } from "./camino";
import { guardarConfigAgente, leerConfigAgente, type ConfigAgenteLocal } from "./agente-config";

const INTERVALO_MS = 30_000;

export function useAgenteImpresion() {
  const [config, setConfig] = useState<ConfigAgenteLocal>(() => leerConfigAgente());
  // null = todavía no se comprobó (primer render, antes del health-check inicial)
  const [conectado, setConectado] = useState<boolean | null>(null);
  // Versión del agente conectado (null si no hay agente). La app la usa para el
  // aviso "actualiza el agente" cuando es más viejo que el camino tonto (v>=2).
  const [version, setVersion] = useState<number | null>(null);
  const montadoRef = useRef(true);

  const probarConexion = useCallback(
    async (cfg: ConfigAgenteLocal = config): Promise<boolean> => {
      const salud = await saludAgente(cfg);
      if (montadoRef.current) {
        setConectado(salud !== null);
        setVersion(salud?.version ?? null);
      }
      return salud !== null;
    },
    [config],
  );

  useEffect(() => {
    montadoRef.current = true;
    void probarConexion();
    const intervalo = setInterval(() => void probarConexion(), INTERVALO_MS);

    function alRecuperarFoco() {
      void probarConexion();
    }
    function alCambiarVisibilidad() {
      if (document.visibilityState === "visible") void probarConexion();
    }
    window.addEventListener("focus", alRecuperarFoco);
    document.addEventListener("visibilitychange", alCambiarVisibilidad);

    return () => {
      montadoRef.current = false;
      clearInterval(intervalo);
      window.removeEventListener("focus", alRecuperarFoco);
      document.removeEventListener("visibilitychange", alCambiarVisibilidad);
    };
  }, [probarConexion]);

  const actualizarConfig = useCallback(
    (nuevo: ConfigAgenteLocal) => {
      guardarConfigAgente(nuevo);
      setConfig(nuevo);
      void probarConexion(nuevo);
    },
    [probarConexion],
  );

  // El agente está conectado pero es más viejo del que soporta el camino tonto
  // (v>=2): imprime igual (camino legado), pero conviene actualizarlo. 11B lo
  // hará solo; mientras, la UI muestra un aviso discreto.
  const necesitaActualizar = conectado === true && version != null && version < VERSION_AGENTE_CRUDO;

  return { config, conectado, version, necesitaActualizar, actualizarConfig, probarConexion };
}
