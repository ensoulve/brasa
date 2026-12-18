// Preferencia por dispositivo: menú lateral compacto (solo íconos) o
// completo (íconos + nombres). Se guarda en localStorage y se lee con
// useSyncExternalStore (ver AGENTS.md, regla de setState en efectos): la
// hidratación usa el valor del servidor (completo) y React corrige justo
// después con el valor real. El evento `storage` no llega a la misma
// pestaña, por eso quien escribe avisa a los suscriptores a mano.

const LLAVE = "brasa-menu-compacto";
const oyentes = new Set<() => void>();

export function suscribirMenuCompacto(aviso: () => void): () => void {
  oyentes.add(aviso);
  const alCambiarEnOtraPestana = (e: StorageEvent) => {
    if (e.key === LLAVE) aviso();
  };
  window.addEventListener("storage", alCambiarEnOtraPestana);
  return () => {
    oyentes.delete(aviso);
    window.removeEventListener("storage", alCambiarEnOtraPestana);
  };
}

export function leerMenuCompacto(): boolean {
  try {
    return localStorage.getItem(LLAVE) === "1";
  } catch {
    return false;
  }
}

export function menuCompactoEnServidor(): boolean {
  return false;
}

export function fijarMenuCompacto(compacto: boolean): void {
  try {
    if (compacto) localStorage.setItem(LLAVE, "1");
    else localStorage.removeItem(LLAVE);
  } catch {
    // Sin almacenamiento (modo privado estricto): la preferencia no se
    // guarda, pero el menú sigue funcionando con el valor de siempre.
  }
  oyentes.forEach((aviso) => aviso());
}
