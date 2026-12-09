// Resumen de la cola offline de esta caja para el latido (observabilidad,
// 9-dic-2026). Lógica pura: sin navegador ni imports en tiempo de ejecución,
// para probarla con `node --test`.

export interface RegistroDeCola {
  estado: "pendiente" | "error";
  creadoEn: string;
  esperando?: unknown;
}

export interface ResumenCola {
  pendientes: number;   // todo lo que sigue en la caja (ventas, abonos, turno)
  conError: number;     // de esos, los que fallaron con un error que no es de red
  enEspera: number;     // de esos, los que esperan a otra persona u otra tienda
  masViejoEn: string | null; // ISO de la operación sin subir más antigua
}

export function resumirCola(...listas: RegistroDeCola[][]): ResumenCola {
  const todos = listas.flat();
  let masViejo: number | null = null;
  for (const r of todos) {
    const t = Date.parse(r.creadoEn);
    if (Number.isFinite(t) && (masViejo == null || t < masViejo)) masViejo = t;
  }
  return {
    pendientes: todos.length,
    conError: todos.filter((r) => r.estado === "error").length,
    enEspera: todos.filter((r) => Boolean(r.esperando)).length,
    masViejoEn: masViejo == null ? null : new Date(masViejo).toISOString(),
  };
}

export function mismoResumen(a: ResumenCola | null, b: ResumenCola): boolean {
  return (
    a != null &&
    a.pendientes === b.pendientes &&
    a.conError === b.conError &&
    a.enEspera === b.enEspera &&
    a.masViejoEn === b.masViejoEn
  );
}

// "Windows · Chrome": lo suficiente para que el dueño distinga sus cajas, sin
// guardar el user-agent completo.
export function describirNavegador(ua: string): string {
  const so = /Windows/i.test(ua)
    ? "Windows"
    : /Android/i.test(ua)
      ? "Android"
      : /iPhone|iPad|iPod/i.test(ua)
        ? "iPhone/iPad"
        : /Mac OS X|Macintosh/i.test(ua)
          ? "Mac"
          : /CrOS/i.test(ua)
            ? "Chromebook"
            : /Linux/i.test(ua)
              ? "Linux"
              : "Otro sistema";
  const nav = /Edg\//.test(ua)
    ? "Edge"
    : /OPR\//.test(ua)
      ? "Opera"
      : /Firefox\//.test(ua)
        ? "Firefox"
        : /Chrome\//.test(ua)
          ? "Chrome"
          : /Safari\//.test(ua)
            ? "Safari"
            : "otro navegador";
  return `${so} · ${nav}`;
}
