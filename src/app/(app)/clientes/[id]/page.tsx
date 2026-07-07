import { unstable_noStore as noStore } from "next/cache";
import { notFound } from "next/navigation";
import { requireSesion, tieneRol } from "@/lib/auth/dal";
import { estadoDeCuenta } from "@/lib/cliente/actions";
import { EstadoCuentaClient } from "./_components/estado-cuenta-client";

// Estado de cuenta de un cliente (Sprint 7): saldo, cargos/abonos y el botón de
// abonar. Next 16: params es async.
export default async function EstadoCuentaPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  noStore();
  const { id } = await params;

  const [sesion, estado] = await Promise.all([
    requireSesion(),
    estadoDeCuenta(id).catch(() => null),
  ]);

  if (!estado) notFound();

  return (
    <div className="flex flex-col gap-5">
      <div>
        <p className="mono text-[11px] text-muted-foreground">
          Clientes · {sesion.tenant.nombre}
        </p>
        <h1 className="font-heading text-2xl font-semibold tracking-tight">
          Estado de cuenta
        </h1>
      </div>

      <EstadoCuentaClient
        estadoInicial={estado}
        negocio={sesion.tenant.nombre}
        esDueno={tieneRol(sesion, "dueno_admin")}
      />
    </div>
  );
}
