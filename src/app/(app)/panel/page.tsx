import { requireRol } from "@/lib/auth/dal";
import { dineroFueraDeCorte, resumenHoy, turnoActual } from "@/lib/panel/actions";
import { cuentasPorCobrar } from "@/lib/cliente/actions";
import { listarResolucionesOffline } from "@/lib/cola-offline/actions";
import { PanelClient } from "./_components/panel-client";
import { ResolucionesOffline } from "./_components/resoluciones-offline";
import { listarLatidosCaja } from "@/lib/observabilidad/actions";
import { EstadoCajas } from "./_components/estado-cajas";

// Panel del dueño (Sprint 6 · E6) — solo lectura, solo dueño-admin.
export default async function PanelPage() {
  // requireRol es un candado de permisos, no una fuente de datos — corre
  // primero (mismo patrón que /configuracion) para no disparar trabajo de
  // base si un cajero no autorizado cae aquí. Las consultas de datos sí
  // son independientes entre sí y van en paralelo.
  const sesion = await requireRol("dueno_admin");
  const [resumen, turno, porCobrar, fueraDeCorte, resoluciones, latidos] = await Promise.all([
    resumenHoy(),
    turnoActual(),
    cuentasPorCobrar(),
    dineroFueraDeCorte(),
    listarResolucionesOffline(),
    // Si falla, el panel sigue: el estado de cajas es un extra, no el dato del día.
    listarLatidosCaja().catch(() => null),
  ]);

  return (
    <div className="flex flex-col gap-5">
      <div>
        <p className="mono text-[11px] text-muted-foreground">
          {sesion.tenant.nombre}
        </p>
        <h1 className="font-heading text-2xl font-semibold tracking-tight">
          Hoy
        </h1>
      </div>

      <PanelClient
        resumenInicial={resumen}
        turnoInicial={turno}
        porCobrarInicial={porCobrar}
        fueraDeCorteInicial={fueraDeCorte}
      />

      {latidos && <EstadoCajas latidos={latidos.latidos} ahora={latidos.consultadoEn} />}

      <ResolucionesOffline resoluciones={resoluciones} />
    </div>
  );
}
