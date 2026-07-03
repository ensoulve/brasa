// Banner de error inline (role="alert") — mismo patrón visual repetido en
// los formularios de una sola pantalla (alta de producto, cobro, turno).
// NO cubre el banner de /catalogo: ese usa un <div> con su propio margen
// para encabezar una lista, no un <p> suelto junto a un botón de acción.
export function ErrorBanner({ children }: { children: React.ReactNode }) {
  return (
    <p role="alert" className="rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">
      {children}
    </p>
  );
}
