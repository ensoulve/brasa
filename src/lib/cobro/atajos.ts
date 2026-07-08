// Mapa final de atajos de teclado en /cobro (Sprint 8/9, paridad Eleventa
// §9.1). Única fuente de verdad: el listener de teclado (cobro-client.tsx)
// y los hints visibles (ahí mismo y en app-shell.tsx) leen estas constantes,
// nunca escriben la tecla como string suelto — así el hint que ve el cajero
// nunca se desincroniza de la tecla que de verdad dispara la acción.
//
// F1 y F3 quedaron FUERA a propósito: confirmado en la PWA instalada (modo
// standalone, no en pestaña de navegador) que Chrome se los queda para
// Ayuda/Buscar antes de que lleguen a esta app — ni con preventDefault se
// recuperan, no es un "default action" del DOM sino un atajo de la ventana.
// F2/F4/F7/F8/F9 sí llegan limpios (verificado); F12 también (ver el
// comentario junto al listener en cobro-client.tsx).
export const ATAJOS_COBRO = {
  cobrar: { tecla: "F12", label: "F12" },
  catalogo: { tecla: "F4", label: "F4" },
  clientes: { tecla: "F7", label: "F7" },
  cobrarEImprimir: { tecla: "Enter", label: "Enter" },
  cobrarSinImprimir: { tecla: "F2", label: "F2" },
  cancelarPago: { tecla: "Escape", label: "Esc" },
} as const;
