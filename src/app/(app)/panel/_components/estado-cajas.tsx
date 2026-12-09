// Estado de cada caja (observabilidad, 9-dic-2026): lo que cada computadora
// tiene sin subir y cuándo reportó por última vez. Con el modo offline una
// venta puede quedarse en una caja sin que nadie lo note; aquí el dueño lo ve
// sin estar frente a ella. Una caja que no reporta en un rato está sin
// internet o apagada (cada caja con sesión reporta cada 5 minutos).
//
// Server Component: la hora "hace X" se calcula al pintar la página.

import { CircleAlert, CircleCheck, WifiOff } from "lucide-react";
import type { LatidoCaja } from "@/lib/observabilidad/actions";

const ZONA_TIENDA = "America/Mazatlan";
// Más de 15 minutos sin latido (tres latidos perdidos) = "sin reportar".
const SIN_REPORTAR_MS = 15 * 60_000;
// Cajas que llevan más de 7 días sin reportar ya no se muestran (otra
// computadora, un navegador que se borró): siguen en la base hasta que el
// tope de 20 las reemplace.
const OLVIDAR_MS = 7 * 24 * 60 * 60_000;

function haceCuanto(iso: string, ahora: number): string {
  const min = Math.max(0, Math.round((ahora - Date.parse(iso)) / 60_000));
  if (min < 1) return "hace un momento";
  if (min < 60) return `hace ${min} min`;
  const h = Math.round(min / 60);
  if (h < 48) return `hace ${h} h`;
  return new Date(iso).toLocaleString("es-MX", { timeZone: ZONA_TIENDA, day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
}

export function EstadoCajas({ latidos, ahora }: { latidos: LatidoCaja[]; ahora: number }) {
  const visibles = latidos.filter((l) => ahora - Date.parse(l.ultimo_latido) < OLVIDAR_MS);
  if (visibles.length === 0) return null;

  return (
    <section className="clay-panel rounded-xl bg-card p-5" aria-labelledby="estado-cajas-titulo">
      <h2 id="estado-cajas-titulo" className="mono text-[11px] text-muted-foreground">
        Cajas · lo que tienen sin subir
      </h2>
      <ul className="mt-3 flex flex-col gap-2 border-t border-border pt-3">
        {visibles.map((l) => {
          const callada = ahora - Date.parse(l.ultimo_latido) > SIN_REPORTAR_MS;
          const conProblema = l.con_error > 0 || (l.pendientes > 0 && callada);
          const Icono = callada ? WifiOff : conProblema || l.pendientes > 0 ? CircleAlert : CircleCheck;
          return (
            <li key={l.dispositivo_id} className="flex items-start gap-3 px-1 text-sm">
              <Icono
                aria-hidden
                className={
                  conProblema
                    ? "mt-0.5 size-4 shrink-0 text-destructive"
                    : l.pendientes > 0 || callada
                      ? "mt-0.5 size-4 shrink-0 text-warning"
                      : "mt-0.5 size-4 shrink-0 text-success"
                }
              />
              <span className="flex min-w-0 flex-col gap-0.5">
                <span className="truncate">
                  {l.descripcion ?? "Caja"}
                  {l.usuario ? ` · ${l.usuario.nombre}` : ""}
                </span>
                <span className="text-xs text-muted-foreground">
                  {l.pendientes === 0
                    ? "Todo subido"
                    : `${l.pendientes} sin subir` +
                      (l.con_error > 0 ? ` · ${l.con_error} con error` : "") +
                      (l.en_espera > 0 ? ` · ${l.en_espera} esperando a otra persona` : "") +
                      (l.mas_viejo_en ? ` · la más vieja ${haceCuanto(l.mas_viejo_en, ahora)}` : "")}
                </span>
                <span className={callada ? "text-xs text-warning" : "text-xs text-muted-foreground"}>
                  {callada ? "Sin reportar " : "Reportó "}
                  {haceCuanto(l.ultimo_latido, ahora)}
                  {callada ? " (sin internet o apagada)" : ""}
                </span>
              </span>
            </li>
          );
        })}
      </ul>
      {visibles.some((l) => l.con_error > 0) && (
        <p className="mt-3 text-xs text-muted-foreground">
          Lo que tiene error se revisa en esa caja: indicador de sincronización, &quot;Revisar pendientes&quot;.
        </p>
      )}
    </section>
  );
}
