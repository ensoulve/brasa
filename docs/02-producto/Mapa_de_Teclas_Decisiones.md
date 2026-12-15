# Mapa de teclas y accesibilidad — decisiones

*Ficha de decisiones. Fecha: 8 de julio de 2026.* 📝 **BORRADOR — pendiente OK final de Abraham.**
**Para qué:** la fuente única de las decisiones de teclado/accesibilidad, para que Code y cualquier sesión futura no las contradigan ni las reinventen. El **código** que las implementa vive en `src/lib/cobro/atajos.ts` y en los componentes; esta ficha es el *por qué*.

> ⚠️ **Decisión #1 revertida parcialmente (28-jul-2026, corregido en este doc 24-ago-2026 por auditoría de documentación).** Tras probar el sistema en la tienda, Abraham pidió que se pueda operar también con atajos tipo F-keys/combos (ver `ESTADO_DEL_PROYECTO.md`, entrada del 28-jul). La investigación de qué teclas bloquea el navegador y el mapa propuesto de F-keys viven en [Sprint_22_Accesibilidad.md §Parte F](../06-entrega/Sprint_22_Accesibilidad.md) — **F1-F4 y F6-F10 están libres; F11, F12 y Ctrl+D no se pueden portar** (los toma Chrome). A la fecha de esta corrección, la Parte F sigue **propuesta, pendiente de que Abraham confirme la asignación exacta antes de construirse** — no está construida todavía. Los atajos universales (Enter/Esc/flechas/Supr/"?") de las Decisiones 2-7 de abajo **no cambian** y siguen vigentes tal cual.

---

## Regla madre (lo que manda sobre todo)

> **Operador primero: el sistema funciona 100% con escáner + botones grandes + clic. Los atajos son un acelerador OPCIONAL, nunca obligatorio.**
>
> **Y a la vez, requisito de calidad (decisión de Abraham, 8-jul): el sistema debe ser 100% operable SIN mouse — completo por teclado.** Los dos caminos —teclado y mouse/táctil— tienen que estar **completos de punta a punta**; ninguno es obligatorio para el usuario, pero ambos deben funcionar. **Es criterio de aceptación**, verificado pantalla por pantalla: completar una venta, un ajuste de inventario, un abono… **sin tocar el mouse**.

Viene de la realidad de la tienda (retro de la hermana de Abraham, 8-jul): las cajeras son de poca tecnología y apenas le entienden a Eleventa. Nadie debe tener que memorizar nada para cobrar. Ventaja buscada: **ser más fácil que Eleventa**, no igual de denso. Pero eso no baja el estándar: aunque usen el mouse, todo debe poderse hacer también solo con teclado.

---

## Decisiones

1. ~~**Ni combinaciones (Alt/Ctrl+letra) NI F-keys.**~~ **Revertida parcialmente el 28-jul-2026** (ver aviso al inicio del documento): Abraham pidió F-keys tras probar el sistema en la tienda. Se mantienen como **base obligatoria** las teclas **universales que cualquiera ya conoce**: **Enter, Esc, flechas, Supr y "?"** — y **botones + clic** para todo lo demás; los F-keys se suman como acelerador **opcional adicional** (Sprint 22 Parte F, propuesto, aún sin construir), nunca reemplazan la base universal.
2. **Cobrar = Enter con el buscador vacío** (y carrito con productos), más el **botón grande "Cobrar"**. Se elimina F12 y con él todas las F-keys. *(Se perdió el F12 que le sonaba a Eleventa, a propósito: las cajeras no iban a usar F-keys, y Enter les resulta más obvio.)*
3. **Toda acción sin tecla universal = botón grande** (cobrar sin imprimir, cancelar venta, etc.).
4. **Todo atajo que exista se muestra en pantalla** (`KeyHint`) junto a su acción; más el **overlay "?"** con la lista completa.
5. **Navegación del menú = Tab → ← / → → Enter (patrón menubar ARIA), y clic.** Tab lleva el foco al menú (una sola parada), **← / →** mueven entre secciones, **Enter/Espacio** abren. Acotado a cuando el menú tiene el foco (para no chocar con el cursor de texto en los inputs). Sin F-keys. *(Las ↑/↓ siguen siendo del dropdown y el carrito — verticales; el menú usa ←/→ — horizontales; no chocan.)*
6. **Comportamiento de componentes = WAI-ARIA APG + WCAG:** ↑/↓ dentro de dropdown y carrito, Enter confirma/elige, Esc cierra/atrás, foco visible, modales accesibles (`role="dialog"`/`alertdialog`, Esc, foco atrapado y devuelto en el overlay). **WCAG 2.1.4:** "?" (único atajo de un carácter) solo dispara cuando el foco NO está en un campo de texto.
7. **Divergimos de Eleventa a propósito.** No calcamos su F-map; la descubribilidad (botones + etiquetas + "?") hace que cualquier esquema se aprenda al instante.

