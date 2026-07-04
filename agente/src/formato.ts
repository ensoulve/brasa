// Formato de dinero y fecha del ticket. Réplica exacta de lo que hace la app
// para que el papel y la pantalla digan lo mismo:
//   - dinero: src/lib/catalogo/formato.ts `formatPeso` (centavos -> "$18.50")
//   - fecha:  src/app/(app)/cobro/_components/recibo-termico.tsx `formatHora`
// Es presentación (no el contrato de datos), así que se implementa aquí en
// vez de importarse de la app — el dato compartido es el TicketVenta (tipos.ts).

export function formatearPeso(centavos: number): string {
  return new Intl.NumberFormat("es-MX", {
    style: "currency",
    currency: "MXN",
    minimumFractionDigits: 2,
  }).format(centavos / 100);
}

export function formatearFechaHora(iso: string): string {
  return new Date(iso).toLocaleString("es-MX", {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}
