import { unstable_noStore as noStore } from "next/cache";
import { requireRol, tieneRol } from "@/lib/auth/dal";
import { listarProveedoresConSaldo } from "@/lib/proveedor/actions";
import { ProveedoresClient } from "./_components/proveedores-client";

// Proveedores (Sprint 9). Accesible para cajero y dueño-admin (recibir
// mercancía es tarea operativa); alta/edición del catálogo de proveedores se
// gatea a dueño-admin dentro del cliente (esDueno), con la política de la
// base como candado real.
export default async function ProveedoresPage() {
  noStore();
  const [sesion, proveedores] = await Promise.all([
    // Solo dueño (M1): compras y saldos de proveedor traen costos.
    requireRol("dueno_admin"),
    listarProveedoresConSaldo(),
  ]);

  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-end justify-between gap-3">
        <div>
          <p className="mono text-[11px] text-muted-foreground">
            {sesion.tenant.nombre}
          </p>
          <h1 className="font-heading text-2xl font-semibold tracking-tight">
            Proveedores
          </h1>
        </div>
        <span className="mono rounded-md border border-border bg-card px-2 py-1 text-[11px] text-muted-foreground">
          {proveedores.length} proveedor{proveedores.length !== 1 ? "es" : ""}
        </span>
      </div>

      <ProveedoresClient
        proveedoresIniciales={proveedores}
        esDueno={tieneRol(sesion, "dueno_admin")}
      />
    </div>
  );
}
