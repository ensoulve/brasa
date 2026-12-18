"use client";
// Crear cuenta con un código de alta (9-dic-2026). Con un código de TIENDA
// (empieza con T) se crea la tienda y su dueño; con uno de EMPLEADO (empieza
// con E, lo genera el dueño en Configuración) se entra a esa tienda como
// cajero. El campo "Nombre de la tienda" solo aparece con código de tienda.

import { useActionState, useState } from "react";
import Link from "next/link";
import { MailCheck } from "lucide-react";

import { registrarse, type RegistroState } from "./actions";
import { tipoDeCodigo } from "@/lib/alta/registro";
import { LARGO_MINIMO_CONTRASENA } from "@/lib/auth/contrasena";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ThemeToggle } from "@/components/theme-toggle";
import { LogoBrasa, Marca } from "@/components/marca";

export default function RegistroPage() {
  const [state, action, pending] = useActionState<RegistroState, FormData>(registrarse, undefined);
  // Controlados: React 19 limpia los campos sin estado de un <form action>
  // después de enviarlo, y con un error se perdería lo ya escrito. Las
  // contraseñas sí se limpian a propósito.
  const [codigo, setCodigo] = useState("");
  const [tienda, setTienda] = useState("");
  const [nombre, setNombre] = useState("");
  const [correo, setCorreo] = useState("");
  const tipo = tipoDeCodigo(codigo);

  return (
    <div className="flex min-h-dvh flex-col">
      <div className="flex justify-end p-4">
        <ThemeToggle />
      </div>

      <div className="flex flex-1 items-center justify-center px-4 pb-20">
        <div className="superficie w-full max-w-sm rounded-xl bg-card p-6">
          <div className="mb-6 flex flex-col items-center gap-3 text-center">
            <div className="flex items-center gap-2.5">
              <LogoBrasa className="bg-[var(--sidebar)] text-[var(--sidebar-primary)]" />
              <Marca grande />
            </div>
            <div>
              <h1 className="font-heading text-xl font-semibold tracking-tight">Crea tu cuenta</h1>
              <p className="mt-1 text-sm text-muted-foreground">Necesitas el código de alta que te dieron.</p>
            </div>
          </div>

          {state?.confirmarCorreo ? (
            <div role="status" className="flex flex-col items-center gap-3 text-center">
              <MailCheck className="size-6 text-success" />
              <p className="text-sm">
                Te mandamos un correo a <span className="font-medium">{state.confirmarCorreo}</span>. Ábrelo y toca
                el enlace para confirmar tu cuenta; después ya puedes entrar.
              </p>
              <Link href="/login" className="text-sm text-primary underline underline-offset-4">
                Ir a iniciar sesión
              </Link>
            </div>
          ) : (
            <form action={action} className="flex flex-col gap-4" noValidate>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="codigo">Código de alta</Label>
                <Input
                  id="codigo"
                  name="codigo"
                  autoComplete="off"
                  autoCapitalize="characters"
                  spellCheck={false}
                  required
                  autoFocus
                  value={codigo}
                  onChange={(e) => setCodigo(e.target.value)}
                  placeholder="T7KM-X3VD-HP9T-ABCD"
                  className="etiqueta h-11 uppercase"
                  aria-describedby="codigo-ayuda"
                />
                <p id="codigo-ayuda" className="text-xs text-muted-foreground">
                  {tipo === "tienda"
                    ? "Código de tienda: vas a crear tu tienda y quedar como dueño."
                    : tipo === "empleado"
                      ? "Código de empleado: vas a entrar a la tienda que te lo dio."
                      : "16 letras y números; empieza con T (tienda nueva) o E (empleado)."}
                </p>
              </div>

              {tipo === "tienda" && (
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="tienda">Nombre de la tienda</Label>
                  <Input
                    id="tienda"
                    name="tienda"
                    maxLength={60}
                    required
                    value={tienda}
                    onChange={(e) => setTienda(e.target.value)}
                    className="h-11"
                    placeholder="Así sale en el ticket"
                  />
                </div>
              )}

              <div className="flex flex-col gap-1.5">
                <Label htmlFor="nombre">Tu nombre</Label>
                <Input
                  id="nombre"
                  name="nombre"
                  autoComplete="name"
                  maxLength={80}
                  required
                  value={nombre}
                  onChange={(e) => setNombre(e.target.value)}
                  className="h-11"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <Label htmlFor="correo">Correo</Label>
                <Input
                  id="correo"
                  name="correo"
                  type="email"
                  autoComplete="username"
                  required
                  value={correo}
                  onChange={(e) => setCorreo(e.target.value)}
                  className="h-11"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <Label htmlFor="contrasena">Contraseña</Label>
                <Input
                  id="contrasena"
                  name="contrasena"
                  type="password"
                  autoComplete="new-password"
                  required
                  className="h-11"
                  aria-describedby="contrasena-ayuda"
                />
                <p id="contrasena-ayuda" className="text-xs text-muted-foreground">
                  Mínimo {LARGO_MINIMO_CONTRASENA} caracteres.
                </p>
              </div>

              <div className="flex flex-col gap-1.5">
                <Label htmlFor="confirmacion">Repite la contraseña</Label>
                <Input id="confirmacion" name="confirmacion" type="password" autoComplete="new-password" required className="h-11" />
              </div>

              {state?.error ? (
                <p role="alert" className="text-sm text-destructive">
                  {state.error}
                </p>
              ) : null}

              <Button type="submit" disabled={pending} className="mt-1 h-11 w-full text-base">
                {pending ? "Creando tu cuenta…" : "Crear cuenta"}
              </Button>

              <Link href="/login" className="text-center text-sm text-muted-foreground underline underline-offset-4">
                Ya tengo cuenta
              </Link>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
