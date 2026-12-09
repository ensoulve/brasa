"use client";
// Apagado del sonido de "código no encontrado" (Sprint 18 · C3) — por
// dispositivo, en localStorage, mismo patrón que el tema claro/oscuro (no es
// una preferencia de cuenta ni de negocio). El sonido en sí vive en
// src/lib/cobro/sonido.ts.

import { useSyncExternalStore } from "react";
import { fijarSonidoError, sonidoErrorHabilitado, suscribirSonidoError } from "@/lib/cobro/sonido";

// En el servidor (y durante la hidratación) vale true, el default de
// sonidoErrorHabilitado; justo después React lee localStorage. Así no hay
// desajuste servidor/cliente (el mismo tipo que ya mordió con el tema).
const enServidor = () => true;

export function SonidoErrorToggle() {
  const habilitado = useSyncExternalStore(suscribirSonidoError, sonidoErrorHabilitado, enServidor);

  function alCambiar(e: React.ChangeEvent<HTMLInputElement>) {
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