---

## Regla del Enter (la más importante)

- Buscador **con texto/código** + Enter → **agrega el producto** (como hoy; el escáner manda `código + Enter` por cada ítem).
- Buscador **vacío** + carrito con productos + Enter → **pasa a Cobrar** (a la pantalla de pago).
- En el paso de pago: teclear monto + Enter → **cobra e imprime**.

**Guarda anti-escáner:** Enter solo dispara "Cobrar" con el buscador vacío Y `carrito.length > 0` — nunca a media escaneada. Y "Cobrar" solo lleva a la pantalla de pago (reversible con Esc, todavía no cobra), así que un disparo accidental no mueve dinero.

Para la cajera, el flujo entero es: **escanea, escanea… Enter (en vacío) → teclea monto → Enter.** Solo Enter y el escáner.

---

## Mapa actual — pantalla de Cobro

| Acción | Cómo |
|---|---|
| Agregar producto | escanear / teclear + **Enter** |
| Cobrar (ir al pago) | **Enter con el buscador vacío** (carrito con productos) · o **botón "Cobrar"** |
| Cobrar e imprimir | teclear monto + **Enter** |
| Cobrar sin imprimir | **botón** |
| Cancelar venta | **botón** + confirmación de dos toques |
| Atrás / cerrar / cancelar pago | **Esc** |
| Mover en dropdown / carrito | **↑ / ↓** |
| Cantidad en carrito | **+ / −** |
| Borrar renglón | **Supr** |
| Elegir/agregar el resaltado (dropdown) | **Enter** |
| Ayuda de atajos | **?** |
| Navegar el menú | **Tab → ← / → → Enter** (menubar) · o **clic** |

Sin ninguna F-key.

---

## Funciones futuras — también con botones, no F-keys

Van con **botón/toggle**, no con la tecla de Eleventa: **Mayoreo** (Sprint 9, ✅ construido — su plan mencionaba "F11 para forzar"; se cambió a botón), **Pendientes** (Sprint 12, ✅ construido), **Entradas/Salidas de efectivo** (Sprint 13, ✅ construido), **Verificador de precios** (Sprint 14, en plan — [detalle](../06-entrega/Sprint_14_Producto_Comun_Verificador_Precios.md)). *(Corrección 20-jul-2026: los números de sprint de esta lista habían quedado desfasados del backlog real.)* Automatismos que no necesitan tecla (p. ej. mayoreo por cantidad-umbral) son ideales.

---

## Documentos relacionados
`src/lib/cobro/atajos.ts` (implementación — fuente de verdad en código) · [Investigacion_Eleventa.md §9.1](../04-investigacion/Investigacion_Eleventa.md) (teclas de Eleventa, referencia) · [Sistema_de_Diseno.md](Sistema_de_Diseno.md) · [../06-entrega/Backlog_Piloto_Comercio.md](../06-entrega/Backlog_Piloto_Comercio.md) (Sprint 8)

## Fuentes (estándares)
- [W3C WAI-ARIA Authoring Practices — Keyboard Interface](https://www.w3.org/WAI/ARIA/apg/practices/keyboard-interface/) · [WCAG 2.1.4 Character Key Shortcuts](https://www.w3.org/WAI/WCAG21/Understanding/character-key-shortcuts.html)
