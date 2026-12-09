// Resultado de una Server Action de escritura (hallazgo del 9-dic-2026).
//
// En producción Next/React NO dejan pasar el mensaje de un error lanzado en
// una Server Action: el navegador recibe "Minified React error #441" (o "An
// error occurred in the Server Components render…") en lugar de "El pago no
// coincide con el total". En `npm run dev` sí se ve el mensaje real, por eso
// nunca se notó. La guía de Next 16 lo dice así: los errores esperados se
// regresan como valor, no se lanzan (node_modules/next/dist/docs/app/
// getting-started/error-handling.md).
//
// Por eso las acciones de escritura regresan un Resultado (ver
// ./servidor.ts) y el componente lo abre con `desenvolver()`, que vuelve a
// lanzar el error ya en el navegador, con su mensaje intacto. Así cada
// pantalla conserva su try/catch de siempre.
//
// Este archivo no lleva "use server" ni "use client": lo importan los dos lados.

export type Resultado<T> = { ok: true; valor: T } | { ok: false; error: string; codigo?: string };

// Error que viene de una Server Action con un mensaje que el cajero puede leer.
export class ErrorDeAccion extends Error {
  readonly codigo?: string;
  constructor(mensaje: string, codigo?: string) {
    super(mensaje);
    this.name = "ErrorDeAccion";
    this.codigo = codigo;
  }
}

export function desenvolver<T>(resultado: Resultado<T>): T {
  if (resultado.ok) return resultado.valor;
  throw new ErrorDeAccion(resultado.error, resultado.codigo);
}

// En producción, un error que la Server Action no alcanzó a convertir en
// Resultado (una lectura que falló, un error inesperado) llega con un texto
// técnico en inglés. Se reconoce por esos textos fijos de React/Next.
const MENSAJE_OCULTO_POR_NEXT = /Minified React error #441|error occurred in the Server Components render/;

// Mensaje que se le muestra al usuario para un error atrapado en pantalla.
// Los errores locales (IndexedDB, agente de impresión) conservan su mensaje.
export function mensajeDeError(e: unknown, respaldo: string): string {
  if (e instanceof ErrorDeAccion) return e.message;
  if (e instanceof Error && e.message && !MENSAJE_OCULTO_POR_NEXT.test(e.message)) return e.message;
  return respaldo;
}
