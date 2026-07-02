"use client";
// Registra el service worker del modo offline (Sprint 4 · E3). No renderiza
// nada — solo dispara el registro una vez montado el árbol.

import { useEffect } from "react";

export function SwRegister() {
  useEffect(() => {
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {
        // Sin service worker no hay caché de shell offline, pero la app
        // sigue funcionando en línea con normalidad — no es fatal.
      });
    }
  }, []);

  return null;
}
