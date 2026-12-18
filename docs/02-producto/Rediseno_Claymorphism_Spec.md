# Ficha técnica — Rediseño claymorphism (sistema completo)

> **⚠️ REEMPLAZADO el 18-dic-2026.** El claymorphism se retiró de toda la app (rediseño con menú lateral y superficies planas, a pedido de Abraham). Las clases `.clay-*` ya no existen. La receta vigente está en [Sistema_de_Diseno.md §6.1](Sistema_de_Diseno.md); este documento se conserva solo como historia.

*Decisión de diseño. Fecha: 7 de julio de 2026. Aprobada por Abraham · refinada 20-jul-2026 · **alcance extendido a TODO el sistema, decisión final 23-jul-2026** (ver historial completo en [Anti_Look_IA.md §1.1](Anti_Look_IA.md)).*
**Para qué:** congelar la **receta exacta** del rediseño para que el **Sprint 16** lo reproduzca **tal cual** — sin interpretar ni adivinar. El objetivo visual renderizado está en **[Rediseno_Claymorphism_Referencia.html](Rediseno_Claymorphism_Referencia.html)** (onboarding/deleite) y **[Pulido_Operacion_Referencia.html](Pulido_Operacion_Referencia.html)** (la comparación clay-completo vs. plano-completo en Cobro que decidió el alcance). La regla de alcance vive en **[Anti_Look_IA.md §1.1](Anti_Look_IA.md)**.

> **Regla de una línea (actualizada 23-jul-2026):** *plastilina en todo el sistema, con los mismos guardarraíles de contraste, tipografía y un solo acento de color — ya no hay separación de tratamiento entre deleite y operación.*
> - **Deleite** (bienvenida/onboarding, estados vacíos, éxito) → claymorphism, receta de §2.
> - **Operación** (cobro, corte, turnos, inventario, catálogo, panel, clientes, proveedores, ventas, reportes, configuración) → **también** claymorphism, misma receta de §2, adaptada a superficies más densas (ver variantes de §2 y §4).
> - Esto es una **hipótesis a validar con el piloto real** (2-3 semanas de uso en la tienda del papá de Abraham), no un hecho cerrado para siempre — criterio de reversión explícito en `Anti_Look_IA.md §1.1` y `ESTADO_DEL_PROYECTO.md`.

---

## 1. Paleta brasa (tokens reales del proyecto, `src/app/globals.css`)

| Rol | Claro | Oscuro |
|---|---|---|
| Fondo (`--background`) | `#efe8da` | `#141210` |
| Texto (`--foreground`) | `#221e18` | `#f2ede3` |
| Tarjeta (`--card`) | `#f8f3e9` | `#1c1916` |
| CTA ámbar (`--primary`) | `#94591a` (texto `#ffffff`) | `#d89a4b` (texto `#141210`) |
| Texto tenue (`--muted-foreground`) | `#6b6254` | `#a89d8c` |
| Acento suave (`--accent`) | `#efe3ce` | `#2b2520` |
| Borde/hairline (`--border`) | `#e2d9c8` | `#2b2520` |

La paleta es la **misma** en las dos superficies. Lo único que cambia entre deleite y operación es el **tratamiento** (sombras clay vs. plano), nunca el color.

---

## 2. La receta claymorphism (todas las superficies)

**Radios — deleite** (onboarding): panel `18px` · tiles `16px` · caja de ícono `11px` · CTA `16px` · emblema circular `50%`.
**Radios — operación** (cobro, catálogo, turno, etc.): panel `14px` · tile/renglón `10-12px` · CTA `10-12px` — más contenidos que deleite porque las superficies son más densas y chicas, pero **con la misma estructura de sombra de 3 capas**, nunca sin sombra.

**Sombra clay = 1 sombra externa + 2 sombras internas** (luz arriba-izquierda, oscura abajo-derecha). Fórmula por elemento (valores exactos del mockup aprobado):

