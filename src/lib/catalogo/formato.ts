// Utilidades de formato para precios en el catálogo.
// Los precios se almacenan en centavos (integer exacto).

export function formatPeso(centavos: number | null | undefined): string {
  if (centavos == null) return "—";
  return new Intl.NumberFormat("es-MX", {
    style: "currency",
    currency: "MXN",
    minimumFractionDigits: 2,
  }).format(centavos / 100);
}

// Núcleo de validación compartido: acepta coma como separador decimal
// (25,50 -> 25.50) y exige UN número bien formado, sin dejárselo a parseFloat,
// que trunca en silencio en vez de fallar y devolvería un valor equivocado en
// estos casos reales:
//   "10-20" (rango/typo)  -> parseFloat daría 10    -> aquí: null
//   "-5"    (negativo)    -> parseFloat daría -5    -> aquí: null
//   "1.234.56" (miles)    -> parseFloat daría 1.234 -> aquí: null
// Rechazar entradas ambiguas es más seguro que guardar un número incorrecto.
// Los tres parsers de abajo comparten esta validación y solo difieren en la
// transformación final y en si aceptan 0 — así un endurecimiento futuro (p. ej.
// otro separador) se hace en un solo lugar, no en tres.
function numeroLimpio(s: string): number | null {
  const limpio = s.trim().replace(",", ".");
  if (!/^\d+(\.\d+)?$/.test(limpio)) return null;
  return parseFloat(limpio);
}

// Dinero -> centavos. Acepta 0 (un fondo/conteo/precio de $0.00 es válido).
export function parsePeso(s: string): number | null {
  const n = numeroLimpio(s);
  return n == null ? null : Math.round(n * 100);
}

// Cantidad de un MOVIMIENTO de inventario (entrada/merma/ajuste): cuánto entró
// o se perdió. Un movimiento de 0 no tiene sentido -> se rechaza (igual que
// ajustar_inventario() rechaza _cantidad <= 0 del lado servidor).
export function parseCantidad(s: string): number | null {
  const n = numeroLimpio(s);
  return n != null && n > 0 ? n : null;
}

// Umbral de stock mínimo: cuántas unidades disparan la alerta de stock bajo.
// A diferencia de una cantidad de movimiento, 0 SÍ es un valor válido aquí
// ("avisa solo cuando se quede en 0 o negativo") — por eso NO reusa
// parseCantidad, que rechaza el 0.
export function parseUmbral(s: string): number | null {
  const n = numeroLimpio(s);
  return n != null && n >= 0 ? n : null;
}
