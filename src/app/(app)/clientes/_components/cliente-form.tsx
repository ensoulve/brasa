"use client";
// Alta/edición de cliente de crédito (Sprint 7). Mismo patrón visual que
// AgregarForm del catálogo: tarjeta con hairline, campos h-11, sin emojis.

import { useState, useTransition } from "react";
import { X, Plus, Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ErrorBanner } from "@/components/ui/error-banner";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { parsePeso } from "@/lib/catalogo/formato";
import { crearCliente, actualizarCliente } from "@/lib/cliente/actions";
import type { Cliente } from "@/lib/types";
import { desenvolver, mensajeDeError } from "@/lib/acciones/resultado";

export type ClienteEditable = {
  cliente_id: string;
  nombre: string;
  telefono: string | null;
  limite_credito: number | null;
};

interface Props {
  cliente?: ClienteEditable | null; // presente = edición
  onClose: () => void;
  onGuardado: (c: Cliente) => void;
}

export function ClienteForm({ cliente, onClose, onGuardado }: Props) {
  const [nombre, setNombre]     = useState(cliente?.nombre ?? "");
  const [telefono, setTelefono] = useState(cliente?.telefono ?? "");
  const [limiteStr, setLimiteStr] = useState(
    cliente?.limite_credito != null ? (cliente.limite_credito / 100).toFixed(2) : "",
  );
  const [error, setError]       = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!nombre.trim()) { setError("El nombre es obligatorio."); return; }

    // Vacío = sin límite (null). Con texto que no parsea, avisamos en vez de
    // guardar null en silencio.
    const limite = limiteStr.trim() ? parsePeso(limiteStr) : null;
    if (limiteStr.trim() && limite == null) {
      setError("Escribe un límite válido, o déjalo vacío para sin límite.");
      return;
    }

    startTransition(async () => {
      try {
        const guardado = cliente
          ? desenvolver(await actualizarCliente(cliente.cliente_id, {
              nombre: nombre.trim(),
              telefono: telefono.trim() || null,
              limite_credito: limite,
            }))
          : desenvolver(await crearCliente({
              nombre: nombre.trim(),
              telefono: telefono.trim() || null,
              limite_credito: limite,
            }));
        onGuardado(guardado);
        onClose();
      } catch (err) {
        setError(mensajeDeError(err, "Error al guardar el cliente."));
      }
    });
  }

  return (
    <div className="clay-panel rounded-xl bg-card p-5">
      <style>{`
        @media (min-width: 640px) { .cliente-grid { grid-template-columns: 1fr 1fr; } }
      `}</style>

      <div className="mb-4 flex items-center justify-between">
        <h2 className="font-heading text-base font-semibold">
          {cliente ? "Editar cliente" : "Agregar cliente"}
        </h2>
        <button
          type="button"
          onClick={onClose}
          aria-label="Cerrar formulario"
          className="flex size-11 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
        >
          <X className="size-4" />
        </button>
      </div>

      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        <div className="grid gap-4 cliente-grid">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="cliente-nombre">
              Nombre <span aria-hidden="true" className="text-destructive">*</span>
            </Label>
            <Input
              id="cliente-nombre"
              required
              autoFocus
              placeholder="Nombre del cliente"
              value={nombre}
              onChange={(e) => setNombre(e.target.value)}
              className="h-11"
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="cliente-telefono">Teléfono</Label>
            <Input
              id="cliente-telefono"
              type="tel"
              inputMode="numeric"
              placeholder="10 dígitos"
              value={telefono}
              onChange={(e) => setTelefono(e.target.value.replace(/\D/g, "").slice(0, 10))}
              className="h-11 font-mono"
            />
          </div>
        </div>

        <div className="flex flex-col gap-1.5">
          <Label htmlFor="cliente-limite">Límite de crédito (opcional)</Label>
          <div className="relative max-w-xs">
            <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground">$</span>
            <Input
              id="cliente-limite"
              type="text"
              inputMode="decimal"
              placeholder="0.00"
              value={limiteStr}
              onChange={(e) => setLimiteStr(e.target.value)}
              className="h-11 pl-7 font-mono"
            />
          </div>
          <p className="mono text-[11px] text-muted-foreground">
            Déjalo vacío para no imponer un límite.
          </p>
        </div>

        {error && <ErrorBanner>{error}</ErrorBanner>}

        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onClose} className="h-11">
            Cancelar
          </Button>
          <Button type="submit" disabled={pending} className="clay-cta h-11 gap-2">
            {cliente ? <Check className="size-4" /> : <Plus className="size-4" />}
            {pending ? "Guardando…" : cliente ? "Guardar cambios" : "Guardar cliente"}
          </Button>
        </div>
      </form>
    </div>
  );
}
