"use client";

import { useActionState } from "react";
import { Store } from "lucide-react";

import { iniciarSesion, type LoginState } from "./actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ThemeToggle } from "@/components/theme-toggle";

export default function LoginPage() {
  const [state, action, pending] = useActionState<LoginState, FormData>(
    iniciarSesion,
    undefined,
  );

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

          <form action={action} className="flex flex-col gap-4">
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
          </form>
        </div>
      </div>
    </div>
  );
}
