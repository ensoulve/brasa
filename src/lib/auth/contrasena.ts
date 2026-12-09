// Reglas de la contraseña nueva (pantalla "Tu acceso", 9-dic-2026). Lógica
// pura y sin imports en tiempo de ejecución, para probarla con `node --test`
// y usar la misma regla en la pantalla y en la acción del servidor.

export const LARGO_MINIMO_CONTRASENA = 10;
export const LARGO_MAXIMO_CONTRASENA = 72; // bcrypt (Supabase Auth) ignora lo que pase de 72 bytes

// null = válida; si no, el mensaje para la persona.
export function problemaConContrasenaNueva(actual: string, nueva: string, confirmacion: string): string | null {
  if (nueva.length < LARGO_MINIMO_CONTRASENA) {
    return `La contraseña nueva debe tener al menos ${LARGO_MINIMO_CONTRASENA} caracteres.`;
  }
  if (new TextEncoder().encode(nueva).length > LARGO_MAXIMO_CONTRASENA) {
    return `La contraseña nueva es demasiado larga (máximo ${LARGO_MAXIMO_CONTRASENA} caracteres).`;
  }
  if (nueva.trim() !== nueva) return "La contraseña nueva no puede empezar ni terminar con espacios.";
  if (nueva === actual) return "La contraseña nueva debe ser distinta de la actual.";
  if (nueva !== confirmacion) return "La confirmación no coincide con la contraseña nueva.";
  return null;
}

// Errores de Supabase Auth (AuthError.code) que la persona puede entender.
export function mensajeDeErrorAuth(codigo: string | undefined): string | null {
  switch (codigo) {
    case "same_password":
      return "La contraseña nueva debe ser distinta de la actual.";
    case "weak_password":
      return "Esa contraseña es demasiado débil. Usa una más larga o menos común.";
    case "over_request_rate_limit":
    case "over_email_send_rate_limit":
      return "Demasiados intentos. Espera unos minutos y vuelve a intentarlo.";
    default:
      return null;
  }
}
