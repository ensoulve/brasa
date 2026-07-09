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
// F2/F8/F9 sí llegan limpios (verificado); F12 también (ver el comentario
// junto al listener en cobro-client.tsx). Que la tecla LLEGUE no implica que
// la acción de HOY sea la definitiva — ver el mapa objetivo de abajo para
// las colisiones ya identificadas con Eleventa.
//
// F4 (Catálogo) y F7 (Clientes) YA NO son atajos de teclado (corrección de
// accesibilidad, decisión de Jesús): la navegación entre secciones va por
// Tab, estándar WAI-ARIA — Tab entre elementos que enlazan PÁGINAS, flechas
// solo DENTRO de un widget (rejilla de forma de pago, carrito, dropdowns).
// Mezclar F-keys de navegación global con eso confunde el modelo de foco. La
// nav (`app-shell.tsx`) ya son `<Link>` reales: alcanzables por Tab en orden
// izquierda→derecha, Enter/Espacio activan, foco visible por las mismas
// clases `focus-visible` que ya trae `buttonVariants`. Quedan libres para
// Eleventa (ver mapa de abajo).
//
// ============================================================================
// MAPA OBJETIVO ELEVENTA (roadmap — ninguna de estas F-keys dispara nada TODAVÍA
// salvo F12). Consultar ANTES de asignar una F-key nueva en un sprint futuro,
// para no volver a pisar algo nuestro sin querer (como pasó con F9/cancelarVenta,
// y con F4/F7 de navegación, ver abajo). "Estado" es si ya se probó que la
// tecla llega limpia hasta esta app en la PWA INSTALADA (no en pestaña de
// dev) — F1/F3 nunca lo harán.
//
//   Tecla │ Acción en Eleventa      │ Sprint │ Estado
//   ──────┼─────────────────────────┼────────┼───────────────────────────────
//   F1    │ Ir a Ventas             │ —      │ Bloqueada por el navegador (confirmado)
//   F3    │ Productos (catálogo)    │ —      │ Bloqueada por el navegador (confirmado)
//   F4    │ Inventario              │ —      │ Libre (recién liberada) — sin probar;
//         │                         │        │   hoy el inventario vive en /catalogo
//   F6    │ Pendiente / apartado    │ S11    │ Sin probar (nunca asignada aquí)
//   F7    │ Entradas                │ S12    │ Libre (recién liberada) — sin probar
//   F8    │ Salidas                 │ S12    │ Sin probar la acción nueva —
//         │                         │        │   hoy F8 = Cobrar (respaldo), a reconciliar
//   F9    │ Verificador de precios  │ S13    │ Libre (recién liberada, ver abajo)
//   F11   │ Precio de mayoreo       │ S9     │ Sin probar (nunca asignada aquí)
//   F12   │ Cobrar                  │ hecho  │ Confirmado — funciona en la PWA instalada
// ============================================================================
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
  // Catálogo y Clientes YA NO tienen F-key (corrección de accesibilidad,
  // decisión de Jesús): la nav entre secciones es por Tab (WAI-ARIA estándar
  // — Tab entre páginas, flechas solo dentro de un widget), no por atajo
  // global. Los `<Link>` de `app-shell.tsx` ya son alcanzables por Tab en
  // orden lógico, con foco visible y Enter/Espacio nativos — no necesitan
  // vivir aquí. F4/F7 quedan libres para Eleventa (ver el mapa objetivo arriba).
  ayuda: { tecla: "?", label: "?", descripcion: "Mostrar esta ayuda de atajos", contexto: "navegacion" },
  // ---- cobro -------------------------------------------------------------------
  cobrar: { tecla: "F12", label: "F12", descripcion: "Cobrar — pasar del ticket al pago", contexto: "cobro" },
  // Respaldo/depuración, NO la tecla real: F12 funciona en la PWA instalada,
  // pero en una pestaña normal de desarrollo Chrome se la queda para DevTools
  // — F8 llega limpio ahí y dispara la misma acción (ver el listener global).
  // ⚠️ A RECONCILIAR EN S11/S12: Eleventa usa F8 para "Salidas" (S12) — ver
  // el mapa objetivo arriba.
  cobrarRespaldo: { tecla: "F8", label: "F8", descripcion: "Cobrar (respaldo en pestaña de desarrollo)", contexto: "cobro" },
  cobrarEImprimir: { tecla: "Enter", label: "Enter", descripcion: "Cobrar e imprimir", contexto: "cobro" },
  // ⚠️ A RECONCILIAR EN S11/S12: Eleventa usa F2 para "Créditos" (ya existe
  // como pantalla en /clientes, sin tecla propia hoy) — ver el mapa objetivo
  // arriba.
  cobrarSinImprimir: { tecla: "F2", label: "F2", descripcion: "Cobrar sin imprimir", contexto: "cobro" },
  cancelarPago: { tecla: "Escape", label: "Esc", descripcion: "Cancelar el pago y volver al ticket", contexto: "cobro" },
  // "Cancelar venta" (el botón visible con confirmación de dos toques) NO
  // tiene tecla a propósito, desde la corrección del 8-jul: Eleventa cancela
  // con el botón "Eliminar", sin atajo — F9 (que usaba antes) queda libre
  // para el Verificador de precios (S13, ver el mapa objetivo arriba). El
  // botón sigue enfocable por Tab y operable con Enter/Espacio, como
  // cualquier <button> nativo — no perdió alcance por teclado, solo dejó de
  // tener una F-key dedicada.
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
