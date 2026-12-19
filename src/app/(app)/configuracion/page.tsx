import { Check } from "lucide-react";
import { requireRol } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";
import { ConexionImpresora } from "./_components/conexion-impresora";
import { SonidoErrorToggle } from "./_components/sonido-error-toggle";
import { AlmacenamientoPersistente } from "./_components/almacenamiento-persistente";
import { RevocarPinBoton } from "./_components/revocar-pin-boton";
import { BajaUsuarioBoton } from "./_components/baja-usuario-boton";
import { NombreNegocioForm } from "./_components/nombre-negocio-form";
import { CodigosEmpleado, type CodigoPendiente } from "./_components/codigos-empleado";

// Solo dueño-admin (un cajero es redirigido a /cobro). Lee datos del tenant
// bajo RLS: lo que se ve aquí ya viene filtrado al tenant del usuario.
export default async function ConfiguracionPage() {
  // requireRol es un candado de permisos, no una fuente de datos — corre
  // primero (ya es 1 sola consulta) para no disparar trabajo de base si un
  // cajero no autorizado cae aquí. Las 3 consultas de datos sí son
  // independientes entre sí y van en paralelo.
  const sesion = await requireRol("dueno_admin");
  const supabase = await createClient();

  const [{ data: sucursales }, { data: personas }, { data: codigos }] = await Promise.all([
    supabase.from("sucursal").select("nombre, zona_horaria").order("nombre"),
    supabase
      .from("perfil")
      .select("id, nombre, activo, pin_revocado_en, usuario_rol ( rol:rol_id ( nombre ) )")
      .order("nombre"),
    supabase.rpc("codigos_empleado_pendientes"),
  ]);

  // Activos primero; dentro de cada grupo, el orden de la base.
  const modulos = Object.entries(sesion.tenant.modulos_activos).sort((a, b) => Number(b[1]) - Number(a[1]));

  return (
    <div className="flex flex-col gap-5">
      {/* Tailwind v4 no genera prefixes responsivos en este proyecto (ver
          AGENTS.md) — el grid de 2 columnas va por media query nominada. */}
      <style>{`
        @media (min-width: 768px) {
          .config-grid { grid-template-columns: 1fr 1fr; }
        }
      `}</style>

      <div>
        <h1 className="font-heading text-2xl font-semibold tracking-tight">
          Configuración
        </h1>
      </div>

      <div className="config-grid grid gap-4">
        {/* Negocio */}
        <section className="superficie rounded-xl bg-card p-4">
          <h2 className="mb-3 text-sm font-semibold">Negocio</h2>
          <div className="mb-2 text-sm">
            <NombreNegocioForm nombreInicial={sesion.tenant.nombre} />
          </div>
          <dl className="flex flex-col gap-2 text-sm">
            <Row k="Giro" v={sesion.tenant.tipo_negocio} />
            <Row k="Familia" v={sesion.tenant.familia} />
          </dl>
        </section>

        {/* Sucursales */}
        <section className="superficie rounded-xl bg-card p-4">
          <h2 className="mb-3 text-sm font-semibold">Sucursales</h2>
          <ul className="flex flex-col gap-2 text-sm">
            {(sucursales ?? []).map((s, i) => (
              <li key={i} className="flex items-center justify-between">
                <span>{s.nombre}</span>
                <span className="etiqueta text-xs text-muted-foreground" title={s.zona_horaria}>
                  Hora de {zonaLegible(s.zona_horaria)}
                </span>
              </li>
            ))}
            {(!sucursales || sucursales.length === 0) && (
              <li className="text-muted-foreground">Sin sucursales.</li>
            )}
          </ul>
        </section>

        {/* Equipo */}
        <section className="superficie rounded-xl bg-card p-4">
          <h2 className="mb-3 text-sm font-semibold">Equipo</h2>
          <ul className="flex flex-col gap-2 text-sm">
            {(personas ?? []).map((p) => {
              const persona = p as {
                id: string;
                nombre: string;
                activo: boolean;
                pin_revocado_en: string | null;
                usuario_rol: { rol: { nombre: string } | { nombre: string }[] | null }[];
              };
              const roles = (persona.usuario_rol ?? [])
                .map((ur) => (Array.isArray(ur.rol) ? ur.rol[0]?.nombre : ur.rol?.nombre))
                .filter(Boolean)
                .join(", ");
              const esUnoMismo = persona.id === sesion.id;
              return (
                <li key={persona.id} className="border-b border-border pb-2 last:border-b-0 last:pb-0">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-col">
                      <span className={persona.activo ? undefined : "text-muted-foreground line-through"}>
                        {persona.nombre}
                      </span>
                      <span className="etiqueta text-xs text-muted-foreground">
                        {persona.activo ? roles || "—" : "Dado de baja"}
                      </span>
                    </div>
                    {/* PIN local (Sprint 20 · Parte A1): revocación por persona
                        — surte efecto en la próxima sincronización de SU
                        dispositivo. La key incluye la marca para que, al dar
                        de baja (que también revoca), el botón se actualice. */}
                    <div className="flex flex-wrap items-center justify-end gap-2">
                      {persona.activo && (
                        <RevocarPinBoton
                          key={persona.pin_revocado_en ?? "vigente"}
                          usuarioId={persona.id}
                          yaRevocado={persona.pin_revocado_en != null}
                        />
                      )}
                      {/* Baja de empleado (M3): el dueño no puede darse de
                          baja a sí mismo (la base también lo impide). */}
                      {!esUnoMismo && (
                        <BajaUsuarioBoton usuarioId={persona.id} nombre={persona.nombre} activo={persona.activo} />
                      )}
                    </div>
                  </div>
                </li>
              );
            })}
            {(!personas || personas.length === 0) && (
              <li className="text-muted-foreground">Sin usuarios.</li>
            )}
          </ul>
          {/* Alta de empleados con código de un solo uso (9-dic-2026). */}
          <CodigosEmpleado pendientes={(codigos ?? []) as CodigoPendiente[]} />
        </section>

        {/* Almacenamiento (Sprint 20 · Parte A4) */}
        <section className="superficie rounded-xl bg-card p-4">
          <h2 className="mb-3 text-sm font-semibold">Almacenamiento</h2>
          <AlmacenamientoPersistente />
        </section>

        {/* Módulos activos */}
        <section className="superficie rounded-xl bg-card p-4">
          <h2 className="mb-3 text-sm font-semibold">Módulos activos</h2>
          <ul className="flex flex-wrap gap-1.5">
            {modulos.map(([clave, activo]) => (
              <li
                key={clave}
                title={activo ? "Activo" : "Apagado"}
                className={
                  activo
                    ? "flex items-center gap-1 rounded-md border border-success/40 px-2 py-1 text-xs font-medium text-success"
                    : "rounded-md border border-border px-2 py-1 text-xs text-muted-foreground"
                }
              >
                {activo && <Check className="size-3.5" aria-hidden />}
                {nombreModulo(clave)}
                {!activo && <span className="sr-only"> (apagado)</span>}
              </li>
            ))}
          </ul>
        </section>

        {/* Cobro — preferencia por dispositivo, no de negocio (Sprint 18 · C3). */}
        <section className="superficie rounded-xl bg-card p-4">
          <h2 className="mb-3 text-sm font-semibold">Cobro</h2>
          <SonidoErrorToggle />
        </section>
      </div>

      {/* Impresión: conectar el agente de un clic (empareja + elige impresora). */}
      <ConexionImpresora />
    </div>
  );
}

// Nombres para personas de las claves de módulos (las claves son de base).
const NOMBRES_MODULO: Record<string, string> = {
  cobro_mostrador: "Cobro de mostrador",
  escaner: "Escáner",
  inventario: "Inventario",
  turnos: "Turnos",
  fiado: "Fiado",
  peso: "Venta a granel",
  mesas: "Mesas",
  comandero: "Comandero",
  kds: "Pantalla de cocina",
  menu_digital: "Menú digital",
  ia_voz: "Pedidos por voz",
};

function nombreModulo(clave: string): string {
  return NOMBRES_MODULO[clave] ?? capitalizar(clave.replace(/_/g, " "));
}

function capitalizar(texto: string): string {
  return texto.charAt(0).toUpperCase() + texto.slice(1);
}

// "America/Mazatlan" → "Mazatlan"; el valor completo queda en el title.
function zonaLegible(zona: string): string {
  return (zona.split("/").pop() ?? zona).replace(/_/g, " ");
}

function Row({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex items-center justify-between">
      <dt className="text-muted-foreground">{k}</dt>
      <dd className="font-medium">{capitalizar(v)}</dd>
    </div>
  );
}
