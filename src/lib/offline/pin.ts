"use client";
// PIN local por cajero (Sprint 20 · Parte A1) — CRUD en IndexedDB + bloqueo
// creciente + sincronización de revocación. Lee §5.1 de
// docs/03-tecnico/Arquitectura_Offline_Local_First.md antes de tocar esto.
//
// Regla dura: el PIN en claro NUNCA se guarda ni se transmite — solo vive en
// memoria el tiempo que tarda hashPin() (ver pin-util.ts). Lo que SÍ se
// guarda aquí es hash + sal + metadata. Esto NO produce una sesión de
// Supabase: acertar el PIN solo desbloquea operar local (leer local + encolar
// escrituras) con roles SIEMPRE fijos a ['cajero'], sin importar el rol real
// del usuario que lo configuró — así un dueño-admin que configura un PIN de
// emergencia solo puede operar mostrador con él, nunca administración.
//
// El bloqueo por intentos fallidos es POR DISPOSITIVO, no por identidad: se
// guarda en localStorage (no en el registro de cada PIN) porque un lector de
// PIN compartido (mostrador con 1-2 cajeros) no sabe a priori a cuál de los
// PIN guardados apunta un intento fallido — bloquear el aparato entero es más
// simple y más honesto que adivinar cuál identidad "culpar".

import { STORE_PIN, eliminar, guardar, obtenerTodos } from "./db";
import { calcularBloqueo, esPinValido, generarSal, hashPin, verificarPin, ITERACIONES_PIN } from "./pin-util";
import { leerRevocacionesPin } from "@/lib/auth/pin-actions";
import type { RolClave } from "@/lib/types";

export interface PinLocal {
  usuarioId: string;
  nombre: string;
  sal: string;
  hash: string;
  iteraciones: number;
  creadoEn: string; // ISO — usado para no purgar un PIN establecido DESPUÉS de una revocación vieja
}

export interface IdentidadPin {
  usuarioId: string;
  nombre: string;
  // SIEMPRE ['cajero'] — ver nota de cabecera. No se guarda el rol real.
  roles: RolClave[];
}

export type ResultadoPin =
  | { ok: true; identidad: IdentidadPin }
  | { ok: false; motivo: "incorrecto" | "bloqueado"; segundosRestantes?: number };

const LLAVE_THROTTLE = "brasa-pin-throttle";

interface ThrottleState {
  intentosFallidos: number;
  bloqueadoHasta: number | null;
}

function leerThrottle(): ThrottleState {
  try {
    const raw = localStorage.getItem(LLAVE_THROTTLE);
    if (!raw) return { intentosFallidos: 0, bloqueadoHasta: null };
    return JSON.parse(raw) as ThrottleState;
  } catch {
    return { intentosFallidos: 0, bloqueadoHasta: null };
  }
}

function escribirThrottle(s: ThrottleState): void {
  localStorage.setItem(LLAVE_THROTTLE, JSON.stringify(s));
}

// Se llama SOLO con internet y sesión real — la pantalla que la invoca (ver
// src/app/pin/_components/establecer-pin-client.tsx) ya exige requireSesion()
// del lado servidor para siquiera renderizar, así que estar aquí YA implica
// que hubo red. Sobrescribe cualquier PIN previo de este usuario en ESTE
// dispositivo (no toca los de otros cajeros guardados en el mismo aparato).
export async function establecerPinLocal(usuarioId: string, nombre: string, pin: string): Promise<void> {
  if (!esPinValido(pin)) {
    throw new Error("El PIN debe tener entre 4 y 6 dígitos.");
  }
  const sal = generarSal();
  const hash = await hashPin(pin, sal);
  const registro: PinLocal = {
    usuarioId,
    nombre,
    sal,
    hash,
    iteraciones: ITERACIONES_PIN,
    creadoEn: new Date().toISOString(),
  };
  await guardar<PinLocal>(STORE_PIN, registro);
}

export async function hayPinConfigurado(): Promise<boolean> {
  const registros = await obtenerTodos<PinLocal>(STORE_PIN);
  return registros.length > 0;
}

export async function borrarPinLocal(usuarioId: string): Promise<void> {
  await eliminar(STORE_PIN, usuarioId);
}

