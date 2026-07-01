"use client";
// Boundary de error del grupo (app). Sin esto, un error lanzado durante el
// render de un Server Component (p. ej. getSesion() cuando Supabase falla:
// red caída, error de PostgREST) tira la pantalla genérica de Next — malo en
// una caja registradora. Aquí damos una pantalla recuperable con "Reintentar".
// error.tsx debe ser Client Component y recibe { error, reset }.

import { useEffect } from "react";
import { AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function AppError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    // Deja rastro en consola/servidor para diagnosticar el fallo real.
    console.error("Error en (app):", error);
  }, [error]);

  return (
    <div className="flex min-h-[60dvh] flex-col items-center justify-center gap-4 px-4 text-center">
      <div className="flex size-12 items-center justify-center rounded-full border border-border text-muted-foreground">
        <AlertTriangle className="size-6" />
      </div>
      <div>
        <h1 className="font-heading text-xl font-semibold tracking-tight">
          Algo salió mal
        </h1>
        <p className="mt-1 max-w-sm text-sm text-muted-foreground">
          No se pudo cargar esta pantalla. Suele ser un problema momentáneo de
          conexión — vuelve a intentar. Si sigue fallando, recarga la página.
        </p>
      </div>
      <Button onClick={reset} className="h-11">
        Reintentar
      </Button>
    </div>
  );
}
