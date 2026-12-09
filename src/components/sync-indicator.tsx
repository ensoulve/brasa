"use client";
// Indicador visible de "modo offline" (Sprint 4 · E3). En línea y sin nada
// pendiente no muestra casi nada (no hay que distraer al cajero); en cuanto
// hay una venta guardada localmente o se cae la conexión, se vuelve una
// pastilla clara con el detalle y un botón para forzar el reintento.
//
// Sprint 20 · Parte A5: mientras las lecturas sigan siendo fotos congeladas
// (hasta la Parte B), este MISMO menú también dice desde cuándo no se
// sincroniza — no se duplica en una pastilla aparte, vive como una línea más
// del detalle que ya existía.

import { useEffect, useState } from "react";
import { RefreshCw, WifiOff } from "lucide-react";
import { cn } from "@/lib/utils";
import { useSincronizacion } from "@/lib/offline/use-sincronizacion";
import { leerUltimaSincronizacion } from "@/lib/offline/frescura";
import { PendientesDialog } from "@/components/pendientes-dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

function haceCuanto(iso: string, ahora: number): string {
  const ms = ahora - new Date(iso).getTime();
  const min = Math.floor(ms / 60_000);
  if (min < 1) return "hace un momento";
  if (min < 60) return `hace ${min} min`;
  const horas = Math.floor(min / 60);
  if (horas < 24) return `hace ${horas} h`;
  const dias = Math.floor(horas / 24);
  return `hace ${dias} día${dias === 1 ? "" : "s"}`;
}

// puedeResolver: dueño con sesión real (no modo PIN). Solo él puede
// descartar o subir a su nombre lo atorado (ver pendientes-dialog.tsx).
export function SyncIndicator({ puedeResolver }: { puedeResolver: boolean }) {
  const { online, pendientes, abonosPendientes, turnoPendientes, sincronizando, reintentarAhora, refrescarPendientes } =
    useSincronizacion();
  const [revisando, setRevisando] = useState(false);

  // Total pendiente = ventas + abonos + eventos de turno (Sprint 7 / 20 · A3):
  // cualquiera de los tres debe mantener visible el indicador aunque los
  // demás estén en cero.
  const totalPendiente = pendientes.length + abonosPendientes.length + turnoPendientes.length;
  // Lo que no va a subir solo (M4): error, o espera a otra persona/tienda.
  const atoradas = [...pendientes, ...abonosPendientes, ...turnoPendientes].filter(
    (r) => r.estado === "error" || r.esperando,
  ).length;

  // Última sincronización exitosa (Sprint 20 · Parte A5) — se relee cada
  // 30s mientras el componente esté montado, para que "hace X" no se quede
  // congelado si el cajero deja el menú/la pestaña abiertos largo rato.
  const [ultimaSync, setUltimaSync] = useState<string | null>(null);
  const [ahora, setAhora] = useState(0);
  useEffect(() => {
    function refrescar() {
      setUltimaSync(leerUltimaSincronizacion());
      setAhora(Date.now());
    }
    refrescar();
    const id = setInterval(refrescar, 30_000);
    return () => clearInterval(id);
  }, []);

  // El diálogo puede seguir abierto con la cola ya vacía (acaba de resolver
  // lo último): se queda montado hasta que lo cierren.
  if (online && totalPendiente === 0 && !revisando) return null;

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
              : "border-destructive/30 bg-destructive/3 text-destructive",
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
                    {p.estado === "error" ? "Error" : p.esperando ? "En espera" : "Pendiente"}
                  </span>
                </div>
              ))}
            </div>
          )}

          {abonosPendientes.length > 0 && (
            <p className="px-1.5 py-2 text-xs text-muted-foreground">
              {abonosPendientes.length} abono{abonosPendientes.length === 1 ? "" : "s"} de crédito por sincronizar.
            </p>
          )}

          {turnoPendientes.length > 0 && (
            <p className="px-1.5 py-2 text-xs text-muted-foreground">
              {turnoPendientes.length} evento{turnoPendientes.length === 1 ? "" : "s"} de turno/caja por sincronizar.
            </p>
          )}

          <DropdownMenuSeparator />

          {/* Frescura (Sprint 20 · Parte A5): mientras las pantallas sigan
              siendo fotos congeladas, esto dice qué tan viejo es lo que ves. */}
          <p className="px-1.5 py-1.5 text-[11px] text-muted-foreground">
            {ultimaSync ? `Datos de ${haceCuanto(ultimaSync, ahora)}` : "Sin sincronizar todavía en este dispositivo"}
          </p>

          {atoradas > 0 && (
            <p className="px-1.5 py-1.5 text-[11px] text-destructive">
              {atoradas} no se pueden subir solas: revísalas.
            </p>
          )}

          <DropdownMenuItem onClick={() => setRevisando(true)}>Revisar pendientes</DropdownMenuItem>
          <DropdownMenuItem onClick={reintentarAhora} disabled={!online || sincronizando}>
            {sincronizando ? "Sincronizando…" : "Reintentar ahora"}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <PendientesDialog
        abierto={revisando}
        onCerrar={() => setRevisando(false)}
        ventas={pendientes}
        abonos={abonosPendientes}
        turno={turnoPendientes}
        online={online}
        puedeResolver={puedeResolver}
        onCambio={() => void refrescarPendientes()}
        onReintentar={reintentarAhora}
      />
    </>
  );
}
