import { requireRol } from "@/lib/auth/dal";
import { resumenHoy, turnoActual } from "@/lib/panel/actions";
import { PanelClient } from "./_components/panel-client";

// Panel del dueño (Sprint 6 · E6) — solo lectura, solo dueño-admin.
export default async function PanelPage() {
  // requireRol es un candado de permisos, no una fuente de datos — corre
  // primero (mismo patrón que /configuracion) para no disparar trabajo de
  // base si un cajero no autorizado cae aquí. Las 2 consultas de datos sí
  // son independientes entre sí y van en paralelo.
  const sesion = await requireRol("dueno_admin");
  const [resumen, turno] = await Promise.all([resumenHoy(), turnoActual()]);

  return (
    <div className="flex flex-col gap-5">
      <div>
        <p className="mono text-[11px] text-muted-foreground">
          Panel · {sesion.tenant.nombre}
        </p>
        <h1 className="font-heading text-2xl font-semibold tracking-tight">
          Hoy
        </h1>
      </div>

      <PanelClient resumenInicial={resumen} turnoInicial={turno} />
    </div>
  );
}
