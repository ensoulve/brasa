import { requireSesion } from "@/lib/auth/dal";
import { turnoAbierto, resumenTurno } from "@/lib/turno/actions";
import { TurnoClient } from "./_components/turno-client";

// Turno y corte de caja (Sprint 5 · E4). resumenTurno depende de turno (su
// id), así que no puede ir en el mismo Promise.all — turnoAbierto() sí va en
// paralelo con requireSesion() (independientes entre sí).
export default async function TurnoPage() {
  const [sesion, turno] = await Promise.all([requireSesion(), turnoAbierto()]);
  const resumen = turno ? await resumenTurno(turno) : null;

  return (
    <div className="flex flex-col gap-5">
      <div>
        <p className="mono text-[11px] text-muted-foreground">
          Mostrador · {sesion.tenant.nombre}
        </p>
        <h1 className="font-heading text-2xl font-semibold tracking-tight">
          Turno
        </h1>
      </div>

      <TurnoClient turnoInicial={turno} resumenInicial={resumen} />
    </div>
  );
}
