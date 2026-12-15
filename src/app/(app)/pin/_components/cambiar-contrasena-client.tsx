"use client";
// Cambiar la contraseña propia (9-dic-2026). Vive junto al PIN porque las dos
// son "cómo entro yo": la contraseña con internet, el PIN sin él. Campos
// <input type="password"> con su autocomplete, a propósito: aquí sí conviene
// que el gestor de contraseñas del navegador ofrezca guardar la nueva.

import { useState } from "react";
import { Check, LockKeyhole } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ErrorBanner } from "@/components/ui/error-banner";
import { cambiarContrasena } from "@/lib/auth/contrasena-actions";
import { LARGO_MINIMO_CONTRASENA, problemaConContrasenaNueva } from "@/lib/auth/contrasena";
import { desenvolver, mensajeDeError } from "@/lib/acciones/resultado";

export function CambiarContrasenaClient() {
  const [actual, setActual] = useState("");
  const [nueva, setNueva] = useState("");
  const [confirmacion, setConfirmacion] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [listo, setListo] = useState(false);

  async function guardar(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (guardando) return;
    if (!actual) {
      setError("Escribe tu contraseña actual.");
      return;
    }
    const problema = problemaConContrasenaNueva(actual, nueva, confirmacion);
    if (problema) {
      setError(problema);
      return;
    }
    if (!navigator.onLine) {
      setError("Necesitas internet para cambiar tu contraseña.");
      return;
    }
    setError(null);
    setGuardando(true);
    try {
      desenvolver(await cambiarContrasena(actual, nueva, confirmacion));
      setActual("");
      setNueva("");
      setConfirmacion("");
      setListo(true);
    } catch (err) {
      setError(mensajeDeError(err, "No se pudo cambiar la contraseña."));
    } finally {
      setGuardando(false);
    }
  }

  if (listo) {
    return (
      <section className="clay-panel flex w-full max-w-sm flex-col items-center gap-3 rounded-xl bg-card p-6 text-center">
        <div className="flex size-12 items-center justify-center rounded-full border border-success/30 bg-success/5 text-success">
          <Check className="size-6" />
        </div>
        <h2 className="font-heading text-base font-semibold" role="status">
          Contraseña cambiada
        </h2>
        <p className="text-sm text-muted-foreground">La próxima vez que entres, usa la nueva.</p>
        <Button onClick={() => setListo(false)} variant="outline" className="h-11 w-full">
          Cambiarla otra vez
        </Button>
      </section>
    );
  }

  return (
    <form onSubmit={guardar} className="clay-panel flex w-full max-w-sm flex-col gap-4 rounded-xl bg-card p-6" noValidate>
      <div className="flex flex-col items-center gap-2 text-center">
        <div className="clay-nav-item flex size-11 items-center justify-center rounded-lg bg-card text-primary">
          <LockKeyhole className="size-5" />
        </div>
        <h2 className="font-heading text-base font-semibold">Cambia tu contraseña</h2>
        <p className="text-sm text-muted-foreground">
          La que usas para entrar con internet. Mínimo {LARGO_MINIMO_CONTRASENA} caracteres.
        </p>
      </div>

      <div className="flex flex-col gap-1.5">
        <label htmlFor="contrasena-actual" className="text-xs text-muted-foreground">Contraseña actual</label>
        <Input
          id="contrasena-actual"
          type="password"
          autoComplete="current-password"
          value={actual}
          onChange={(e) => setActual(e.target.value)}
          className="h-11"
        />
      </div>
      <div className="flex flex-col gap-1.5">
        <label htmlFor="contrasena-nueva" className="text-xs text-muted-foreground">Contraseña nueva</label>
        <Input
          id="contrasena-nueva"
          type="password"
          autoComplete="new-password"
          value={nueva}
          onChange={(e) => setNueva(e.target.value)}
          className="h-11"
        />
      </div>
      <div className="flex flex-col gap-1.5">
        <label htmlFor="contrasena-confirmacion" className="text-xs text-muted-foreground">Repite la contraseña nueva</label>
        <Input
          id="contrasena-confirmacion"
          type="password"
          autoComplete="new-password"
          value={confirmacion}
          onChange={(e) => setConfirmacion(e.target.value)}
          className="h-11"
        />
      </div>

      {error && <ErrorBanner>{error}</ErrorBanner>}

      <Button type="submit" disabled={guardando} className="clay-cta h-11 w-full text-base">
        {guardando ? "Guardando…" : "Cambiar contraseña"}
      </Button>
    </form>
  );
}
