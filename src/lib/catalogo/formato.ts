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
// El signo "-" se rechaza explícitamente ANTES de limpiar el string: el
// regex de abajo solo conserva dígitos y punto, así que un "-5.00" perdería
// el signo silenciosamente y se guardaría como $5.00 si no se atajara aquí.
export function parsePeso(s: string): number | null {
  if (s.includes("-")) return null;
  const n = parseFloat(s.replace(",", ".").replace(/[^\d.]/g, ""));
  if (isNaN(n) || n < 0) return null;
  return Math.round(n * 100);
}
