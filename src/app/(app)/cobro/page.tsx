import { unstable_noStore as noStore } from "next/cache";
import { requireSesion } from "@/lib/auth/dal";
import { listarProductos } from "@/lib/catalogo/actions";
import { CobroClient } from "./_components/cobro-client";

// Pantalla principal del vertical Comercio: cobro de mostrador (Sprint 3 · E2).
// El carrito vive en el cliente; el catálogo se carga una vez (igual patrón
// que /catalogo) para que escanear sea instantáneo, sin red por artículo.
export default async function CobroPage() {
  noStore();
  // En paralelo: listarProductos no depende de la sesión (RLS ya filtra por
  // el tenant vía el JWT de la cookie).
  const [sesion, productos] = await Promise.all([
    requireSesion(),
    listarProductos({ soloActivos: true }),
  ]);

  return (
    <div className="flex flex-col gap-5">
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

      <CobroClient productosIniciales={productos} />
    </div>
  );
}
