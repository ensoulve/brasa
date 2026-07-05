"use client";
// Config + estado de conexión del agente de impresión local (Sprint 6 ·
// impresión, paso 4). Mismo patrón de refresco que useSincronizacion()
// (src/lib/offline/use-sincronizacion.ts): comprueba al montar, cada ~30s, y
// al recuperar el foco/visibilidad — así el indicador no se queda mintiendo
// mucho tiempo si el agente se cae o se prende a medio turno.

import { useCallback, useEffect, useRef, useState } from "react";
import { agenteDisponible } from "./agente-cliente";
import { guardarConfigAgente, leerConfigAgente, type ConfigAgenteLocal } from "./agente-config";

const INTERVALO_MS = 30_000;

export function useAgenteImpresion() {
  const [config, setConfig] = useState<ConfigAgenteLocal>(() => leerConfigAgente());
  // null = todavía no se comprobó (primer render, antes del health-check inicial)
  const [conectado, setConectado] = useState<boolean | null>(null);
  const montadoRef = useRef(true);

  const probarConexion = useCallback(
    async (cfg: ConfigAgenteLocal = config): Promise<boolean> => {
      const ok = await agenteDisponible(cfg);
      if (montadoRef.current) setConectado(ok);
      return ok;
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

  return { config, conectado, actualizarConfig, probarConexion };
}
