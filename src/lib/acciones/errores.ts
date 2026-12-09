// Errores con mensaje para el usuario, y traducción de los errores de la base
// (PostgREST/Postgres) a un mensaje que se puede mostrar sin filtrar detalles
// internos. Sin "use server": lo usan las acciones y sus pruebas.

// Error de negocio lanzado a propósito por una acción ("El carrito está
// vacío.", "Solo el dueño puede…"). Su mensaje SÍ llega a la pantalla.
// `codigo` deja que el que llama distinga casos sin leer el texto (p. ej. la
// cola offline: "otra_sesion" significa "espera a su dueño", no "error").
export class ErrorDeNegocio extends Error {
  readonly codigo?: string;
  constructor(mensaje: string, codigo?: string) {
    super(mensaje);
    this.name = "ErrorDeNegocio";
    this.codigo = codigo;
  }
}

export interface ErrorDeBaseLike {
  code?: string | null;
  message: string;
}

export const MENSAJE_GENERICO = "No se pudo completar la operación. Intenta de nuevo; si sigue fallando, avisa al dueño.";

// CHECKs de la base con un mensaje propio (el de Postgres trae el nombre de la
// restricción, que no le dice nada al cajero).
const MENSAJES_CHECK: Record<string, string> = {
  producto_precio_positivo: "El precio debe ser mayor a $0.",
  producto_costo_no_negativo: "El costo no puede ser negativo.",
  tenant_nombre_valido: "El nombre de la tienda debe tener entre 1 y 60 caracteres.",
};

// Traduce un error de PostgREST. Los mensajes de nuestras funciones
// (`raise exception 'texto'`) se muestran tal cual; los que arma Postgres
// solo (permisos, llaves duplicadas, CHECKs) se cambian por uno en español.
export function mensajeDeBase(error: ErrorDeBaseLike): { mensaje: string; visible: boolean } {
  const code = error.code ?? "";
  const msg = error.message ?? "";

  // raise exception sin errcode (P0001) o con los errcodes que usan nuestras
  // migraciones para mensajes propios.
  if (code === "P0001" || code === "22023") return { mensaje: msg, visible: true };

  if (code === "42501") {
    // Nuestras funciones usan insufficient_privilege con un texto propio
    // ("Solo el dueño puede…"); el de Postgres empieza en inglés.
    if (/^(permission denied|new row violates row-level security)/i.test(msg)) {
      return { mensaje: "No tienes permiso para hacer esto.", visible: true };
    }
    return { mensaje: msg, visible: true };
  }

  if (code === "23514") {
    const restriccion = /check constraint "([^"]+)"/.exec(msg)?.[1];
    return {
      mensaje: (restriccion && MENSAJES_CHECK[restriccion]) ?? "Uno de los datos no es válido.",
      visible: true,
    };
  }
  if (code === "23505") return { mensaje: "Ya existe un registro con esos datos.", visible: true };
  if (code === "23503") return { mensaje: "Ese registro está ligado a otros datos y no se puede cambiar así.", visible: true };
  if (code === "PGRST116") return { mensaje: "No se encontró el registro.", visible: true };

  return { mensaje: MENSAJE_GENERICO, visible: false };
}

// Para `if (error) throw errorDeBase(error)` en las acciones.
export function errorDeBase(error: ErrorDeBaseLike): Error {
  const { mensaje, visible } = mensajeDeBase(error);
  if (visible) return new ErrorDeNegocio(mensaje);
  // Error inesperado: se registra completo en el servidor (logs de Cloudflare)
  // y a la pantalla solo llega el genérico.
  console.error("Error de base no esperado:", error);
  return new ErrorDeNegocio(MENSAJE_GENERICO);
}

// Qué mensaje puede ver el usuario de un error cualquiera atrapado en una acción.
export function mensajeVisible(e: unknown): string {
  if (e instanceof ErrorDeNegocio) return e.message;
  console.error("Error no esperado en una acción:", e);
  return MENSAJE_GENERICO;
}
