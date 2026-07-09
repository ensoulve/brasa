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
//
// Esta constante solo cubre los atajos GLOBALES (window). Las flechas/Enter/
// Esc/Supr/+/− del dropdown de sugerencias y del carrito (Sprint 8 cierre)
// son comportamiento LOCAL de cada control — mismo patrón que la navegación
// por flechas de la rejilla de forma de pago — y viven directo en su
// onKeyDown dentro de cobro-client.tsx, no aquí (ver el comentario "Mapa
// final" junto al listener global en ese archivo para el detalle completo).
export const ATAJOS_COBRO = {
  cobrar: { tecla: "F12", label: "F12" },
  catalogo: { tecla: "F4", label: "F4" },
  clientes: { tecla: "F7", label: "F7" },
  cobrarEImprimir: { tecla: "Enter", label: "Enter" },
  cobrarSinImprimir: { tecla: "F2", label: "F2" },
  cancelarPago: { tecla: "Escape", label: "Esc" },
  // Auditoría 8-jul (huecos de NUESTRO flujo, no calca a Eleventa): F9 era el
  // último F-key libre sin uso. cancelarVenta() ya tenía el patrón "toca de
  // nuevo" (mouse/táctil) para confirmar — F9 dispara la misma función desde
  // cualquier parte del paso "carrito", sin tocar el mouse; Escape aborta la
  // confirmación armada sin vaciar el carrito (ver el listener global).
  cancelarVenta: { tecla: "F9", label: "F9" },
} as const;
