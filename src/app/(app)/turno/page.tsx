import { requireSesion } from "@/lib/auth/dal";
import { turnoAbierto, resumenTurno, listarMovimientosCaja } from "@/lib/turno/actions";
import { TurnoClient } from "./_components/turno-client";

// Turno y corte de caja (Sprint 5 · E4; movimientos de caja Sprint 13).
// resumenTurno y listarMovimientosCaja dependen de turno (su id), así que no van
// en el mismo Promise.all que turnoAbierto — pero sí en paralelo entre ellos.
export default async function TurnoPage() {
  const [sesion, turno] = await Promise.all([requireSesion(), turnoAbierto()]);
  const [resumen, movimientos] = turno
    ? await Promise.all([resumenTurno(turno), listarMovimientosCaja(turno.id)])
    : [null, []];

  const cajeroId = sesion.id;
  const esDuenoAdmin = sesion.roles.includes("dueno_admin");

  return (
    <div className="flex flex-col gap-5">
      <div>
        <p className="mono text-[11px] text-muted-foreground">
          {sesion.tenant.nombre}
        </p>
        <h1 className="font-heading text-2xl font-semibold tracking-tight">
          Turno
        </h1>
      </div>

      <TurnoClient
        turnoInicial={turno}
        resumenInicial={resumen}
        movimientosInicial={movimientos}
        cajeroId={cajeroId}
        esDuenoAdmin={esDuenoAdmin}
      />
    </div>
  );
}
