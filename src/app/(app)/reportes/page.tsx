import { requireRol } from "@/lib/auth/dal";
import { reportePeriodo } from "@/lib/reportes/actions";
import { ReportesClient } from "./_components/reportes-client";

// Reportes del negocio para el dueño (Sprint 8) — solo lectura, solo
// dueño-admin. Arranca en "hoy"; el selector de periodo vive en el cliente.
export default async function ReportesPage() {
  const sesion = await requireRol("dueno_admin");
  const reporte = await reportePeriodo({ tipo: "hoy" });

  return (
    <div className="flex flex-col gap-5">
      <div>
        <p className="mono text-[11px] text-muted-foreground">
          Reportes · {sesion.tenant.nombre}
        </p>
        <h1 className="font-heading text-2xl font-semibold tracking-tight">
          Reportes
        </h1>
      </div>

      <ReportesClient reporteInicial={reporte} />
    </div>
  );
}