**⚠️ Recalibrado 23-jul-2026 (root cause encontrada probando en vivo en el navegador real, no solo en el mockup):** estos valores se calcularon contra tarjetas de referencia de ~340px de ancho (`Rediseno_Claymorphism_Referencia.html`). En paneles reales de ~1000px+ (el ticket de cobro, el panel de totales), el mismo blur/spread se ve proporcionalmente diminuto — Cowork lo confirmó inyectando overrides en vivo sobre `/cobro` real: incluso duplicando blur+opacidad, el cambio apenas se notaba a escala de pantalla completa (sí se veía claro haciendo zoom de cerca — el código nunca estuvo roto, solo mal escalado). Los valores de abajo ya son los recalibrados (más grandes) — los originales de mockup quedan solo como referencia de la proporción para superficies chicas tipo onboarding.

Emblema / CTA ámbar (claro):
```
box-shadow:
  5px 6px 14px rgba(120,80,20,0.45),
  inset -3px -3px 7px rgba(0,0,0,0.18),
  inset 3px 3px 7px rgba(255,255,255,0.35);
```
Tile seleccionado (claro): fondo `#f3e3c8`, texto `#7a4a12`
```
box-shadow:
  5px 6px 14px rgba(150,110,40,0.35),
  inset -2px -2px 6px rgba(150,110,40,0.18),
  inset 2px 2px 6px rgba(255,255,255,0.55);
```
Tile normal (claro): fondo `#f8f3e9`, texto `#221e18`, ícono en caja `#efe3ce`
```
box-shadow:
  5px 6px 14px rgba(150,128,92,0.3),
  inset -2px -2px 6px rgba(150,128,92,0.14),
  inset 2px 2px 6px rgba(255,255,255,0.6);
```
Modo oscuro: misma estructura, pero la luz interna baja mucho de opacidad y la sombra externa es negra:
```
/* emblema / CTA oscuro (fondo #d89a4b, texto #141210) */
box-shadow: 5px 6px 14px rgba(0,0,0,0.55), inset -3px -3px 7px rgba(0,0,0,0.35), inset 3px 3px 7px rgba(255,255,255,0.14);
/* tile seleccionado oscuro: fondo #33291c, texto #e7b877 */
/* tile normal oscuro: fondo #1c1916, texto #f2ede3, luz interna rgba(255,255,255,0.04) */
```

**⚠️ Segunda vuelta, 23-jul-2026 (mismo día):** la primera recalibración se pasó de tueste — subió el CTA operativo a una sombra MÁS intensa que el CTA de **deleite** (`rgba(...,0.7)` vs `rgba(...,0.5)` del onboarding), invirtiendo la jerarquía: operación nunca debe verse más expresiva que deleite, ese es el techo. Abraham lo notó ("¿no crees que está demasiado exagerado?") y tenía razón — comparar contra los valores de deleite lo confirmó objetivamente, no fue solo gusto. **Los valores de abajo son la versión final** (probada en vivo, tono contenido): blur suficiente para notarse a escala de panel real, pero el CTA vuelve a ser IDÉNTICO al de deleite (§2.1 ya lo pedía así) y panel/renglón/nav-item usan la misma opacidad que ya usaba deleite, solo con blur/spread mayor (necesario por el tamaño real del panel, no por querer más intensidad).

**Variantes para superficies operativas — RECALIBRADAS 23-jul-2026** (panel contenedor, renglón/tile chico, CTA de acción, ítem de menú). Los valores actuales en `globals.css` (commit del Sprint 16) son los de la primera columna de abajo — se prueban en vivo contra `/cobro` real y se confirma que son **insuficientes a escala de pantalla completa**; usar los de la segunda columna:

| Elemento | Valor original (insuficiente) | ~~1ª recalibración (se pasó)~~ | **Valor final (usar este)** |
|---|---|---|---|
| Panel (claro) | `5px 6px 14px rgba(150,128,92,.28), inset -2px -2px 6px rgba(150,128,92,.12), inset 2px 2px 6px rgba(255,255,255,.55)` | ~~`14px 18px 30px rgba(100,70,25,.6)...`~~ | `9px 11px 22px rgba(150,128,92,.38), inset -3px -3px 7px rgba(150,128,92,.16), inset 3px 3px 7px rgba(255,255,255,.65)` |
| Renglón (claro) | `3px 4px 9px rgba(150,128,92,.26), inset -2px -2px 5px rgba(150,128,92,.14), inset 2px 2px 5px rgba(255,255,255,.55)` | ~~`8px 10px 18px rgba(100,70,25,.52)...`~~ | `6px 7px 14px rgba(150,128,92,.34), inset -2px -2px 5px rgba(150,128,92,.18), inset 2px 2px 5px rgba(255,255,255,.6)` |
| Renglón discreto (claro) | `3px 4px 9px rgba(150,128,92,.26)` | ~~`8px 10px 18px rgba(100,70,25,.5)`~~ | `6px 7px 14px rgba(150,128,92,.32)` |
| CTA (claro) | `5px 7px 15px rgba(120,80,20,.42), inset -3px -3px 7px rgba(0,0,0,.18), inset 3px 3px 7px rgba(255,255,255,.3)` | ~~`9px 13px 24px rgba(120,70,10,.7)...`~~ | `5px 7px 15px rgba(120,80,20,.5), inset -3px -3px 7px rgba(0,0,0,.2), inset 3px 3px 7px rgba(255,255,255,.3)` **— idéntico al CTA de deleite, sin excepción** |
| Ítem de menú (claro) | `2px 3px 7px rgba(150,128,92,.3), inset -1px -1px 3px rgba(150,128,92,.16), inset 1px 1px 3px rgba(255,255,255,.5)` | ~~`5px 7px 14px rgba(100,70,25,.55)...`~~ | `3px 4px 9px rgba(150,128,92,.35), inset -1px -1px 3px rgba(150,128,92,.18), inset 1px 1px 3px rgba(255,255,255,.55)` |

Modo oscuro final (mismo criterio que §2: sombra externa a negro, insets ajustados — proporcional a los valores finales de claro de arriba, no a la 1ª recalibración):
```
.dark .clay-panel:            7px 9px 18px rgba(0,0,0,.48), inset -3px -3px 6px rgba(0,0,0,.32), inset 3px 3px 6px rgba(255,255,255,.05)
.dark .clay-renglon:          5px 6px 12px rgba(0,0,0,.42), inset -2px -2px 5px rgba(0,0,0,.3), inset 2px 2px 5px rgba(255,255,255,.05)
.dark .clay-renglon-discreto: 5px 6px 12px rgba(0,0,0,.38)
.dark .clay-cta:              5px 7px 15px rgba(0,0,0,.6), inset -3px -3px 7px rgba(0,0,0,.28), inset 3px 3px 7px rgba(255,255,255,.18) — idéntico al CTA de deleite oscuro
.dark .clay-nav-item:         3px 4px 9px rgba(0,0,0,.4), inset -1px -1px 3px rgba(0,0,0,.26), inset 1px 1px 3px rgba(255,255,255,.05)
```
**Nota:** el oscuro final se derivó analógicamente (mismo criterio de §2), no se probó en vivo — Code debe verlo en el navegador en modo oscuro y ajustar a ojo si algo no cuadra, antes de darlo por bueno.

**Insignias/cajas de ícono chicas** (ej. el logo de `login/page.tsx`, cualquier caja `size-10/size-11` con ícono) — reusar la receta de "ítem de menú" de arriba (`.clay-nav-item`), es la misma escala de control chico.