// Prueba el PIN contra TODOS los registros guardados en este dispositivo
// (mostrador compartido: puede haber más de un cajero con PIN configurado
// aquí) — el primero que coincida gana. El bloqueo por intentos es del
// DISPOSITIVO completo (ver nota de cabecera), no de un registro en
// particular.
export async function intentarPin(pin: string): Promise<ResultadoPin> {
  const ahora = Date.now();
  const throttle = leerThrottle();
  if (throttle.bloqueadoHasta && throttle.bloqueadoHasta > ahora) {
    return { ok: false, motivo: "bloqueado", segundosRestantes: Math.ceil((throttle.bloqueadoHasta - ahora) / 1000) };
  }

  const registros = await obtenerTodos<PinLocal>(STORE_PIN);
  for (const r of registros) {
    if (await verificarPin(pin, r.sal, r.hash, r.iteraciones)) {
      escribirThrottle({ intentosFallidos: 0, bloqueadoHasta: null });
      return { ok: true, identidad: { usuarioId: r.usuarioId, nombre: r.nombre, roles: ["cajero"] } };
    }
  }

  const intentosFallidos = throttle.intentosFallidos + 1;
  const bloqueadoHasta = calcularBloqueo(intentosFallidos, ahora);
  escribirThrottle({ intentosFallidos, bloqueadoHasta });
  return bloqueadoHasta
    ? { ok: false, motivo: "bloqueado", segundosRestantes: Math.ceil((bloqueadoHasta - ahora) / 1000) }
    : { ok: false, motivo: "incorrecto" };
}

// Revocación desde el servidor (§5.1: "Revocable desde el servidor... surte
// efecto en la siguiente sincronización"). Se llama cuando hay red (ver
// useSincronizacion). Un PIN establecido DESPUÉS de la revocación (creadoEn
// posterior a pin_revocado_en) sigue siendo válido — por eso se compara
// contra la fecha, no contra un simple booleano.
export async function sincronizarRevocacionesPin(): Promise<void> {
  const registros = await obtenerTodos<PinLocal>(STORE_PIN);
  if (registros.length === 0) return;

  const mapa = await leerRevocacionesPin(registros.map((r) => r.usuarioId));
  for (const r of registros) {
    const revocadoEn = mapa[r.usuarioId];
    if (revocadoEn && new Date(revocadoEn).getTime() >= new Date(r.creadoEn).getTime()) {
      await eliminar(STORE_PIN, r.usuarioId);
    }
  }
}

// ---- Marca de "modo PIN activo" (sessionStorage, NO localStorage) --------
// Vive solo mientras dure el proceso del navegador (sessionStorage se
// limpia al cerrarlo/reiniciar la PC) — a propósito: cada arranque nuevo del
// navegador debe volver a pedir el PIN, no quedar desbloqueado para siempre
// (§5.1: el PIN protege contra "alguien agarra la caja", un desbloqueo que
// sobrevive un reinicio del navegador debilitaría justo esa protección).
const LLAVE_MODO_PIN = "brasa-modo-pin";

// Oyentes para useSyncExternalStore (app-shell.tsx). sessionStorage es de
// esta pestaña: el evento "storage" del navegador no llega aquí, así que
// activarModoPin avisa a mano (desactivarModoPin no: ver su comentario).
const oyentesModoPin = new Set<() => void>();

export function suscribirModoPin(aviso: () => void): () => void {
  oyentesModoPin.add(aviso);
  return () => {
    oyentesModoPin.delete(aviso);
  };
}

export function activarModoPin(identidad: IdentidadPin): void {
  sessionStorage.setItem(LLAVE_MODO_PIN, JSON.stringify(identidad));
  oyentesModoPin.forEach((aviso) => aviso());
}

// Devuelve el MISMO objeto mientras el texto guardado no cambie:
// useSyncExternalStore compara por referencia y, con un objeto nuevo en cada
// lectura, volvería a pintar sin fin.
let ultimaLectura: { raw: string | null; valor: IdentidadPin | null } = { raw: null, valor: null };

export function leerModoPin(): IdentidadPin | null {
  let raw: string | null;
  try {
    raw = sessionStorage.getItem(LLAVE_MODO_PIN);
  } catch {
    raw = null;
  }
  if (raw !== ultimaLectura.raw) {
    let valor: IdentidadPin | null = null;
    try {
      valor = raw ? (JSON.parse(raw) as IdentidadPin) : null;
    } catch {
      valor = null;
    }
    ultimaLectura = { raw, valor };
  }
  return ultimaLectura.valor;
}

// NO avisa a los oyentes, a propósito: quien la llama navega de inmediato a
// /login (app-shell, "Salir del modo PIN") o no tiene el encabezado montado
// (la propia pantalla de login). Avisar haría que el encabezado se pintara un
// instante con la sesión real de la foto congelada (p. ej. el menú
// "Administración" del dueño) mientras la navegación está en curso.
export function desactivarModoPin(): void {
  sessionStorage.removeItem(LLAVE_MODO_PIN);
}
