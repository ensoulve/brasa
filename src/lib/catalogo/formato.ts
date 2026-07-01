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
export function parsePeso(s: string): number | null {
  const n = parseFloat(s.replace(",", ".").replace(/[^\d.]/g, ""));
  if (isNaN(n) || n < 0) return null;
  return Math.round(n * 100);
}
