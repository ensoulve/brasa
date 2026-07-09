# Mapa de teclas y accesibilidad — decisiones

*Ficha de decisiones. Fecha: 8 de julio de 2026.* 📝 **BORRADOR — pendiente OK final de Jesús.**
**Para qué:** la fuente única de las decisiones de teclado/accesibilidad, para que Code y cualquier sesión futura no las contradigan ni las reinventen. El **código** que las implementa vive en `src/lib/cobro/atajos.ts` (mapa de teclas) y en los componentes; esta ficha es el *por qué*.

---

## Regla madre (lo que manda sobre todo)

> **Operador primero: el sistema funciona 100% con escáner + botones grandes + clic. Los atajos son un acelerador OPCIONAL, nunca obligatorio.**

Viene de la realidad de la tienda (retro de la hermana de Jesús, 8-jul): las cajeras son de poca tecnología y apenas le entienden a Eleventa. Nadie debe tener que memorizar nada para cobrar. Ventaja buscada: **ser más fácil que Eleventa**, no igual de denso.

---

## Decisiones

1. **Sin combinaciones** (Alt/Ctrl/⌘ + letra). Confunden a usuarias de poca tecnología y las hacen más lentas en hora pico. Solo **teclas sueltas** en el layer opcional. *(Se descartó el esquema web-nativo Alt+letra que se había propuesto — la convención de la industria perdió contra las usuarias reales.)*
2. **Todo atajo que exista se muestra en pantalla** (`KeyHint`) junto a su acción, estilo Eleventa; más el **overlay "?"** con la lista completa. El que no quiera usarlos los ignora y usa botones.
3. **Navegación del menú = Tab + clic**, NO F-keys. Se quitaron F4/F7 de las pestañas. *(Estándar WAI-ARIA: Tab entre secciones que enlazan páginas; las flechas se reservan para dentro de widgets. Y las cajeras navegan con clic de todos modos.)*
4. **Comportamiento de componentes = WAI-ARIA APG + WCAG:** ↑/↓ dentro de dropdown y carrito, Enter confirma/elige, Esc cierra/atrás, foco visible, modales accesibles (`role="dialog"`/`alertdialog`, Esc, foco atrapado y devuelto en el overlay). **WCAG 2.1.4:** "?" solo dispara cuando el foco NO está en un campo de texto.
5. **Alineación con Eleventa = donde el navegador la deje y no choque, y siempre con la tecla etiquetada.** Como la tecla se ve en pantalla, cualquier esquema se aprende al instante — no es obligatorio calcar el F-map de Eleventa.

---

## Teclas reservadas del navegador (aun en la PWA instalada — verificado por Jesús)

- **NO llegan a la app:** F1 (Ayuda), F3 (Buscar), F5 (recargar), F11 (pantalla completa). No se pueden usar.
- **Sí llega:** **F12** — en la PWA instalada (modo standalone) no abre DevTools; se queda para **Cobrar** (coincide con Eleventa).

---

## Mapa actual — pantalla de Cobro

| Acción | Tecla | Nota |
|---|---|---|
| Cobrar (ir al pago) | **F12** | Verificado en PWA instalada; coincide con Eleventa |
| Cobrar e imprimir | **Enter** | Natural tras teclear el monto |
| Cobrar sin imprimir | **F2** | *(a reconciliar: Eleventa F2 = Créditos)* |
| Atrás / cerrar / cancelar pago | **Esc** | |
| Mover en dropdown / carrito | **↑ / ↓** | Dentro del widget (APG) |
| Cantidad en carrito | **+ / −** | |
| Borrar renglón | **Supr** | Paridad "DEL Borrar Art." de Eleventa |
| Elegir/agregar el resaltado | **Enter** | En dropdown |
| Ayuda de atajos | **?** | Overlay con la lista completa |
| **Cancelar venta** | **(sin tecla)** | **Botón + confirmación de dos toques.** Eleventa tampoco le da tecla; evita choque |
| Navegar el menú | **Tab / clic** | No F-keys |

---

## Teclas reservadas para uso futuro (Eleventa) — NO reasignar

Cuando se construyan estas funciones, la tecla ya está apartada para su significado de Eleventa:
- **F4** → Inventario · **F6** → Pendiente (Sprint 11) · **F7** → Entradas / **F8** → Salidas (Sprint 12) · **F9** → Verificador de precios (Sprint 13) · **F11** → Mayoreo (Sprint 9, si el navegador la deja en PWA).

## Pendiente de reconciliar (decisión en bloque, Sprints 11–13)
- **F2** hoy = "cobrar sin imprimir" vs. Eleventa F2 = Créditos.
- **F8** (si se usó de respaldo de Cobrar) vs. Eleventa F8 = Salidas.
Se resuelven todas juntas cuando se planeen esos sprints, con el mapa completo a la vista.

---

## Documentos relacionados
`src/lib/cobro/atajos.ts` (implementación — fuente de verdad en código) · [Investigacion_Eleventa.md §9.1](../04-investigacion/Investigacion_Eleventa.md) (teclas de Eleventa) · [Sistema_de_Diseno.md](Sistema_de_Diseno.md) · [../06-entrega/Backlog_Piloto_Comercio.md](../06-entrega/Backlog_Piloto_Comercio.md) (Sprint 8)

## Fuentes (estándares)
- [W3C WAI-ARIA Authoring Practices — Keyboard Interface](https://www.w3.org/WAI/ARIA/apg/practices/keyboard-interface/) · [WCAG 2.1.4 Character Key Shortcuts](https://www.w3.org/WAI/WCAG21/Understanding/character-key-shortcuts.html)
