import { unstable_noStore as noStore } from "next/cache";
import { notFound } from "next/navigation";
import { requireRol, tieneRol } from "@/lib/auth/dal";
import { obtenerProveedorDetalle } from "@/lib/proveedor/actions";
import { listarProductos } from "@/lib/catalogo/actions";
import { ProveedorDetalleClient } from "./_components/proveedor-detalle-client";

// Detalle de proveedor (Sprint 9): saldo pendiente, recibir mercancía e
// historial de compras. Next 16: params es async.
export default async function ProveedorDetallePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  noStore();
  const { id } = await params;

  const [sesion, detalle, productos] = await Promise.all([
    // Solo dueño (M1): compras y saldos de proveedor traen costos.
    requireRol("dueno_admin"),
    obtenerProveedorDetalle(id).catch(() => null),
    listarProductos({ soloActivos: true, conCostos: true }),
  ]);

  if (!detalle) notFound();

  return (
    <div className="flex flex-col gap-5">
      <div>
        <p className="mono text-[11px] text-muted-foreground">
          {sesion.tenant.nombre}
        </p>
        <h1 className="font-heading text-2xl font-semibold tracking-tight">
          Detalle de proveedor
        </h1>
      </div>

      <ProveedorDetalleClient
        detalleInicial={detalle}
        productosIniciales={productos}
        esDueno={tieneRol(sesion, "dueno_admin")}
      />
    </div>
  );
}
