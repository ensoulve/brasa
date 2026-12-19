"use client";
// "Agregar empleado" (9-dic-2026): el dueño escribe para quién es y recibe un
// código de un solo uso. El código se muestra UNA vez (la base solo guarda su
// huella); la lista de abajo dice cuáles siguen pendientes y deja cancelarlos.

import { useState, useTransition } from "react";
import { UserPlus } from "lucide-react";
import { Input } from "@/components/ui/input";
import { ErrorBanner } from "@/components/ui/error-banner";
import { cancelarCodigoEmpleado, crearCodigoEmpleado, type CodigoNuevo } from "@/lib/alta/actions";
import { desenvolver, mensajeDeError } from "@/lib/acciones/resultado";

export interface CodigoPendiente {
  id: string;
  nota: string;
  expira_en: string;
}

function fecha(iso: string) {
  return new Date(iso).toLocaleDateString("es-MX", { day: "numeric", month: "short" });
}

export function CodigosEmpleado({ pendientes }: { pendientes: CodigoPendiente[] }) {
  const [nota, setNota] = useState("");
  const [nuevo, setNuevo] = useState<(CodigoNuevo & { nota: string }) | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function crear(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const para = nota.trim();
    if (!para) {
      setError("Escribe para quién es el código.");
      return;
    }
    setError(null);
    startTransition(async () => {
      try {
        const codigo = desenvolver(await crearCodigoEmpleado(para));
        setNuevo({ ...codigo, nota: para });
        setNota("");
      } catch (err) {
        setError(mensajeDeError(err, "No se pudo crear el código."));
      }
    });
  }

  function cancelar(id: string) {
    setError(null);
    startTransition(async () => {
      try {
        desenvolver(await cancelarCodigoEmpleado(id));
      } catch (err) {
        setError(mensajeDeError(err, "No se pudo cancelar el código."));
      }
    });
  }

  const boton =
    "h-11 rounded-md border border-border px-2.5 text-xs transition-colors hover:bg-accent disabled:opacity-50";

  return (
    <div className="mt-3 flex flex-col gap-3 border-t border-border pt-3">
      <form onSubmit={crear} className="flex flex-col gap-1.5">
        <label htmlFor="codigo-para" className="text-xs text-muted-foreground">
          Agregar empleado: ¿para quién es el código?
        </label>
        <div className="flex gap-2">
          <Input
            id="codigo-para"
            value={nota}
            onChange={(e) => setNota(e.target.value)}
            maxLength={80}
            placeholder="Nombre de la cajera"
            className="h-11 flex-1 text-sm"
          />
          <button type="submit" disabled={pending} className={`${boton} flex items-center gap-1.5 text-foreground`}>
            <UserPlus className="size-4" />
            Crear código
          </button>
        </div>
      </form>

      {nuevo && (
        <div role="status" className="rounded-md border border-border px-3 py-2 text-sm">
          <p>
            Código para <span className="font-medium">{nuevo.nota}</span>:
          </p>
          <p className="etiqueta my-1 text-lg font-semibold tracking-wider">{nuevo.codigo}</p>
          <p className="text-xs text-muted-foreground">
            Que entre a brasa.ensoulve.com/registro y lo escriba. Sirve una sola vez y vence el {fecha(nuevo.expira_en)}.
            Anótalo ahora: no se vuelve a mostrar.
          </p>
        </div>
      )}

      {error && <ErrorBanner>{error}</ErrorBanner>}

      {pendientes.length > 0 && (
        <ul className="flex flex-col gap-1.5">
          {pendientes.map((c) => (
            <li key={c.id} className="flex items-center justify-between gap-2 text-sm">
              <div className="flex flex-col">
                <span>{c.nota}</span>
                <span className="etiqueta text-xs text-muted-foreground">Código sin usar · vence el {fecha(c.expira_en)}</span>
              </div>
              <button type="button" onClick={() => cancelar(c.id)} disabled={pending} className={`${boton} text-muted-foreground`}>
                Cancelar código
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
