// Decisión PURA del camino de impresión según la versión del agente (Sprint
// 11A). Módulo sin imports de runtime (solo lógica) — así lo carga `node --test`
// para probarlo aislado, igual que escpos.ts / precio-nivel.ts. imprimir.ts
// re-exporta desde aquí.

// Versión mínima del agente que soporta /imprimir-crudo (bytes ya renderizados
// por la app, agente tonto). Debe coincidir con VersionAgente del agente Go
// (agente-go/internal/agente/servidor.go).
export const VERSION_AGENTE_CRUDO = 2;

export type CaminoImpresion = "crudo" | "json" | "navegador";

// A qué camino va la impresión según la versión del agente:
//   • null (agente no disponible) → "navegador" (fallback window.print()).
//   • v >= VERSION_AGENTE_CRUDO    → "crudo" (la app renderiza, /imprimir-crudo).
//   • v < VERSION_AGENTE_CRUDO     → "json"  (legado: el agente v1 renderiza).
export function caminoImpresion(version: number | null): CaminoImpresion {
  if (version == null) return "navegador";
  return version >= VERSION_AGENTE_CRUDO ? "crudo" : "json";
}
