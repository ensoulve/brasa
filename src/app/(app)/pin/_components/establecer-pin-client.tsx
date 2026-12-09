"use client";
// Configurar el PIN local (Sprint 20 · Parte A1). Dos pasos: capturar +
// confirmar (mismo criterio de "vuelve a teclearlo" que cualquier alta de
// contraseña). Guarda el hash local (pin.ts) y limpia cualquier revocación
// vieja del lado servidor (pin-actions.ts) — en ese orden: si el paso del
// servidor fallara, no queremos un PIN local "listo" que en realidad sigue
// marcado como revocado.

import { useState } from "react";
import { Check, KeyRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ErrorBanner } from "@/components/ui/error-banner";
import { NumericKeypad, PinDots } from "@/components/ui/numeric-keypad";
import { establecerPinLocal } from "@/lib/offline/pin";
import { confirmarPinLocalEstablecido } from "@/lib/auth/pin-actions";
import { desenvolver, mensajeDeError } from "@/lib/acciones/resultado";

type Paso = "capturar" | "confirmar" | "listo";

interface Props {
  usuarioId: string;
  nombre: string;
}

export function EstablecerPinClient({ usuarioId, nombre }: Props) {
  const [paso, setPaso] = useState<Paso>("capturar");
  const [pin, setPin] = useState("");
  const [confirmacion, setConfirmacion] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);

  const valorActual = paso === "confirmar" ? confirmacion : pin;

  function agregarDigito(d: string) {
    if (valorActual.length >= 6) return;
    setError(null);
    if (paso === "confirmar") setConfirmacion((v) => v + d);
    else setPin((v) => v + d);
  }

  function borrar() {
    setError(null);
    if (paso === "confirmar") setConfirmacion((v) => v.slice(0, -1));
    else setPin((v) => v.slice(0, -1));
  }

  function continuarCaptura() {
    if (pin.length < 4) {
      setError("El PIN debe tener al menos 4 dígitos.");
      return;
    }
    setError(null);
    setPaso("confirmar");
  }

  async function confirmar() {
    if (confirmacion !== pin) {
      setError("Los PIN no coinciden. Intenta de nuevo.");
      setConfirmacion("");
      return;
    }
    if (!navigator.onLine) {
      setError("Necesitas internet para establecer tu PIN.");
      return;
    }
    setGuardando(true);
    try {
      await establecerPinLocal(usuarioId, nombre, pin);
      desenvolver(await confirmarPinLocalEstablecido());
      setPaso("listo");
    } catch (e) {
      setError(mensajeDeError(e, "No se pudo guardar el PIN."));
    } finally {
      setGuardando(false);
    }
  }

  function reiniciar() {
    setPaso("capturar");
    setPin("");
    setConfirmacion("");
    setError(null);
  }

  if (paso === "listo") {
    return (
      <section className="clay-panel flex w-full max-w-sm flex-col items-center gap-3 rounded-xl bg-card p-6 text-center">
        <div className="flex size-12 items-center justify-center rounded-full border border-success/30 bg-success/5 text-success">
          <Check className="size-6" />
        </div>
        <h2 className="font-heading text-base font-semibold">PIN configurado</h2>
        <p className="text-sm text-muted-foreground">
          {nombre}, con este PIN podrás entrar sin internet en ESTE dispositivo — solo para cobrar, sin acceso a administración.
        </p>
        <Button onClick={reiniciar} variant="outline" className="h-11 w-full">
          Cambiar PIN
        </Button>
      </section>
    );
  }

  return (
    <section className="clay-panel flex w-full max-w-sm flex-col gap-4 rounded-xl bg-card p-6">
      <div className="flex flex-col items-center gap-2 text-center">
        <div className="clay-nav-item flex size-11 items-center justify-center rounded-lg bg-card text-primary">
          <KeyRound className="size-5" />
        </div>
        <h2 className="font-heading text-base font-semibold">
          {paso === "capturar" ? "Configura tu PIN" : "Confírmalo"}
        </h2>
        <p className="text-sm text-muted-foreground">
          {paso === "capturar"
            ? "4 a 6 dígitos. Te sirve para entrar sin internet en este aparato, solo para cobrar."
            : "Vuelve a teclearlo para confirmarlo."}
        </p>
      </div>

      <PinDots valor={valorActual} />

      {error && <ErrorBanner>{error}</ErrorBanner>}

      <NumericKeypad onDigito={agregarDigito} onBorrar={borrar} disabled={guardando} />

      <Button
        onClick={paso === "capturar" ? continuarCaptura : confirmar}
        disabled={valorActual.length < 4 || guardando}
        className="clay-cta h-11 w-full text-base"
      >
        {guardando ? "Guardando…" : paso === "capturar" ? "Continuar" : "Confirmar PIN"}
      </Button>
    </section>
  );
}
