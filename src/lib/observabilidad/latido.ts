// Envío del latido desde el navegador (observabilidad, 9-dic-2026). Lo llama
// useSincronizacion al terminar cada vuelta y cada 5 minutos aunque no haya
// nada que sincronizar: una caja que deja de latir también dice algo (sin
// internet o apagada). Mejor esfuerzo: cualquier fallo se ignora (sin red,
// modo PIN sin sesión); el siguiente latido lo vuelve a intentar.
import { registrarLatidoCaja } from "./actions";
import { describirNavegador, mismoResumen, resumirCola, type RegistroDeCola, type ResumenCola } from "./resumen-cola";

const CLAVE_DISPOSITIVO = "brasa.dispositivo";
export const CADA_MS = 5 * 60_000;

let ultimoEnviado: ResumenCola | null = null;
let ultimoEnvioEn = 0;
let enVuelo = false;

function idDispositivo(): string | null {
  try {
    let id = localStorage.getItem(CLAVE_DISPOSITIVO);
    if (!id) {
      id = crypto.randomUUID();
      localStorage.setItem(CLAVE_DISPOSITIVO, id);
    }
    return id;
  } catch {
    return null; // sin localStorage (modo privado estricto): sin latido
  }
}

export async function enviarLatido(...listas: RegistroDeCola[][]): Promise<void> {
  if (typeof window === "undefined" || !navigator.onLine || enVuelo) return;
  const resumen = resumirCola(...listas);
  // Solo si cambió algo o ya pasaron 5 minutos: no un latido por vuelta de backoff.
  if (mismoResumen(ultimoEnviado, resumen) && Date.now() - ultimoEnvioEn < CADA_MS) return;
  const dispositivoId = idDispositivo();
  if (!dispositivoId) return;

  enVuelo = true;
  try {
    const r = await registrarLatidoCaja({
      dispositivoId,
      ...resumen,
      descripcion: describirNavegador(navigator.userAgent),
    });
    if (r.ok) {
      ultimoEnviado = resumen;
      ultimoEnvioEn = Date.now();
    }
  } catch {
    // sin red o sin sesión: el siguiente latido lo intenta de nuevo
  } finally {
    enVuelo = false;
  }
}
