// Señal sonora de fallo de escaneo (Sprint 18 · C3). SOLO para "código no
// encontrado" — nunca para el escaneo exitoso: el escáner físico ya beepea al
// leer el código, y a 200 ventas diarias un beep por producto agregado sería
// insoportable. El matiz que confirma este sonido es distinto: que el POS
// encontró el producto, no que el escáner leyó el código.
//
// Tono sintetizado con Web Audio (sin archivo de audio que cargar/servir).
// Apagable desde Configuración (localStorage, por dispositivo — mismo patrón
// que el tema claro/oscuro). Si el navegador bloquea audio por falta de
// interacción previa, se degrada en silencio: un catch envuelve TODO,
// jamás debe reventar el flujo de cobro por un sonido.

const CLAVE_SONIDO = "cobro-sonido-error";

export function sonidoErrorHabilitado(): boolean {
  if (typeof window === "undefined") return true;
  return window.localStorage.getItem(CLAVE_SONIDO) !== "false";
}

// Suscripción para useSyncExternalStore (Configuración): avisa cuando cambia
// la preferencia en esta pestaña (fijarSonidoError) o en otra (evento
// "storage", que el navegador solo manda a las DEMÁS pestañas).
const oyentesSonido = new Set<() => void>();

export function suscribirSonidoError(aviso: () => void): () => void {
  const alCambiarEnOtraPestana = (e: StorageEvent) => {
    if (e.key === CLAVE_SONIDO) aviso();
  };
  window.addEventListener("storage", alCambiarEnOtraPestana);
  oyentesSonido.add(aviso);
  return () => {
    window.removeEventListener("storage", alCambiarEnOtraPestana);
    oyentesSonido.delete(aviso);
  };
}

export function fijarSonidoError(habilitado: boolean) {
  window.localStorage.setItem(CLAVE_SONIDO, habilitado ? "true" : "false");
  oyentesSonido.forEach((aviso) => aviso());
}

let ctx: AudioContext | null = null;

export function reproducirSonidoError() {
  if (!sonidoErrorHabilitado()) return;
  try {
    if (!ctx) {
      const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return;
      ctx = new Ctor();
    }
    if (ctx.state === "suspended") void ctx.resume().catch(() => {});

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.value = 320;
    gain.gain.setValueAtTime(0.0001, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.25, ctx.currentTime + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.18);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.2);
  } catch {
    // Degradar en silencio — nunca interrumpir el cobro por un sonido.
  }
}
