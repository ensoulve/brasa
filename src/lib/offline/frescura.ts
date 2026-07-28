"use client";
// Señal de frescura (Sprint 20 · Parte A5): mientras las lecturas sigan
// siendo fotos congeladas (hasta la Parte B), hay que poder decir "desde
// cuándo no se sincroniza". Se marca cada vez que useSincronizacion completa
// un ciclo en línea con la cola vacía (todo lo que había subió, y se
// confirmó el estado del PIN) — ese es el único momento en que "los datos
// están al día" es una afirmación honesta.

const LLAVE_ULTIMA_SYNC = "brasa-ultima-sync";

export function marcarSincronizacionExitosa(): void {
  try {
    localStorage.setItem(LLAVE_ULTIMA_SYNC, new Date().toISOString());
  } catch {
    // localStorage puede fallar en modo privado agresivo — la señal de
    // frescura es informativa, no crítica; se ignora en silencio.
  }
}

export function leerUltimaSincronizacion(): string | null {
  try {
    return localStorage.getItem(LLAVE_ULTIMA_SYNC);
  } catch {
    return null;
  }
}
