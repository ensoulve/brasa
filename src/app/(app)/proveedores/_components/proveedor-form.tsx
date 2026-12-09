"use client";
// Alta/edición de proveedor (Sprint 9). Solo se muestra a dueño-admin (el
// candado real vive en la política de la base, ver 20260707000003). Mismo
// patrón visual que ClienteForm.

import { useState, useTransition } from "react";
import { X, Plus, Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ErrorBanner } from "@/components/ui/error-banner";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { crearProveedor, actualizarProveedor } from "@/lib/proveedor/actions";
import type { Proveedor } from "@/lib/types";
import { desenvolver, mensajeDeError } from "@/lib/acciones/resultado";

export type ProveedorEditable = {
  proveedor_id: string;
  nombre: string;
  contacto: string | null;
  telefono: string | null;
};

interface Props {
  proveedor?: ProveedorEditable | null; // presente = edición
  onClose: () => void;
  onGuardado: (p: Proveedor) => void;
}

export function ProveedorForm({ proveedor, onClose, onGuardado }: Props) {
  const [nombre, setNombre]     = useState(proveedor?.nombre ?? "");
  const [contacto, setContacto] = useState(proveedor?.contacto ?? "");
  const [telefono, setTelefono] = useState(proveedor?.telefono ?? "");
  const [error, setError]       = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!nombre.trim()) { setError("El nombre es obligatorio."); return; }

    startTransition(async () => {
      try {
        const guardado = proveedor
          ? desenvolver(await actualizarProveedor(proveedor.proveedor_id, {
              nombre: nombre.trim(),
              contacto: contacto.trim() || null,
              telefono: telefono.trim() || null,
            }))
          : desenvolver(await crearProveedor({
              nombre: nombre.trim(),
              contacto: contacto.trim() || null,
              telefono: telefono.trim() || null,
            }));
        onGuardado(guardado);
        onClose();
      } catch (err) {
        setError(mensajeDeError(err, "Error al guardar el proveedor."));
      }
    });
  }

  return (
    <div className="clay-panel rounded-xl bg-card p-5">
      <style>{`
        @media (min-width: 640px) { .proveedor-grid { grid-template-columns: 1fr 1fr; } }
      `}</style>

      <div className="mb-4 flex items-center justify-between">
        <h2 className="font-heading text-base font-semibold">
          {proveedor ? "Editar proveedor" : "Agregar proveedor"}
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
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="proveedor-nombre">
            Nombre <span aria-hidden="true" className="text-destructive">*</span>
          </Label>
          <Input
            id="proveedor-nombre"
            required
            autoFocus
            placeholder="Nombre del proveedor"
            value={nombre}
            onChange={(e) => setNombre(e.target.value)}
            className="h-11"
          />
        </div>

        <div className="grid gap-4 proveedor-grid">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="proveedor-contacto">Contacto (opcional)</Label>
            <Input
              id="proveedor-contacto"
              placeholder="Nombre de quien atiende"
              value={contacto}
              onChange={(e) => setContacto(e.target.value)}
              className="h-11"
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="proveedor-telefono">Teléfono (opcional)</Label>
            <Input
              id="proveedor-telefono"
              type="tel"
              inputMode="numeric"
              placeholder="10 dígitos"
              value={telefono}
              onChange={(e) => setTelefono(e.target.value.replace(/\D/g, "").slice(0, 10))}
              className="h-11 font-mono"
            />
          </div>
        </div>

        {error && <ErrorBanner>{error}</ErrorBanner>}

        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onClose} className="h-11">
            Cancelar
          </Button>
          <Button type="submit" disabled={pending} className="clay-cta h-11 gap-2">
            {proveedor ? <Check className="size-4" /> : <Plus className="size-4" />}
            {pending ? "Guardando…" : proveedor ? "Guardar cambios" : "Guardar proveedor"}
          </Button>
        </div>
      </form>
    </div>
  );
}
