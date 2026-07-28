// Lógica PURA del PIN local (Sprint 20 · Parte A1) — sin IndexedDB, para
// poder probarse con `node --test` (ver pin-util.test.ts). El PIN en claro
// entra a hashPin()/verificarPin() y nunca sale de esta función: solo se
// exporta/guarda el hash + la sal (ver pin.ts para el CRUD real).
//
// PBKDF2-SHA256 vía WebCrypto (disponible en el navegador y, desde Node 19+,
// también como global — por eso esto se puede probar con `node --test` sin
// mocks). 600 000 iteraciones = recomendación OWASP para PBKDF2-HMAC-SHA256
// (210 000 es la cifra de OWASP para SHA-512, no para SHA-256 — corregido
// tras revisión de Cowork; cada PIN guardado conserva su propio contador de
// iteraciones, así que este cambio no invalida hashes ya guardados).

const ITERACIONES_PIN = 600_000;
const LARGO_HASH_BITS = 256;
const LARGO_SAL_BYTES = 16;

// Bloqueo creciente (§5.1 de la arquitectura: "un PIN de 4-6 dígitos tiene
// pocas combinaciones; el hash no lo protege de fuerza bruta sin este
// límite"). Antes del 5º intento fallido no hay bloqueo; del 5º en adelante,
// 1 min y se DUPLICA por cada intento fallido adicional, con un tope de 30 min
// para que un bloqueo no se vuelva de facto permanente.
const INTENTOS_ANTES_DE_BLOQUEAR = 5;
const BLOQUEO_BASE_MS = 60_000;
const BLOQUEO_TOPE_MS = 30 * 60_000;

export function esPinValido(pin: string): boolean {
  return /^\d{4,6}$/.test(pin);
}

function bufferABase64(buf: ArrayBuffer): string {
  let binario = "";
  for (const b of new Uint8Array(buf)) binario += String.fromCharCode(b);
  return btoa(binario);
}

function base64ABuffer(b64: string): Uint8Array {
  const binario = atob(b64);
  const bytes = new Uint8Array(binario.length);
  for (let i = 0; i < binario.length; i++) bytes[i] = binario.charCodeAt(i);
  return bytes;
}

export function generarSal(): string {
  return bufferABase64(crypto.getRandomValues(new Uint8Array(LARGO_SAL_BYTES)).buffer);
}

export async function hashPin(pin: string, salBase64: string, iteraciones: number = ITERACIONES_PIN): Promise<string> {
  const claveBase = await crypto.subtle.importKey("raw", new TextEncoder().encode(pin), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", salt: base64ABuffer(salBase64) as BufferSource, iterations: iteraciones, hash: "SHA-256" },
    claveBase,
    LARGO_HASH_BITS,
  );
  return bufferABase64(bits);
}

// Comparación en tiempo constante — recorre TODO el string aunque ya se sepa
// que difiere, para no filtrar por temporización en qué posición falló.
function comparacionConstante(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export async function verificarPin(
  pin: string,
  salBase64: string,
  hashEsperado: string,
  iteraciones: number = ITERACIONES_PIN,
): Promise<boolean> {
  const calculado = await hashPin(pin, salBase64, iteraciones);
  return comparacionConstante(calculado, hashEsperado);
}

// Época (ms) hasta la que el dispositivo queda bloqueado, o null si este
// intento fallido (el número `intentosFallidos`, ya incrementado) todavía no
// cruza el umbral. Pura función de intentos -> bloqueo, sin tocar el reloj
// real salvo por el parámetro `ahora` (inyectado para que la prueba no
// dependa de Date.now()).
export function calcularBloqueo(intentosFallidos: number, ahora: number): number | null {
  if (intentosFallidos < INTENTOS_ANTES_DE_BLOQUEAR) return null;
  const factor = intentosFallidos - INTENTOS_ANTES_DE_BLOQUEAR;
  const duracion = Math.min(BLOQUEO_BASE_MS * 2 ** factor, BLOQUEO_TOPE_MS);
  return ahora + duracion;
}

export { ITERACIONES_PIN };
