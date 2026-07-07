import { unstable_noStore as noStore } from "next/cache";
import Link from "next/link";
import { Clock } from "lucide-react";
import { requireSesion } from "@/lib/auth/dal";
import { listarProductos } from "@/lib/catalogo/actions";
import { listarClientesConSaldo } from "@/lib/cliente/actions";
import { turnoAbierto } from "@/lib/turno/actions";
import { buttonVariants } from "@/components/ui/button";
import { CobroClient } from "./_components/cobro-client";
import { TurnoRefreshKeeper } from "./_components/turno-refresh-keeper";

// Pantalla principal del vertical Comercio: cobro de mostrador (Sprint 3 · E2).
// El carrito vive en el cliente; el catálogo se carga una vez (igual patrón
// que /catalogo) para que escanear sea instantáneo, sin red por artículo.
// Sprint 5: no deja cobrar sin turno abierto — el bloqueo real vive en
// crear_venta() del lado servidor (mejor esfuerzo, nunca truena, ver la
// migración 20260702000001_turnos_inventario.sql); esto es solo la puerta
// de entrada amigable para el camino en línea normal.
export default async function CobroPage() {
  noStore();
  // En paralelo: ninguna de las tres depende de las otras (RLS ya filtra
  // por el tenant vía el JWT de la cookie).
  const [sesion, productos, clientes, turno] = await Promise.all([
    requireSesion(),
    listarProductos({ soloActivos: true }),
    listarClientesConSaldo({ soloActivos: true }),
    turnoAbierto(),
  ]);

  return (
    <div className="flex flex-col gap-5">
      <TurnoRefreshKeeper tieneTurnoInicial={!!turno} />
      <div className="flex items-end justify-between gap-3">
        <div>
          <p className="mono text-[11px] text-muted-foreground">
            Mostrador · {sesion.tenant.nombre}
          </p>
          <h1 className="font-heading text-2xl font-semibold tracking-tight">
            Cobro de mostrador
          </h1>
        </div>
        <span className="mono rounded-md border border-border bg-card px-2 py-1 text-[11px] text-muted-foreground">
          Caja 1
        </span>
      </div>

      {turno ? (
        <CobroClient
          productosIniciales={productos}
          clientesIniciales={clientes}
          negocio={sesion.tenant.nombre}
          cajero={sesion.nombre}
        />
      ) : (
        <div className="flex min-h-[26rem] flex-col items-center justify-center gap-3 rounded-xl border border-border bg-card p-8 text-center">
          <div className="flex size-12 items-center justify-center rounded-full border border-border text-muted-foreground">
            <Clock className="size-6" />
          </div>
          <p className="max-w-xs text-sm text-muted-foreground">
            No tienes un turno abierto. Ábrelo para empezar a cobrar.
          </p>
          <Link href="/turno" className={buttonVariants({ className: "h-11" })}>
            Abrir turno
          </Link>
        </div>
      )}
    </div>
  );
}
