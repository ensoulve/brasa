"use client";
// Hook de sincronización offline (Sprint 4 · E3). Expone el estado de
// conexión y de la cola para el indicador visible ("modo offline") y
// mantiene la cola drenándose sola: al reconectar, y mientras sigan
// quedando pendientes, con reintento en backoff creciente (5s -> 10s -> 20s
// -> tope 30s) para no martillar una conexión que sigue caída (p. ej. wifi
// conectado pero sin internet real) ni tardar de más en cuanto vuelve.

import { useCallback, useEffect, useRef, useState } from "react";
import { listarPendientes, procesarCola, type VentaPendiente } from "./cola";

const BACKOFF_INICIAL_MS = 5_000;
const BACKOFF_TOPE_MS = 30_000;

export function useSincronizacion() {
  // OJO: comprobar `window`, no `navigator` — Node 24+ ya trae un `navigator`
  // global parcial (solo para cosas como `navigator.userAgent`), así que
  // `typeof navigator === "undefined"` da `false` en el servidor y cae a
  // `navigator.onLine`, que ahí no existe (undefined/falsy). Eso hacía que
  // el render del servidor asumiera "sin conexión" mientras el navegador
  // real asumía "en línea" — un hydration mismatch real, detectado en vivo.
  const [online, setOnline] = useState(() =>
    typeof window === "undefined" ? true : navigator.onLine,
  );
  const [pendientes, setPendientes] = useState<VentaPendiente[]>([]);
  const [sincronizando, setSincronizando] = useState(false);

  const backoffRef = useRef(BACKOFF_INICIAL_MS);
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const montadoRef = useRef(true);

  const refrescarPendientes = useCallback(async () => {
    const lista = await listarPendientes();
    if (montadoRef.current) setPendientes(lista);
    return lista;
  }, []);

  const sincronizar = useCallback(async () => {
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }

    if (montadoRef.current) setSincronizando(true);
    try {
      await procesarCola();
    } finally {
      if (montadoRef.current) setSincronizando(false);
    }

    const lista = await refrescarPendientes();
    if (lista.length === 0) {
      backoffRef.current = BACKOFF_INICIAL_MS;
      return;
    }

    timeoutRef.current = setTimeout(() => void sincronizar(), backoffRef.current);
    backoffRef.current = Math.min(backoffRef.current * 2, BACKOFF_TOPE_MS);
  }, [refrescarPendientes]);

  const reintentarAhora = useCallback(() => {
    backoffRef.current = BACKOFF_INICIAL_MS;
    void sincronizar();
  }, [sincronizar]);

  useEffect(() => {
    montadoRef.current = true;
    void sincronizar();

    function alConectar() {
      setOnline(true);
      backoffRef.current = BACKOFF_INICIAL_MS;
      void sincronizar();
    }
    function alDesconectar() {
      setOnline(false);
    }

    window.addEventListener("online", alConectar);
    window.addEventListener("offline", alDesconectar);

    return () => {
      montadoRef.current = false;
      window.removeEventListener("online", alConectar);
      window.removeEventListener("offline", alDesconectar);
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
    };
  }, [sincronizar]);

  return { online, pendientes, sincronizando, reintentarAhora };
}
