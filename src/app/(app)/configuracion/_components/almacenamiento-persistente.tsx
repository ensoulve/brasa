"use client";
// Resultado de navigator.storage.persist() (Sprint 20 · Parte A4). Se PIDE
// una sola vez en app-shell.tsx justo al iniciar sesión; aquí solo se
// CONSULTA el resultado actual (navigator.storage.persisted(), siempre
// fresco) — incluido el caso "el navegador lo negó": no puede ser un
// silencio, porque bajo presión de disco Chrome puede borrar la cola offline
// sin avisar si esto quedó negado.

import { useEffect, useState } from "react";
import { HardDrive } from "lucide-react";
import { cn } from "@/lib/utils";

type Estado = "cargando" | "concedido" | "negado" | "no-soportado";

const DETALLE: Record<Estado, { texto: string; clase: string }> = {
  cargando: { texto: "Comprobando…", clase: "text-muted-foreground" },
  concedido: {
    texto: "Concedido — la cola offline no se borra bajo presión de disco.",
    clase: "text-success",
  },
  negado: {
    texto: "El navegador lo negó — la cola offline podría borrarse si el disco anda justo de espacio.",
    clase: "text-warning",
  },
  "no-soportado": {
    texto: "Este navegador no soporta almacenamiento persistente.",
    clase: "text-muted-foreground",
  },
};

export function AlmacenamientoPersistente() {
  const [estado, setEstado] = useState<Estado>("cargando");

  useEffect(() => {
    // Todo se resuelve en la promesa (también "no soportado"): el estado se
    // fija en el callback, nunca de forma síncrona dentro del efecto.
    let vigente = true;
    const consulta: Promise<Estado> =
      typeof navigator !== "undefined" && navigator.storage?.persisted
        ? navigator.storage.persisted().then((persistido) => (persistido ? "concedido" : "negado"))
        : Promise.resolve("no-soportado");
    consulta
      .catch((): Estado => "no-soportado")
      .then((resultado) => {
        if (vigente) setEstado(resultado);
      });
    return () => {
      vigente = false;
    };
  }, []);

  const { texto, clase } = DETALLE[estado];

  return (
    <div className="flex items-start gap-2 text-sm">
      <HardDrive className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
      <div>
        <div className="text-foreground">Almacenamiento persistente</div>
        <div className={cn("text-xs", clase)}>{texto}</div>
      </div>
    </div>
  );
}
