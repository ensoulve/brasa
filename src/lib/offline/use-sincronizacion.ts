"use client";
// Hook de sincronización offline (Sprint 4 · E3). Expone el estado de
// conexión y de la cola para el indicador visible ("modo offline") y
// mantiene la cola drenándose sola: al reconectar, y mientras sigan
// quedando pendientes, con reintento en backoff creciente (5s -> 10s -> 20s
// -> tope 30s) para no martillar una conexión que sigue caída (p. ej. wifi
// conectado pero sin internet real) ni tardar de más en cuanto vuelve.

import { useCallback, useEffect, useRef, useState } from "react";
import { listarAbonosPendientes, listarPendientes, type AbonoPendiente, type VentaPendiente } from "./cola";
import { listarEventosTurnoPendientes, type EventoTurnoPendiente } from "./cola-turno";
import { sincronizarTodoEnOrden } from "./sincronizar";
import { marcarSincronizacionExitosa } from "./frescura";
import { sincronizarRevocacionesPin } from "./pin";
import { CADA_MS as LATIDO_CADA_MS, enviarLatido } from "@/lib/observabilidad/latido";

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
  const [abonosPendientes, setAbonosPendientes] = useState<AbonoPendiente[]>([]);
  const [turnoPendientes, setTurnoPendientes] = useState<EventoTurnoPendiente[]>([]);
  const [sincronizando, setSincronizando] = useState(false);

  const backoffRef = useRef(BACKOFF_INICIAL_MS);
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const montadoRef = useRef(true);

  // Lee TODO lo pendiente (ventas + abonos + eventos de turno). Devuelve
  // cuántos vale la pena seguir reintentando en backoff: lo que espera a otra
  // persona u otra tienda no se va a resolver con esta sesión, así que se
  // reintenta al volver a cargar la página (cuando entra su dueño), con
  // "Reintentar ahora" o desde "Revisar pendientes", no cada 30 s.
  const refrescarPendientes = useCallback(async () => {
    const [ventas, abonos, turno] = await Promise.all([
      listarPendientes(),
      listarAbonosPendientes(),
      listarEventosTurnoPendientes(),
    ]);
    if (montadoRef.current) {
      setPendientes(ventas);
      setAbonosPendientes(abonos);
      setTurnoPendientes(turno);
    }
    // Latido de la caja (observabilidad): el dueño ve en su panel lo que esta
    // caja tiene sin subir. En segundo plano; nunca frena la sincronización.
    void enviarLatido(ventas, abonos, turno);
    const reintentable = (r: { esperando?: string }) => !r.esperando;
    return ventas.filter(reintentable).length + abonos.filter(reintentable).length + turno.filter(reintentable).length;
  }, []);

  const sincronizar = useCallback(async function syncFn() {
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }

    if (montadoRef.current) setSincronizando(true);
    try {
      // Ventas, abonos y eventos de turno en UN solo orden cronológico (hora
      // real de cada uno). Antes iba "todo el turno primero": con un día
      // offline, el servidor cerraba el turno antes de recibir sus ventas y
      // ese efectivo no salía en ningún corte (auditoría 9-dic-2026, A2).
      await sincronizarTodoEnOrden();
      // Revocación de PIN (§5.1): mejor esfuerzo — un fallo aquí (sin sesión
      // real, p. ej. en modo PIN) no debe tumbar el resto del ciclo.
      try {
        await sincronizarRevocacionesPin();
      } catch {
        // silencioso a propósito: sin sesión real (modo PIN) esto siempre
        // falla, y es exactamente el caso normal mientras no haya un
        // re-login — no es un error que el cajero necesite ver.
      }
    } finally {
      if (montadoRef.current) setSincronizando(false);
    }

    const totalPendiente = await refrescarPendientes();
    if (totalPendiente === 0) {
      // (Puede quedar algo esperando a su dueño: la frescura solo dice
      // cuándo contestó el servidor por última vez.)
      backoffRef.current = BACKOFF_INICIAL_MS;
      // Marca frescura SOLO si de verdad hay conexión — con la cola vacía
      // offline (nada que sincronizar) este ciclo también "termina en 0"
      // sin haber confirmado nada con el servidor; navigator.onLine (no el
      // estado `online` del hook, que puede ir un paso atrás) es la lectura
      // más directa disponible aquí.
      if (typeof navigator !== "undefined" && navigator.onLine) {
        marcarSincronizacionExitosa();
      }
      return;
    }

    timeoutRef.current = setTimeout(() => void syncFn(), backoffRef.current);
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
    // Latido aunque la cola esté vacía y nada dispare una sincronización
    // (la cajera puede pasar el día entero en /cobro sin navegar).
    const latido = setInterval(() => void refrescarPendientes(), LATIDO_CADA_MS);

    return () => {
      clearInterval(latido);
      montadoRef.current = false;
      window.removeEventListener("online", alConectar);
      window.removeEventListener("offline", alDesconectar);
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
    };
  }, [sincronizar, refrescarPendientes]);

  return { online, pendientes, abonosPendientes, turnoPendientes, sincronizando, reintentarAhora, refrescarPendientes };
}
