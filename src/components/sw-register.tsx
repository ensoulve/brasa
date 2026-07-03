"use client";
// Registra el service worker del modo offline (Sprint 4 · E3) SOLO en
// producción real (`npm run preview`/deploy, donde NODE_ENV="production").
// En dev (`npm run dev`) nunca se registra uno nuevo, y si ya había uno
// instalado de una sesión anterior se desregistra y se borran sus cachés:
// el cache-first de `_next/static` servía bundles JS viejos entre reinicios
// del dev server, causando falsos hydration mismatch (ver AGENTS.md). No
// renderiza nada.

import { useEffect } from "react";

export function SwRegister() {
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;

    if (process.env.NODE_ENV === "production") {
      navigator.serviceWorker.register("/sw.js").catch(() => {
        // Sin service worker no hay caché de shell offline, pero la app
        // sigue funcionando en línea con normalidad — no es fatal.
      });
      return;
    }

    navigator.serviceWorker
      .getRegistrations()
      .then((regs) => Promise.all(regs.map((r) => r.unregister())))
      .catch(() => {});

    if ("caches" in window) {
      caches
        .keys()
        .then((keys) => Promise.all(keys.map((k) => caches.delete(k))))
        .catch(() => {});
    }
  }, []);

  return null;
}
