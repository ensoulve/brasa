"use client";
// Drenado de TODAS las colas offline en UN solo orden cronológico (auditoría
// 9-dic-2026, hallazgo A2). Antes use-sincronizacion.ts drenaba primero TODOS
// los eventos de turno (abrir, CERRAR, abrir el siguiente…) y luego todas las
// ventas y abonos. Con un día completo offline eso significaba que el servidor
// cerraba el turno (y congelaba su corte) ANTES de recibir sus propias ventas:
// cada venta en efectivo de ese turno llegaba a un corte ya cerrado y su
// efectivo no aparecía en ningún corte del servidor.
//
// Ahora se mezclan las tres colas y se mandan por la hora real en que pasó
// cada cosa (creadoEn), una por una: abrir T1 → ventas/abonos/movimientos de
// T1 → cerrar T1 → abrir T2 → … El servidor recibe los hechos en el mismo
// orden en que ocurrieron en la tienda.
//
// Si aun así algo llega después del corte (p. ej. una venta que quedó en
// "Error" y se reintentó más tarde), el servidor la deja en su turno real y la
// marca fuera_de_corte (20261209000001_turno_del_cajon.sql); el panel del
// dueño la muestra.

import { listarAbonosPendientes, listarPendientes, procesarAbonoPendiente, procesarVentaPendiente } from "./cola";
import { listarEventosTurnoPendientes, procesarEventoTurno } from "./cola-turno";
import { ordenarCronologico, type ItemSincronizable } from "./orden-sincronizacion";

export async function sincronizarTodoEnOrden(): Promise<void> {
  const [ventas, abonos, eventosTurno] = await Promise.all([
    listarPendientes(),
    listarAbonosPendientes(),
    listarEventosTurnoPendientes(),
  ]);

  const items = ordenarCronologico([
    ...eventosTurno.map((e): ItemSincronizable => ({ clase: "turno", creadoEn: e.creadoEn, registro: e })),
    ...ventas.map((v): ItemSincronizable => ({ clase: "venta", creadoEn: v.creadoEn, registro: v })),
    ...abonos.map((a): ItemSincronizable => ({ clase: "abono", creadoEn: a.creadoEn, registro: a })),
  ]);

  // idempotencia de apertura -> id real, compartido por toda la corrida (ver
  // resolverTurnoId en cola-turno.ts).
  const resueltos = new Map<string, string>();

  for (const item of items) {
    const resultado =
      item.clase === "turno"
        ? await procesarEventoTurno(item.registro, resueltos)
        : item.clase === "venta"
          ? await procesarVentaPendiente(item.registro)
          : await procesarAbonoPendiente(item.registro);
    if (resultado === "cortar") return; // sin red real o sin sesión: se reintenta en el próximo ciclo
  }
}
