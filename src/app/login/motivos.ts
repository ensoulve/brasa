// Textos de por qué se cerró una sesión (ver src/app/auth/salir/route.ts).
// Viven aparte para usarlos tanto en la pantalla de login (cliente) como en
// la acción de iniciar sesión (servidor).
export const MENSAJE_SALIDA = {
  baja: "Tu usuario está dado de baja en esta tienda. Pídele al dueño que te reactive.",
  "sin-perfil": "Tu usuario no tiene una tienda asignada. Avísale al dueño.",
  "sin-sesion": "Tu sesión terminó. Vuelve a entrar.",
  confirmacion: "Ese enlace de confirmación ya no sirve. Si ya confirmaste tu correo, entra con tu correo y contraseña.",
} as const;

export type MotivoSalida = keyof typeof MENSAJE_SALIDA;

export function esMotivoSalida(v: string | null): v is MotivoSalida {
  return v !== null && Object.prototype.hasOwnProperty.call(MENSAJE_SALIDA, v);
}
