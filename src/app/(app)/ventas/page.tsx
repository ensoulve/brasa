import { requireRol } from "@/lib/auth/dal";
import { turnoAbierto, resumenTurno } from "@/lib/turno/actions";
import { listarVentasDelTurno, listarVentasDeHoy } from "@/lib/ventas/actions";
import { VentasClient } from "./_components/ventas-client";

export const dynamic = "force-dynamic";

// "Ventas del día" + devoluciones (Sprint 10A). Solo dueño-admin (como
// /reportes y /panel): devolver/cancelar regresa efectivo del cajón — acción
// financiera, no de mostrador (decisión de Jesús, 11-jul). El RPC
// registrar_devolucion() reafirma el gate del lado servidor.
export default async function VentasPage() {
  const sesion = await requireRol("dueno_admin");
  const turno = await turnoAbierto();

  // Con turno abierto: su lista + el resumen (para el efectivo esperado en vivo).
  // Sin turno: las de hoy (no se puede devolver sin turno, pero sí consultar).
  const [ventas, resumen] = turno
    ? await Promise.all([listarVentasDelTurno(turno.id), resumenTurno(turno)])
    : [await listarVentasDeHoy(), null];

  return (
    <div className="flex flex-col gap-5">
      <div>
        <p className="mono text-[11px] text-muted-foreground">
          Ventas del día · {sesion.tenant.nombre}
        </p>
        <h1 className="font-heading text-2xl font-semibold tracking-tight">Ventas del día</h1>
      </div>

      <VentasClient
        turnoInicial={turno}
        resumenInicial={resumen}
        ventasIniciales={ventas}
        negocio={sesion.tenant.nombre}
      />
    </div>
  );
}
