import { unstable_noStore as noStore } from "next/cache";
import { requireSesion } from "@/lib/auth/dal";
import { listarClientesConSaldo } from "@/lib/cliente/actions";
import { ClientesClient } from "./_components/clientes-client";

// Clientes de crédito (Sprint 7). Accesible para cajero y dueño-admin (el
// cajero necesita dar de alta un cliente en el mostrador). RLS filtra por
// tenant; listarClientesConSaldo no depende de la sesión, va en paralelo.
export default async function ClientesPage() {
  noStore();
  const [sesion, clientes] = await Promise.all([
    requireSesion(),
    listarClientesConSaldo(),
  ]);

  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-end justify-between gap-3">
        <div>
          <p className="mono text-[11px] text-muted-foreground">
            Clientes · {sesion.tenant.nombre}
          </p>
          <h1 className="font-heading text-2xl font-semibold tracking-tight">
            Clientes a crédito
          </h1>
        </div>
        <span className="mono rounded-md border border-border bg-card px-2 py-1 text-[11px] text-muted-foreground">
          {clientes.length} cliente{clientes.length !== 1 ? "s" : ""}
        </span>
      </div>

      <ClientesClient clientesIniciales={clientes} />
    </div>
  );
}
