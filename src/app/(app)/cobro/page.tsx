import { unstable_noStore as noStore } from "next/cache";
import { requireSesion } from "@/lib/auth/dal";
import { listarProductos } from "@/lib/catalogo/actions";
import { listarClientesConSaldo } from "@/lib/cliente/actions";
import { turnoAbierto } from "@/lib/turno/actions";
import { CobroGate } from "./_components/cobro-gate";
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
    <div className="flex min-h-0 flex-1 flex-col gap-5">
      <TurnoRefreshKeeper tieneTurnoInicial={!!turno} />
      <div className="flex items-end justify-between gap-3">
        <div>
          <p className="mono text-[11px] text-muted-foreground">
            {sesion.tenant.nombre}
          </p>
          <h1 className="font-heading text-2xl font-semibold tracking-tight">
            Cobro de mostrador
          </h1>
        </div>
        <span className="mono rounded-md border border-border bg-card px-2 py-1 text-[11px] text-muted-foreground">
          Caja 1
        </span>
      </div>

      {/* La decisión final "¿hay turno?" la toma el gate en el cliente — la
          foto del servidor (`turno`) es solo el punto de partida; sin red,
          el estado local (turno-local.ts) puede saber algo más reciente que
          este render (Sprint 20 · Parte A3). */}
      <CobroGate
        hayTurnoInicial={!!turno}
        productosIniciales={productos}
        clientesIniciales={clientes}
        negocio={sesion.tenant.nombre}
        cajero={sesion.nombre}
        usuarioId={sesion.id}
        esDueno={sesion.roles.includes("dueno_admin")}
      />
    </div>
  );
}
