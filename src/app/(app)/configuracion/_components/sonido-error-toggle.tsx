"use client";
// Apagado del sonido de "código no encontrado" (Sprint 18 · C3) — por
// dispositivo, en localStorage, mismo patrón que el tema claro/oscuro (no es
// una preferencia de cuenta ni de negocio). El sonido en sí vive en
// src/lib/cobro/sonido.ts.

import { useEffect, useState } from "react";
import { fijarSonidoError, sonidoErrorHabilitado } from "@/lib/cobro/sonido";

export function SonidoErrorToggle() {
  // Arranca en true (el default de sonidoErrorHabilitado) hasta que el efecto
  // lea localStorage — evita el mismo tipo de desajuste servidor/cliente que
  // ya mordió con el tema (ver AGENTS.md, service worker).
  const [habilitado, setHabilitado] = useState(true);

  useEffect(() => {
    setHabilitado(sonidoErrorHabilitado());
  }, []);

  function alCambiar(e: React.ChangeEvent<HTMLInputElement>) {
    setHabilitado(e.target.checked);
    fijarSonidoError(e.target.checked);
  }

  return (
    <label className="flex h-11 cursor-pointer items-center gap-2 text-sm select-none">
      <input
        type="checkbox"
        checked={habilitado}
        onChange={alCambiar}
        className="size-4 accent-primary"
      />
      Sonido al escanear un código no encontrado
    </label>
  );
}
