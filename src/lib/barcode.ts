// Validación de código de barras (EAN-8/12/13/14 — solo dígitos, 8 a 14 de
// largo). Sin "use client"/"use server": función pura, segura de importar
// tanto en Server Components/Route Handlers como en Client Components.
export function esCodigoBarras(s: string): boolean {
  return /^\d{8,14}$/.test(s);
}
