import { ScanLine } from "lucide-react";

import { requireSesion } from "@/lib/auth/dal";
import { Button } from "@/components/ui/button";

// Pantalla principal del vertical Comercio: cobro de mostrador.
// Sprint 1 = esqueleto (claro/oscuro). El escáner y el cobro real llegan en S3.
export default async function CobroPage() {
  const sesion = await requireSesion();

  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-end justify-between gap-3">
        <div>
          <p className="mono text-[11px] text-muted-foreground">
            Mostrador · {sesion.tenant.nombre}
          </p>
          <h1 className="font-heading text-2xl font-semibold tracking-tight">
            Cobro de mostrador
          </h1>
        </div>
        <span className="mono rounded-md border border-border bg-card px-2 py-1 text-[11px] text-muted-foreground">
          Caja 1
        </span>
      </div>

      <div className="grid gap-4 lg:grid-cols-[1fr_22rem]">
        {/* Ticket */}
        <section className="flex min-h-[22rem] flex-col rounded-xl border border-border bg-card">
          <div className="flex items-center justify-between border-b border-border px-4 py-2.5">
            <span className="mono text-[11px] text-muted-foreground">Ticket</span>
            <span className="mono text-[11px] text-muted-foreground">0 artículos</span>
          </div>
          <div className="flex flex-1 flex-col items-center justify-center gap-3 p-8 text-center">
            <div className="flex size-12 items-center justify-center rounded-full border border-border text-muted-foreground">
              <ScanLine className="size-6" />
            </div>
            <p className="max-w-xs text-sm text-muted-foreground">
              Escanea un producto para empezar la venta. El escáner y el cobro
              llegan en el Sprint 3.
            </p>
          </div>
        </section>

        {/* Totales */}
        <aside className="flex h-fit flex-col gap-4 rounded-xl border border-border bg-card p-4">
          <div className="flex items-baseline justify-between">
            <span className="mono text-[11px] text-muted-foreground">Total</span>
            <span className="font-heading text-3xl font-semibold tabular-nums">
              $0.00
            </span>
          </div>
          <p className="text-xs text-muted-foreground">IVA incluido</p>
          <Button disabled className="h-12 w-full text-base">
            Cobrar
          </Button>
          <p className="text-center text-xs text-muted-foreground">
            Vista preliminar — cimientos del Sprint 1.
          </p>
        </aside>
      </div>
    </div>
  );
}
