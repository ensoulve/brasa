import { unstable_noStore as noStore } from "next/cache";
import { requireSesion, tieneRol } from "@/lib/auth/dal";
import { listarProductos } from "@/lib/catalogo/actions";
import { CatalogoClient } from "./_components/catalogo-client";

// Página del catálogo de productos (vertical Comercio, Sprint 2 · E1).
// Pantalla operativa: ancho casi completo (Sistema_de_Diseno §10).
// Accesible para cajero (lectura + alta al escanear) y dueño-admin (todo).
export default async function CatalogoPage() {
  noStore(); // siempre datos frescos (evita caché stale tras mutaciones)
  // En paralelo: listarProductos no depende de la sesión (RLS ya filtra por
  // el tenant vía el JWT de la cookie), así que no hay razón para esperar a
  // requireSesion() antes de pedirlo.
  const [sesion, productos] = await Promise.all([
    requireSesion(),
    listarProductos({ soloActivos: false }),
  ]);
  const esDueno = tieneRol(sesion, "dueno_admin");

  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-end justify-between gap-3">
        <div>
          <p className="mono text-[11px] text-muted-foreground">
            Catálogo · {sesion.tenant.nombre}
          </p>
          <h1 className="font-heading text-2xl font-semibold tracking-tight">
            Catálogo de productos
          </h1>
        </div>
        <span className="mono rounded-md border border-border bg-card px-2 py-1 text-[11px] text-muted-foreground">
          {productos.length} producto{productos.length !== 1 ? "s" : ""}
        </span>
      </div>

      <CatalogoClient productosIniciales={productos} esDueno={esDueno} />
    </div>
  );
}
