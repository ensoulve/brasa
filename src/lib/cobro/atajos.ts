// Mapa final de atajos de teclado en /cobro (Sprint 8/9, paridad Eleventa
// §9.1). Única fuente de verdad: el listener de teclado (cobro-client.tsx),
// los hints visibles (ahí mismo y en app-shell.tsx) Y el overlay de ayuda
// (ayuda-atajos.tsx, tecla "?") leen estas constantes, nunca escriben la
// tecla o la descripción como string suelto — así ninguno de los tres se
// desincroniza de la tecla que de verdad dispara la acción.
//
// F1 y F3 quedaron FUERA a propósito: confirmado en la PWA instalada (modo
// standalone, no en pestaña de navegador) que Chrome se los queda para
// Ayuda/Buscar antes de que lleguen a esta app — ni con preventDefault se
// recuperan, no es un "default action" del DOM sino un atajo de la ventana.
// F2/F4/F7/F8/F9 sí llegan limpios (verificado); F12 también (ver el
// comentario junto al listener en cobro-client.tsx).
//
// `contexto` agrupa las entradas para el overlay de ayuda ("?", ver
// GRUPOS_AYUDA más abajo) — no participa en el despacho de teclas, solo en
// cómo se presentan. Las de contexto "dropdown"/"carrito" tampoco pasan por
// el listener global de window (son comportamiento LOCAL de cada control,
// mismo patrón que la navegación por flechas de la rejilla de forma de
// pago — ver el comentario "Mapa final" junto al listener en
// cobro-client.tsx); están aquí solo para que su tecla/label nunca se
// desincronice de las barras de atajos que ya se ven junto a cada control.
export type ContextoAtajo = "navegacion" | "cobro" | "dropdown" | "carrito";

export interface Atajo {
  tecla: string;
  label: string;
  descripcion: string;
  contexto: ContextoAtajo;
}

export const ATAJOS_COBRO = {
  // ---- navegación ------------------------------------------------------------
  catalogo: { tecla: "F4", label: "F4", descripcion: "Ir a Catálogo", contexto: "navegacion" },
  clientes: { tecla: "F7", label: "F7", descripcion: "Ir a Clientes", contexto: "navegacion" },
  ayuda: { tecla: "?", label: "?", descripcion: "Mostrar esta ayuda de atajos", contexto: "navegacion" },
  // ---- cobro -------------------------------------------------------------------
  cobrar: { tecla: "F12", label: "F12", descripcion: "Cobrar — pasar del ticket al pago", contexto: "cobro" },
  // Auditoría 8-jul (huecos de NUESTRO flujo, no calca a Eleventa): F9 era el
  // último F-key libre sin uso. cancelarVenta() ya tenía el patrón "toca de
  // nuevo" (mouse/táctil) para confirmar — F9 dispara la misma función desde
  // cualquier parte del paso "carrito", sin tocar el mouse; Escape aborta la
  // confirmación armada sin vaciar el carrito (ver el listener global).
  cancelarVenta: { tecla: "F9", label: "F9", descripcion: "Cancelar venta (dos veces para confirmar)", contexto: "cobro" },
  cobrarEImprimir: { tecla: "Enter", label: "Enter", descripcion: "Cobrar e imprimir", contexto: "cobro" },
  cobrarSinImprimir: { tecla: "F2", label: "F2", descripcion: "Cobrar sin imprimir", contexto: "cobro" },
  cancelarPago: { tecla: "Escape", label: "Esc", descripcion: "Cancelar el pago y volver al ticket", contexto: "cobro" },
  // ---- dropdown de sugerencias (producto y cliente) -----------------------------
  sugerenciaMover: { tecla: "ArrowUp/ArrowDown", label: "↑↓", descripcion: "Mover el resaltado de la lista", contexto: "dropdown" },
  sugerenciaElegir: { tecla: "Enter", label: "Enter", descripcion: "Agregar o elegir el resaltado", contexto: "dropdown" },
  sugerenciaCerrar: { tecla: "Escape", label: "Esc", descripcion: "Cerrar la lista sin borrar lo tecleado", contexto: "dropdown" },
  // ---- carrito -------------------------------------------------------------------
  carritoMover: { tecla: "ArrowUp/ArrowDown", label: "↑↓", descripcion: "Moverse entre renglones", contexto: "carrito" },
  carritoCantidad: { tecla: "+/-", label: "+/−", descripcion: "Sumar o restar una pieza", contexto: "carrito" },
  carritoBorrar: { tecla: "Delete", label: "Supr", descripcion: 'Borrar el renglón ("DEL Borrar Art." de Eleventa)', contexto: "carrito" },
} as const satisfies Record<string, Atajo>;

const TITULOS_CONTEXTO: Record<ContextoAtajo, string> = {
  navegacion: "Navegación",
  cobro: "Cobro",
  dropdown: "Sugerencias (producto y cliente)",
  carrito: "Carrito",
};

const ORDEN_CONTEXTOS: ContextoAtajo[] = ["navegacion", "cobro", "dropdown", "carrito"];

// Agrupación para el overlay de ayuda ("?") — derivada de ATAJOS_COBRO, no
// duplicada a mano: agregar una entrada arriba con un `contexto` existente
// la hace aparecer sola en el grupo correcto, sin tocar este archivo de nuevo.
export const GRUPOS_AYUDA: { titulo: string; atajos: Atajo[] }[] = ORDEN_CONTEXTOS.map((contexto) => ({
  titulo: TITULOS_CONTEXTO[contexto],
  atajos: Object.values(ATAJOS_COBRO).filter((a) => a.contexto === contexto),
}));
