// Selección de nivel de precio por línea del carrito (Sprint 9B — auto por
// cantidad). Lógica pura, sin React ni estado — testeable de forma aislada.
//
// El "modo" de una línea se guarda en `nivelManual`:
//   • undefined  = AUTO   → el nivel se elige por la cantidad (umbral cantidad_minima)
//   • null       = Normal forzado a mano (precio base del producto)
//   • string(id) = un nivel forzado a mano (ignora el umbral)
//
// La resolución es SIEMPRE derivada de la cantidad actual (en modo auto no se
// persiste ningún id): al subir/bajar la cantidad, el nivel auto puede saltar
// solo. El precio realmente cobrado lo recalcula el servidor desde el catálogo
// por el nivel_id que se envía (crear_venta, el candado del dinero de 9A) —
// esto solo decide el espejo local y qué nivel_id mandar.

import type { PrecioNivel } from "@/lib/types";

type ConNiveles = { niveles: PrecioNivel[] };

// nivel_id a ENVIAR al servidor (o null = Normal).
//   • Manual (nivelManual definido): se respeta tal cual lo forzado, incluido un
//     id que ya no exista — el servidor lo revalida y TRUENA al sincronizar
//     (comportamiento buscado offline; ver caso-borde #1 del plan). El umbral se
//     ignora: forzar es forzar.
//   • Auto (nivelManual === undefined): entre los niveles cuyo umbral ya alcanzó
//     la cantidad (cantidad >= cantidad_minima), se elige el de MAYOR
//     cantidad_minima (el "más mayoreo" que aplica); si ninguno, Normal (null).
//     Los niveles sin umbral (cantidad_minima == null) nunca entran en auto —
//     son de forzado manual únicamente.
export function resolverNivelId(
  producto: ConNiveles,
  cantidad: number,
  nivelManual: string | null | undefined,
): string | null {
  if (nivelManual !== undefined) return nivelManual; // Normal (null) o nivel forzado (id)

  let elegido: PrecioNivel | null = null;
  let maxUmbral = -Infinity;
  for (const n of producto.niveles) {
    if (n.cantidad_minima != null && cantidad >= n.cantidad_minima && n.cantidad_minima > maxUmbral) {
      elegido = n;
      maxUmbral = n.cantidad_minima;
    }
  }
  return elegido ? elegido.id : null;
}

// El PrecioNivel de un id (para el espejo local: precio, nombre, resaltado), o
// null si es Normal (id null) o si el id ya no existe en la copia del producto
// (nivel borrado con el carrito abierto — cae a Normal en el espejo; el servidor
// truena al cobrarlo).
export function nivelPorId(producto: ConNiveles, nivelId: string | null): PrecioNivel | null {
  if (nivelId == null) return null;
  return producto.niveles.find((n) => n.id === nivelId) ?? null;
}

// Estado del botón de nivel por renglón (undefined=Auto, id=forzado, null=Normal).
export type NivelManual = string | null | undefined;

// Siguiente estado en el ciclo del botón (9B):
//   Auto → nivel₁ → … → nivelₙ → Normal → Auto
// Auto es el resting state por default (al agregar); forzar Normal (raro) queda
// al final, antes de volver a Auto. Los niveles van en su `orden` (ya ordenados
// al cargar). Si el estado actual es un id que ya no existe, cae en Auto.
export function siguienteNivelManual(producto: ConNiveles, actual: NivelManual): NivelManual {
  const secuencia: NivelManual[] = [undefined, ...producto.niveles.map((n) => n.id), null];
  const idx = secuencia.findIndex((v) => v === actual);
  return secuencia[(idx + 1) % secuencia.length];
}
