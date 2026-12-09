// Operaciones offline resueltas a mano (auditoría 9-dic-2026, M4): lo que el
// dueño descartó o subió a su nombre desde "Revisar pendientes". Explica un
// sobrante en un corte (venta descartada: su efectivo sí entró al cajón) y
// deja rastro de quién decidió qué. Solo aparece si hay algo.

import { formatPeso } from "@/lib/catalogo/formato";
import type { ResolucionOffline } from "@/lib/cola-offline/actions";

const ZONA_TIENDA = "America/Mazatlan";

function fecha(iso: string): string {
  return new Date(iso).toLocaleString("es-MX", {
    timeZone: ZONA_TIENDA,
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function queEra(r: ResolucionOffline): string {
  const d = r.detalle as Record<string, unknown>;
  const monto = (clave: string) => (typeof d[clave] === "number" ? ` · ${formatPeso(d[clave] as number)}` : "");
  if (r.tipo === "venta") return `Venta ${typeof d.folio_local === "string" ? d.folio_local : ""}${monto("total")}`.trim();
  if (r.tipo === "abono") return `Abono de crédito${monto("monto")}`;
  if (d.tipo === "abrir") return `Apertura de turno${monto("fondo_inicial")}`;
  if (d.tipo === "cerrar") return `Cierre de turno${monto("conteo_efectivo")}`;
  if (d.tipo === "movimiento") return `${d.mov_tipo === "entrada" ? "Entrada" : "Salida"} de efectivo${monto("monto")}`;
  return "Movimiento de caja";
}

export function ResolucionesOffline({ resoluciones }: { resoluciones: ResolucionOffline[] }) {
  if (resoluciones.length === 0) return null;
  return (
    <section className="clay-panel rounded-xl bg-card p-5" aria-labelledby="resoluciones-offline-titulo">
      <h2 id="resoluciones-offline-titulo" className="mono text-[11px] text-muted-foreground">
        Operaciones sin internet resueltas a mano · últimos 30 días
      </h2>
      <p className="mt-2 text-sm text-muted-foreground">
        Una venta descartada no entró al sistema aunque su dinero sí entró al cajón: explica un sobrante en el corte
        de ese día.
      </p>
      <ul className="mt-3 flex flex-col gap-2 border-t border-border pt-3">
        {resoluciones.slice(0, 20).map((r) => (
          <li key={r.id} className="flex flex-col gap-0.5 px-1 text-sm">
            <span className="flex items-baseline justify-between gap-2">
              <span className="min-w-0 truncate">{queEra(r)}</span>
              <span className={r.accion === "descartada" ? "shrink-0 text-xs text-destructive" : "shrink-0 text-xs"}>
                {r.accion === "descartada" ? "Descartada" : "Subida a nombre del dueño"}
              </span>
            </span>
            <span className="text-xs text-muted-foreground">
              {r.operacion_creada_en ? `Hecha ${fecha(r.operacion_creada_en)}` : "Hora desconocida"}
              {r.usuario_original ? ` por ${r.usuario_original.nombre}` : ""}
              {` · resuelta ${fecha(r.created_at)}`}
              {r.resuelto_por ? ` por ${r.resuelto_por.nombre}` : ""}
            </span>
            <span className="text-xs">Motivo: {r.motivo}</span>
          </li>
        ))}
        {resoluciones.length > 20 && (
          <li className="px-1 text-[11px] text-muted-foreground">y {resoluciones.length - 20} más…</li>
        )}
      </ul>
    </section>
  );
}
