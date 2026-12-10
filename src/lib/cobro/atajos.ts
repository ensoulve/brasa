// Mapa de atajos de teclado en /cobro. Única fuente de verdad: el listener
// de teclado (cobro-client.tsx), los hints visibles (ahí mismo) y el overlay
// de ayuda (ayuda-atajos.tsx, tecla "?") leen estas constantes, nunca
// escriben la tecla o la descripción como string suelto — así ninguno de
// los tres se desincroniza de la tecla que de verdad dispara la acción.
//
// Decisión de Abraham (9-jul-2026): NI COMBOS NI F-KEYS — solo teclas
// universales (Enter/Esc/flechas/+−/Supr/"?") + botones. Ver
// docs/02-producto/Mapa_de_Teclas_Decisiones.md para el porqué completo
// (retro de la hermana de Abraham: las cajeras son de poca tecnología, F1/F3
// además los bloquea el navegador incluso en la PWA instalada, y perseguir
// el F-map de Eleventa tecla por tecla agregaba fragilidad sin agregar
// facilidad). Esto reemplaza el mapa F12/F8/F2/F4/F7 que se usó en Sprint 8/9
// — ninguna F-key sobrevive en este archivo.
//
// F4/F7/F8/F9/F11/F12 (y cualquier otra F-key) ya NO se reservan para
// paridad futura con Eleventa: si una función tipo Inventario/Entradas/
// Salidas/Verificador/Mayoreo llega en un sprint futuro, se construye con
// botón + tecla universal (si aplica), nunca con F-key — no hay que
// consultar ningún "mapa objetivo" antes de asignarla.
export type ContextoAtajo = "navegacion" | "cobro" | "dropdown" | "carrito";

export interface Atajo {
  tecla: string;
  label: string;
  descripcion: string;
  contexto: ContextoAtajo;
}

export const ATAJOS_COBRO = {
  // ---- navegación --------------------------------------------------------
  // La navegación entre secciones es Tab + clic (WAI-ARIA — Tab entre
  // elementos que enlazan páginas, flechas solo dentro de un widget), no un
  // atajo de teclado: los `<Link>` de `app-shell.tsx` ya son alcanzables por
  // Tab en orden lógico, con foco visible y Enter/Espacio nativos.
  ayuda: { tecla: "?", label: "?", descripcion: "Mostrar esta ayuda de atajos", contexto: "navegacion" },
  // ---- cobro --------------------------------------------------------------
  // Cobrar YA NO tiene F-key: Enter cobra (pasa del ticket al pago) cuando
  // el buscador está VACÍO y el carrito tiene artículos — mismo lugar donde
  // antes vivía F12/F8. La guarda "solo si el buscador está vacío" vive en
  // el listener global de cobro-client.tsx: nunca dispara a medio código
  // escaneado (el escáner manda Enter tras cada código). Reversible con Esc
  // desde la pantalla de pago — cobrar aquí solo AVANZA de pantalla, no cobra
  // de verdad todavía.
  cobrar: { tecla: "Enter", label: "Enter", descripcion: "Cobrar — con el buscador vacío, pasa al pago con efectivo exacto", contexto: "cobro" },
  cobrarEImprimir: { tecla: "Enter", label: "Enter", descripcion: "Cobrar e imprimir", contexto: "cobro" },
  cancelarPago: { tecla: "Escape", label: "Esc", descripcion: "Cancelar el pago y volver al ticket", contexto: "cobro" },
  // Tras cobrar (revisión de diseño, 9-dic-2026): Enter o escanear empiezan la
  // venta siguiente sin tocar "Nueva venta" — el escaneo no se pierde.
  nuevaVenta: { tecla: "Enter", label: "Enter", descripcion: "Venta siguiente — tras cobrar (o escanea directo)", contexto: "cobro" },
  // "Cobrar sin imprimir" y "Cancelar venta" NO tienen tecla a propósito:
  // son botones visibles, enfocables por Tab, que Enter/Espacio ya activan
  // como cualquier <button> nativo — no necesitan vivir aquí.
  // ---- dropdown de sugerencias (producto y cliente) -----------------------
  sugerenciaMover: { tecla: "ArrowUp/ArrowDown", label: "↑↓", descripcion: "Mover el resaltado de la lista", contexto: "dropdown" },
  sugerenciaElegir: { tecla: "Enter", label: "Enter", descripcion: "Agregar o elegir el resaltado", contexto: "dropdown" },
  sugerenciaCerrar: { tecla: "Escape", label: "Esc", descripcion: "Cerrar la lista sin borrar lo tecleado", contexto: "dropdown" },
  // ---- carrito --------------------------------------------------------------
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
