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

// Convierte lo que escribe el usuario ("25.50", "25,50", "25") a centavos.
// Acepta coma como separador decimal (25,50 -> 25.50). Valida que el
// resultado sea UN número positivo bien formado en vez de dejárselo a
// parseFloat, que trunca en silencio en vez de fallar y devolvería un valor
// equivocado en estos casos reales:
//   "10-20" (rango/typo)  -> parseFloat daría 10  -> aquí: null
//   "-5"    (negativo)    -> parseFloat daría -5  -> aquí: null
//   "1.234.56" (miles)    -> parseFloat daría 1.234 ($1.23) -> aquí: null
// Rechazar entradas ambiguas es más seguro que guardar un precio incorrecto;
// el usuario reescribe "1234.56" sin separador de miles.
export function parsePeso(s: string): number | null {
  const limpio = s.trim().replace(",", ".");
  if (!/^\d+(\.\d+)?$/.test(limpio)) return null;
  return Math.round(parseFloat(limpio) * 100);
}

// Convierte lo que escribe el usuario ("5", "2.5") a una cantidad cruda de
// producto (piezas, kg, litros...) — NO reusar parsePeso aquí: esa multiplica
// por 100 para centavos, y una cantidad de inventario no es dinero. Mismo
// criterio de validación que parsePeso (número limpio, sin ambigüedad).
export function parseCantidad(s: string): number | null {
  const limpio = s.trim().replace(",", ".");
  if (!/^\d+(\.\d+)?$/.test(limpio)) return null;
  const n = parseFloat(limpio);
  return n > 0 ? n : null;
}
