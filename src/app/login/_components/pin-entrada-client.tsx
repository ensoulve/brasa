"use client";
// Desbloqueo por PIN local (Sprint 20 · Parte A1/A2) — se muestra en /login
// SOLO cuando no hay internet (ver page.tsx). Sin sesión de Supabase de por
// medio: acertar el PIN activa el modo PIN (roles siempre ['cajero'], ver
// src/lib/offline/pin.ts) y navega a /cobro con una navegación REAL
// (window.location) para que, offline, el service worker la sirva desde su
// respaldo en caché (un router.push de Next no pasa por ese camino).

import { useEffect, useState } from "react";
import { WifiOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ErrorBanner } from "@/components/ui/error-banner";
import { NumericKeypad, PinDots } from "@/components/ui/numeric-keypad";
import { activarModoPin, hayPinConfigurado, intentarPin } from "@/lib/offline/pin";

export function PinEntradaClient() {
  const [cargando, setCargando] = useState(true);
  const [hayPin, setHayPin] = useState(false);
  const [pin, setPin] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [verificando, setVerificando] = useState(false);

  useEffect(() => {
    let vivo = true;
    hayPinConfigurado().then((h) => {
      if (vivo) {
        setHayPin(h);
        setCargando(false);
      }
    });
    return () => {
      vivo = false;
    };
  }, []);

  function agregarDigito(d: string) {
    if (pin.length >= 6) return;
    setError(null);
    setPin((v) => v + d);
  }

  function borrar() {
    setError(null);
    setPin((v) => v.slice(0, -1));
  }

  async function entrar() {
    setVerificando(true);
    setError(null);
    try {
      const resultado = await intentarPin(pin);
      if (resultado.ok) {
        activarModoPin(resultado.identidad);
        // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- navegación real a propósito: sin internet solo una navegación completa la atiende el service worker
        window.location.href = "/cobro";
        return;
      }
      setPin("");
      if (resultado.motivo === "bloqueado") {
        const min = Math.ceil((resultado.segundosRestantes ?? 0) / 60);
        setError(`Demasiados intentos. Espera ${min} minuto${min === 1 ? "" : "s"} e intenta de nuevo.`);
      } else {
        setError("PIN incorrecto.");
      }
    } finally {
      setVerificando(false);
    }
  }

  if (cargando) return null;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-center gap-2 rounded-md border border-destructive/30 bg-destructive/3 px-3 py-2 text-sm text-destructive">
        <WifiOff className="size-4 shrink-0" />
        Sin conexión
      </div>

      {!hayPin ? (
        <p className="text-center text-sm text-muted-foreground">
          Sin internet y sin PIN configurado en este dispositivo. Conéctate a internet para iniciar sesión y configura uno desde el ícono de llave del encabezado.
        </p>
      ) : (
        <>
          <p className="text-center text-sm text-muted-foreground">
            Entra con tu PIN local para operar el mostrador sin conexión.
          </p>

          <PinDots valor={pin} />

          {error && <ErrorBanner>{error}</ErrorBanner>}

          <NumericKeypad onDigito={agregarDigito} onBorrar={borrar} disabled={verificando} />

          <Button
            onClick={entrar}
            disabled={pin.length < 4 || verificando}
            className="clay-cta h-11 w-full text-base"
          >
            {verificando ? "Verificando…" : "Entrar con PIN"}
          </Button>
        </>
      )}
    </div>
  );
}
