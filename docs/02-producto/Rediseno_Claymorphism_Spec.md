# Ficha técnica — Rediseño claymorphism (deleite) + plano (operación)

*Decisión de diseño. Fecha: 7 de julio de 2026. Aprobada por Jesús.*
**Para qué:** congelar la **receta exacta** del rediseño para que el **Sprint 11** lo reproduzca **tal cual** — sin interpretar ni adivinar. El objetivo visual renderizado está en **[Rediseno_Claymorphism_Referencia.html](Rediseno_Claymorphism_Referencia.html)** (ábrelo en el navegador). La regla de alcance (dónde sí, dónde no) vive en **[Anti_Look_IA.md §1.1](Anti_Look_IA.md)**.

> **Regla de una línea:** *plano donde se gana dinero, plastilina donde se da la bienvenida.*
> - **Operación** (cobro, corte, turnos, inventario, catálogo, panel) → **plano** nítido, sin claymorphism.
> - **Deleite** (bienvenida/onboarding, estados vacíos, éxito, ilustraciones, marketing) → **claymorphism** con guardarraíles.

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

## 2. La receta claymorphism (solo superficies de deleite)

**Radios:** panel `18px` · tiles `16px` · caja de ícono `11px` · CTA `16px` · emblema circular `50%`. (En operación los radios son `12px` tarjeta / `8px` controles — más contenidos.)

**Sombra clay = 1 sombra externa + 2 sombras internas** (luz arriba-izquierda, oscura abajo-derecha). Fórmula por elemento (valores exactos del mockup aprobado):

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

**Los tres guardarraíles obligatorios** (del que acuñó el estilo — sin ellos se ve infantil/hecho por IA):
1. **Contraste fuerte** en texto (títulos en `--foreground`, no en tonos apagados).
2. **Tipografía sobria** (jerarquía clara, sin exceso de pesos ni tamaños).
3. **Un solo acento** por pantalla (el ámbar de la acción principal).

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
5. **CTA "Comenzar"** — botón ámbar sólido, ancho completo, sombra clay (el elemento más "apachurrable").

Íconos: **Tabler outline** (`ti-*`), consistente con Lucide del producto (misma familia de línea).

---

## 4. Anatomía del cobro (plano, para contraste — NO lleva clay)

Tarjeta `--card` con **hairline** `--border` (radio 12px), sin sombras. Encabezado "Mi tienda" + ícono de usuario. Líneas del ticket separadas por hairlines, importes con **números tabulares**. **Total grande** (26px, peso fuerte) para lectura de un vistazo. Botón **"Cobrar · F12"** ámbar sólido, plano (radio 8px) — el `F12` conecta con el Sprint 8 (operación por teclado).

---

## 5. Cómo se usa esto en el Sprint 11
1. Abrir **[Rediseno_Claymorphism_Referencia.html](Rediseno_Claymorphism_Referencia.html)** — es el objetivo pixel a pixel (claro y oscuro).
2. Portar la receta de §2 a los tokens/componentes reales (shadcn + tokens brasa). Clay solo en las superficies de §1 (deleite).
3. Respetar los tres guardarraíles de §2 y el alcance de [Anti_Look_IA §1.1](Anti_Look_IA.md).
4. Verificar contra el HTML de referencia en claro y oscuro (WCAG AA se mantiene).

---

## Documentos relacionados
[Anti_Look_IA.md](Anti_Look_IA.md) (§1.1 = alcance/excepción) · [Rediseno_Claymorphism_Referencia.html](Rediseno_Claymorphism_Referencia.html) (objetivo visual) · [Sistema_de_Diseno.md](Sistema_de_Diseno.md) · [../06-entrega/Backlog_Piloto_Comercio.md](../06-entrega/Backlog_Piloto_Comercio.md) (Sprint 11)

## Fuentes (investigación imparcial 7-jul-2026)
- [Smashing Magazine — Claymorphism](https://www.smashingmagazine.com/2022/03/claymorphism-css-ui-design-trend/) · [Malewicz/Hype4 (acuñó el término)](https://hype4.academy/articles/design/claymorphism-in-user-interfaces) · [Axess Lab — neumorphism a11y](https://axesslab.com/neumorphism/) · [Creative Navy — UX factors de POS](https://medium.com/uxjournal/pos-ux-design-part-one-the-16-ux-factors-in-point-of-sale-b94661936eea)
