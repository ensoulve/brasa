"use client";
// Nombre de la tienda (plan de lanzamiento, Fase 1). Sale en el encabezado de
// cada ticket; solo el dueño lo cambia (la página ya lo exige, la acción y la
// base también). Se ve como texto con "Cambiar"; al editar, Enter guarda y
// Escape cancela.

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ErrorBanner } from "@/components/ui/error-banner";
import { cambiarNombreNegocio } from "@/lib/negocio/actions";
import { NOMBRE_NEGOCIO_MAX } from "@/lib/negocio/limites";
import { desenvolver, mensajeDeError } from "@/lib/acciones/resultado";

export function NombreNegocioForm({ nombreInicial }: { nombreInicial: string }) {
  const [nombre, setNombre] = useState(nombreInicial);
  const [borrador, setBorrador] = useState(nombreInicial);
  const [editando, setEditando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [guardado, setGuardado] = useState(false);
  const [pending, startTransition] = useTransition();

  function abrir() {
    setBorrador(nombre);
    setError(null);
    setGuardado(false);
    setEditando(true);
  }

  function guardar() {
    const limpio = borrador.replace(/\s+/g, " ").trim();
    if (limpio === "") {
      setError("Escribe el nombre de la tienda.");
      return;
    }
    if (limpio === nombre) {
      setEditando(false);
      return;
    }
    setError(null);
    startTransition(async () => {
      try {
        const nuevo = desenvolver(await cambiarNombreNegocio(limpio));
        setNombre(nuevo);
        setEditando(false);
        setGuardado(true);
      } catch (e) {
        setError(mensajeDeError(e, "No se pudo cambiar el nombre de la tienda."));
      }
    });
  }

  if (!editando) {
    return (
      <div className="flex flex-col gap-1">
        <div className="flex items-center justify-between gap-3">
          <span className="text-muted-foreground">Nombre</span>
          <span className="flex min-w-0 items-center gap-2">
            <span className="truncate font-medium">{nombre}</span>
            <button
              type="button"
              onClick={abrir}
              className="mono h-11 shrink-0 px-1 text-[11px] text-primary hover:underline"
            >
              Cambiar
            </button>
          </span>
        </div>
        {guardado && (
          <p role="status" className="text-[11px] text-muted-foreground">
            Guardado. Los tickets nuevos ya salen con este nombre.
          </p>
        )}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-2">
      <label htmlFor="nombre-negocio" className="text-muted-foreground">
        Nombre de la tienda
      </label>
      <Input
        id="nombre-negocio"
        value={borrador}
        maxLength={NOMBRE_NEGOCIO_MAX}
        autoFocus
        autoComplete="off"
        onChange={(e) => setBorrador(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") guardar();
          if (e.key === "Escape") setEditando(false);
        }}
        className="h-11"
      />
      <p className="text-[11px] text-muted-foreground">
        Sale en el encabezado de cada ticket. Máximo {NOMBRE_NEGOCIO_MAX} caracteres ({borrador.length}/{NOMBRE_NEGOCIO_MAX}).
      </p>
      {error && <ErrorBanner>{error}</ErrorBanner>}
      <div className="flex gap-2">
        <Button type="button" onClick={guardar} disabled={pending} className="clay-cta h-11 flex-1">
          {pending ? "Guardando…" : "Guardar"}
        </Button>
        <button
          type="button"
          onClick={() => setEditando(false)}
          disabled={pending}
          className="h-11 rounded-md border border-border px-4 text-sm text-muted-foreground transition-colors hover:bg-accent"
        >
          Cancelar
        </button>
      </div>
    </div>
  );
}