**Campos de texto (input) — receta nueva, encontrada en revisión (23-jul-2026):** ningún input de texto tenía receta — quedaban planos aunque estuvieran en una pantalla ya "clay". A diferencia de paneles/CTAs (que **sobresalen**), un input se siente mejor **hundido** (como un surco donde se escribe) — solo sombras internas, sin sombra externa:
```
/* input (claro) */
box-shadow: inset 2px 2px 5px rgba(150,128,92,0.22), inset -1px -1px 3px rgba(255,255,255,0.6);

/* input (oscuro) */
box-shadow: inset 2px 2px 5px rgba(0,0,0,0.35), inset -1px -1px 3px rgba(255,255,255,0.03);
```
Aplica a todo `<Input>` de texto del sistema (login, formularios de cliente/proveedor/producto, buscadores) — mismo criterio en todos, no solo donde se encontró el hueco.

**Los tres guardarraíles obligatorios** (del que acuñó el estilo — sin ellos se ve infantil/hecho por IA):
1. **Contraste fuerte** en texto (títulos en `--foreground`, no en tonos apagados).
2. **Tipografía sobria** (jerarquía clara, sin exceso de pesos ni tamaños).
3. **Un solo acento** por pantalla (el ámbar de la acción principal).

---

## 2.1 El CTA ya no tiene regla especial por superficie (decisión final 23-jul-2026)

**Historial de la decisión (para no repetir la vuelta):** el 20-jul-2026 se probó suavizar el botón "Comenzar" en deleite (quitarle el brillo interior) para que se pareciera más al botón plano de cobro; el 22-jul-2026 se revirtió a clay completo, pero manteniendo la separación deleite=clay / operación=plano. El 23-jul-2026 esa separación misma se eliminó (ver [Anti_Look_IA §1.1](Anti_Look_IA.md)): ahora **todo botón de acción principal, en cualquier pantalla, lleva la receta clay completa** — ya no hay una versión "de operación" plana del botón.

```
/* CTA de acción principal (claro) — igual en deleite y en operación */
background:#94591a; color:#ffffff; border-radius:16px (deleite) / 10-12px (operación);
box-shadow: 5px 7px 15px rgba(120,80,20,0.5), inset -3px -3px 7px rgba(0,0,0,0.2), inset 3px 3px 7px rgba(255,255,255,0.3);

/* CTA de acción principal (oscuro) */
background:#d89a4b; color:#141210;
box-shadow: 5px 7px 15px rgba(0,0,0,0.6), inset -3px -3px 7px rgba(0,0,0,0.28), inset 3px 3px 7px rgba(255,255,255,0.18);
```

