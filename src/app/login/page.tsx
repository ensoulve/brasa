"use client";

import { Suspense, useActionState, useEffect, useState } from "react";
import { Store } from "lucide-react";
import Link from "next/link";

import { iniciarSesion, type LoginState } from "./actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ThemeToggle } from "@/components/theme-toggle";
import { PinEntradaClient } from "./_components/pin-entrada-client";
import { AvisoSalida } from "./_components/aviso-salida";
import { desactivarModoPin } from "@/lib/offline/pin";

export default function LoginPage() {
  const [state, action, pending] = useActionState<LoginState, FormData>(
    iniciarSesion,
    undefined,
  );

  // Sin internet Y sin sesión válida, la pantalla ofrece "Entrar con PIN" en
  // vez del formulario normal (Sprint 20 · Parte A1/A2) — correo/contraseña
  // no puede funcionar sin red de todos modos. Arranca "en línea" en el
  // primer render del cliente (mismo patrón que useSincronizacion: el
  // servidor no conoce navigator.onLine) y se corrige de inmediato.
  //
  // navigator.onLine por sí solo NO basta: solo refleja si la interfaz de red
  // tiene un enlace, no si el origen realmente responde — un wifi de tienda
  // "conectado" pero sin ruta real a internet (el caso común en un comercio
  // con conexión inestable, justo el escenario que la Parte A existe para
  // cubrir) deja navigator.onLine en true mientras el correo/contraseña
  // truena en seco (el POST del Server Action no lo cubre el service worker).
  // Por eso, además del evento del navegador, se confirma con una petición
  // real y barata al propio origen; solo esa confirmación decide "en línea".
  const [online, setOnline] = useState(true);
  useEffect(() => {
    let vigente = true;

    async function confirmarConexionReal() {
      if (!navigator.onLine) {
        if (vigente) setOnline(false);
        return;
      }
      try {
        const controlador = new AbortController();
        const expira = setTimeout(() => controlador.abort(), 3000);
        await fetch("/manifest.json", { cache: "no-store", signal: controlador.signal });
        clearTimeout(expira);
        if (vigente) setOnline(true);
      } catch {
        if (vigente) setOnline(false);
      }
    }

    void confirmarConexionReal();

    function alConectar() {
      void confirmarConexionReal();
    }
    function alDesconectar() {
      setOnline(false);
    }
    window.addEventListener("online", alConectar);
    window.addEventListener("offline", alDesconectar);
    return () => {
      vigente = false;
      window.removeEventListener("online", alConectar);
      window.removeEventListener("offline", alDesconectar);
    };
  }, []);

  return (
    <div className="flex min-h-dvh flex-col">
      <div className="flex justify-end p-4">
        <ThemeToggle />
      </div>

      <div className="flex flex-1 items-center justify-center px-4 pb-20">
        <div className="clay-panel w-full max-w-sm rounded-xl bg-card p-6">
          <div className="mb-8 flex flex-col items-center gap-3 text-center">
            <div className="clay-nav-item flex size-11 items-center justify-center rounded-lg bg-card">
              <Store className="size-5 text-primary" />
            </div>
            <div>
              <h1 className="font-heading text-xl font-semibold tracking-tight">
                ENSOULVE Brasa
              </h1>
              <p className="mt-1 text-sm text-muted-foreground">
                Punto de venta — inicia sesión
              </p>
            </div>
          </div>

          {/* useSearchParams necesita su propio Suspense para no sacar toda
              la página del render estático. */}
          <Suspense fallback={null}>
            <AvisoSalida />
          </Suspense>

          {online ? (
            <form
              action={action}
              onSubmit={() => {
                // Bug 7 (autorevisión, 28-jul-2026): iniciarSesion() es un
                // Server Action — sessionStorage no existe ahí, así que no
                // puede limpiar "brasa-modo-pin" por su cuenta. Sin esto, un
                // dispositivo que entró antes por PIN y luego se loguea con
                // contraseña real se queda VIÉNDOSE como modo PIN para
                // siempre (AppShell nunca vuelve a leer la marca sola) —
                // un dueño-admin recién autenticado de verdad quedaba
                // bloqueado de su propia administración. Seguro limpiarla
                // aquí sin condicionar al resultado: este formulario SOLO
                // se muestra cuando `online` ya se confirmó de verdad (ver
                // el efecto de arriba), así que aunque la contraseña falle,
                // no hay ningún flujo de PIN alcanzable desde aquí al que
                // esta limpieza le haga falta.
                desactivarModoPin();
              }}
              className="flex flex-col gap-4"
            >
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="email">Correo</Label>
                <Input
                  id="email"
                  name="email"
                  type="email"
                  autoComplete="username"
                  required
                  autoFocus
                  placeholder="cajero@tienda.com"
                  className="h-11"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <Label htmlFor="password">Contraseña</Label>
                <Input
                  id="password"
                  name="password"
                  type="password"
                  autoComplete="current-password"
                  required
                  className="h-11"
                />
              </div>

              {state?.error ? (
                <p role="alert" className="text-sm text-destructive">
                  {state.error}
                </p>
              ) : null}

              <Button type="submit" disabled={pending} className="clay-cta mt-1 h-11 w-full text-base">
                {pending ? "Entrando…" : "Entrar"}
              </Button>

              <Link href="/registro" className="text-center text-sm text-muted-foreground underline underline-offset-4">
                Tengo un código de alta
              </Link>
            </form>
          ) : (
            <PinEntradaClient />
          )}
        </div>
      </div>
    </div>
  );
}
