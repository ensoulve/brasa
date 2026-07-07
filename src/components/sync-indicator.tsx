"use client";
// Indicador visible de "modo offline" (Sprint 4 · E3). En línea y sin nada
// pendiente no muestra casi nada (no hay que distraer al cajero); en cuanto
// hay una venta guardada localmente o se cae la conexión, se vuelve una
// pastilla clara con el detalle y un botón para forzar el reintento.

import { RefreshCw, WifiOff } from "lucide-react";
import { cn } from "@/lib/utils";
import { useSincronizacion } from "@/lib/offline/use-sincronizacion";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

export function SyncIndicator() {
  const { online, pendientes, abonosPendientes, sincronizando, reintentarAhora } = useSincronizacion();

  // Total pendiente = ventas + abonos (Sprint 7): un abono guardado offline
  // también debe mantener visible el indicador aunque no haya ventas.
  const totalPendiente = pendientes.length + abonosPendientes;

  if (online && totalPendiente === 0) return null;

  return (
    <>
      {/* Tailwind v4 no genera responsive prefixes en este proyecto */}
      <style>{`
        @media (max-width: 639px) {
          .sync-text { display: none !important; }
        }
      `}</style>

      <DropdownMenu>
        <DropdownMenuTrigger
          className={cn(
            "mono flex h-11 shrink-0 items-center gap-1.5 rounded-md border px-2.5 text-[11px] transition-colors",
            online
              ? "border-primary/30 bg-primary/10 text-primary"
              : "border-destructive/30 bg-destructive/10 text-destructive",
          )}
          aria-label={
            online
              ? `${totalPendiente} operacion${totalPendiente === 1 ? "" : "es"} pendiente${totalPendiente === 1 ? "" : "s"} de sincronizar`
              : "Sin conexión"
          }
          title={online ? "Operaciones pendientes de sincronizar" : "Sin conexión"}
        >
          {online ? (
            <RefreshCw className={cn("size-3.5", sincronizando && "animate-spin")} />
          ) : (
            <WifiOff className="size-3.5" />
          )}
          <span className="sync-text">
            {online ? `${totalPendiente} pendiente${totalPendiente === 1 ? "" : "s"}` : "Sin conexión"}
          </span>
        </DropdownMenuTrigger>

        <DropdownMenuContent align="end" className="w-72">
          <DropdownMenuLabel>
            {online ? "Ventas por sincronizar" : "Sin conexión — ventas guardadas localmente"}
          </DropdownMenuLabel>
          <DropdownMenuSeparator />

          {pendientes.length === 0 ? (
            <p className="px-1.5 py-2 text-xs text-muted-foreground">Sin ventas pendientes.</p>
          ) : (
            <div className="flex max-h-48 flex-col gap-0.5 overflow-y-auto px-1.5 py-1">
              {pendientes.map((p) => (
                <div
                  key={p.idempotencia}
                  className="flex items-center justify-between gap-2 py-1 text-xs"
                >
                  <span className="mono">{p.folioLocal}</span>
                  <span
                    className={cn(
                      "text-muted-foreground",
                      p.estado === "error" && "text-destructive",
                    )}
                  >
                    {p.estado === "error" ? "Error" : "Pendiente"}
                  </span>
                </div>
              ))}
            </div>
          )}

          {abonosPendientes > 0 && (
            <p className="px-1.5 py-2 text-xs text-muted-foreground">
              {abonosPendientes} abono{abonosPendientes === 1 ? "" : "s"} de crédito por sincronizar.
            </p>
          )}

          <DropdownMenuSeparator />
          <DropdownMenuItem onClick={reintentarAhora} disabled={!online || sincronizando}>
            {sincronizando ? "Sincronizando…" : "Reintentar ahora"}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </>
  );
}