**⚠️ Nota para Code/Fer (impacto en lo ya construido, PR #48):** el componente `EstadoVacio` (`src/components/ui/estado-vacio.tsx`) exporta `SOMBRA_CLAY_BOTON` — una versión **suavizada** (solo sombra externa, sin insets) aplicada al botón "Abrir turno". Con la regla nueva, ese botón necesita el **clay completo** (con los dos insets, la receta de arriba), no quedarse en la versión suavizada ni bajar a plano. Ver seguimiento y prompt de corrección en `ESTADO_DEL_PROYECTO.md`.

---

## 3. Anatomía del onboarding "Elige tu giro" (la pantalla aprobada)

De arriba a abajo, centrado:
1. **Emblema** circular ámbar (56px) con ícono `ti-building-store` blanco, con sombra clay.
2. **Título** "Elige tu giro" (17px, peso fuerte, `--foreground`).
3. **Subtítulo** "Tu sistema se configura solo" (13px, `--muted-foreground`).
4. **Tres tiles** de giro, cada uno = caja de ícono (34px) + etiqueta + (check si está seleccionado):
   - **Comercio / mostrador** — seleccionado: fondo crema ámbar, ícono `ti-shopping-cart` en caja ámbar sólida, check ámbar.
   - **Restaurante** — `ti-tools-kitchen-2`, tile normal.
   - **Servicios** — `ti-briefcase`, tile normal.
5. **CTA "Comenzar"** — botón ámbar sólido, ancho completo, sombra clay completa (§2.1 — el elemento más "apachurrable", igual que el resto del onboarding).

Íconos: **Tabler outline** (`ti-*`), consistente con Lucide del producto (misma familia de línea).

---

## 4. Anatomía del cobro (clay completo, decisión 23-jul-2026)

Panel contenedor con la receta de "panel operativo" de §2 (radio 14px). Encabezado "Mi tienda" + ícono de usuario. Renglones del ticket con la receta de "renglón/tile" de §2 (radio 10-12px) en vez de hairlines sueltos. Importes con **números tabulares** (IBM Plex Mono). **Total grande** (26-34px, peso fuerte) dentro de su propio bloque con clay, para que siga siendo lo primero que se lee — el tamaño y el color hacen la jerarquía, la sombra es textura, no el mecanismo de jerarquía. Botón **"Cobrar · F12"** con la receta de "CTA de acción operativa" de §2 (radio 10-12px) — el `F12` conecta con el Sprint 8 (operación por teclado). Referencia visual exacta: [Pulido_Operacion_Referencia.html](Pulido_Operacion_Referencia.html), panel "Clay completo".

**Ojo con la densidad:** en pantallas con muchos renglones (un ticket de 8-10 productos), no le pongas sombra a CADA renglón si eso empieza a verse cargado — usa criterio de "un solo acento" también para la sombra: el panel contenedor y el total son los que más se benefician del relieve; los renglones internos pueden ir con una versión más discreta o incluso sin inset (solo la sombra externa) si la densidad lo pide. Esto se decide por pantalla en Sprint 16, no es una regla rígida.

---

## 5. Cómo se usa esto en el Sprint 16
1. Abrir **[Rediseno_Claymorphism_Referencia.html](Rediseno_Claymorphism_Referencia.html)** (deleite) y **[Pulido_Operacion_Referencia.html](Pulido_Operacion_Referencia.html)** (operación) — son el objetivo pixel a pixel, claro y oscuro.
2. Portar la receta de §2 (deleite y variantes operativas) a los tokens/componentes reales (shadcn + tokens brasa). Clay en TODAS las superficies — deleite y operación, ver [Anti_Look_IA §1.1](Anti_Look_IA.md).
3. Respetar los tres guardarraíles de §2 en cada pantalla, y el criterio de densidad de §4 donde aplique.
4. Verificar contra el HTML de referencia en claro y oscuro (WCAG AA se mantiene) — el contraste de texto/fondo no depende de la sombra, así que debe seguir cumpliendo igual.

---

## Documentos relacionados
[Anti_Look_IA.md](Anti_Look_IA.md) (§1.1 = alcance, ahora sistema completo) · [Rediseno_Claymorphism_Referencia.html](Rediseno_Claymorphism_Referencia.html) (objetivo visual deleite) · [Pulido_Operacion_Referencia.html](Pulido_Operacion_Referencia.html) (objetivo visual operación + la comparación que decidió el alcance) · [Sistema_de_Diseno.md](Sistema_de_Diseno.md) · [../06-entrega/Sprint_16_Clay_Completo_Operacion.md](../06-entrega/Sprint_16_Clay_Completo_Operacion.md) · [../_meta/ESTADO_DEL_PROYECTO.md](../_meta/ESTADO_DEL_PROYECTO.md)

## Fuentes (investigación imparcial 7-jul-2026)
- [Smashing Magazine — Claymorphism](https://www.smashingmagazine.com/2022/03/claymorphism-css-ui-design-trend/) · [Malewicz/Hype4 (acuñó el término)](https://hype4.academy/articles/design/claymorphism-in-user-interfaces) · [Axess Lab — neumorphism a11y](https://axesslab.com/neumorphism/) · [Creative Navy — UX factors de POS](https://medium.com/uxjournal/pos-ux-design-part-one-the-16-ux-factors-in-point-of-sale-b94661936eea)
