# ENSOULVE Brasa — Anti-look de IA (cómo NO vernos genéricos)

*Principio de marca, no negociable. Fecha: 25 de junio de 2026.*
**Para qué:** ENSOULVE es un estudio de diseño; nuestro producto **no puede verse "hecho con IA".** Este documento lista lo que la IA produce por default (a evitar a toda costa) y la dirección crafteada que sí usamos. Aplica a Cowork, a Claude Code y a cualquiera que diseñe o construya.

> **Regla madre:** un diseño con **oficio** no se logra con efectos (brillos, gradientes, glows). Se logra con **craft, intención y restricción.** Si un elemento se ve "bonito por defecto", sospecha — probablemente es el look de IA.

---

## 1. Lo que la IA hace por default — PROHIBIDO

Estos son los "tells" del diseño genérico de IA (consenso 2026). **No usar ninguno:**

| Cliché de IA | Por qué se ve genérico |
|---|---|
| **Botones brillosos / con gradiente y highlight** | El sello #1 del "hecho con IA". Plástico, falso, está en todos lados. |
| **Glows / neón / resplandores** (sobre todo en dark mode) | Efecto barato; grita "plantilla". |
| **Glassmorphism / `backdrop-blur`** | Moda de plantilla, sin intención. |
| **Gradientes morados / "blurple"** | El color default de la IA. |
| **Gradiente en texto** | Cliché instantáneo. |
| **Sombras suaves flotantes en TODO** | Cuando todo flota, nada importa. |
| **Mismo border-radius y padding en todo** (16px / 24px en cada caja) | Aplana la jerarquía; se siente robótico. |
| **Esquinas sobre-redondeadas / todo tipo "pill"** | Suaviza todo hasta volverlo genérico. |
| **4 tarjetas iguales en grid / "bento box"** | El layout que la IA escupe sin pensar. |
| **Hero centrado genérico** (título + subtítulo + 2 botones centrados) | El SaaS template que todos reconocen. |
| **Hover que no hace nada o "snap"** (sin easing) | Falta de craft en el movimiento. |
| **Fade-in genérico en cada elemento al hacer scroll** | Animación de plantilla, sin intención. |
| **Inter (u otra sans neutra) en absolutamente todo** | Tipografía default = sin personalidad. |
| **Ilustraciones 3D tipo blob / "plástico"** | Tell visual de imagen generada. |
| **Emojis como iconos** | Ya prohibido (ver Sistema de Diseño). |
| **shadcn/Tailwind sin tematizar** | Si no se customiza, se ve igual que los otros 10,000. |

---

## 1.1 Alcance del claymorphism — ❌ RETIRADO el 18-dic-2026 (historial abajo)

> **18-dic-2026 — vigente:** Abraham pidió rediseñar ("está feo el actual, quiero algo mejor… no IA") y la revisión del 9-dic-2026 ya había marcado que el relieve chocaba con esta misma regla. Se retiró el claymorphism y el grano de **todas** las pantallas: superficies planas con línea fina, menú lateral oscuro, un solo acento ámbar por pantalla. Receta vigente en [Sistema_de_Diseno.md §6.1](Sistema_de_Diseno.md). Lo de abajo queda como historia de por qué se probó y por qué se quitó; **no es la regla actual**.


> **Historial completo de esta decisión (para no repetir la vuelta — se movió tres veces en tres semanas):**
> 1. **7-jul-2026:** se aprobó claymorphism SOLO en superficies de deleite (onboarding, estados vacíos), plano estricto en operación (cobro, corte, turnos, inventario, catálogo, panel) — basado en investigación de que la plastilina "estorba en pantallas densas y rápidas".
> 2. **20/22-jul-2026:** se refinó y luego revirtió la regla del botón CTA dentro de ese mismo marco (deleite vs. operación), sin tocar el alcance general.
> 3. **23-jul-2026, decisión final de Abraham:** al ver el rediseño construido, Abraham sintió que el acento de deleite (solo en estados vacíos) "casi no se nota" y que el sistema completo se veía plano y genérico — sin la capa de identidad que ya estaba documentada (grano, jerarquía tipográfica) pero nunca se había construido. Se probaron dos rondas de "plano con más oficio" (bloques de color, tipografía, movimiento) que tampoco convencieron. Se hizo la comparación honesta (clay completo vs. plano completo, mismo mostrador, sin sesgo) y **Abraham eligió clay completo para todo el sistema operativo**, contra la recomendación de un agente independiente (ver abajo) que argumentó a favor de plano por legibilidad bajo luz variable y por el riesgo de leerse como neumorphism-2020. **Es una decisión de producto de Abraham, tomada con los dos lados de la evidencia sobre la mesa, no un default de Cowork.**
>
> **Regla vigente: claymorphism completo en TODAS las superficies** — deleite (bienvenida/onboarding, estados vacíos, momentos de éxito) Y operación (cobro, corte, turnos, inventario, catálogo, panel, clientes, proveedores, ventas, reportes, configuración). Ya no hay separación deleite/operación en el tratamiento visual — la misma receta de sombra (§2 de [Rediseno_Claymorphism_Spec.md](Rediseno_Claymorphism_Spec.md)) se aplica en todos lados.
>
> **Esto es una hipótesis a validar con uso real, no un hecho cerrado para siempre.** El argumento en contra (agente independiente, 22-jul-2026, ver `ESTADO_DEL_PROYECTO.md`) es real y no se descarta por gusto: la plastilina depende de una sombra con luz direccional fija, que un mostrador con reflejo/sol puede lavar, y aplicada a TODO por igual puede debilitar la jerarquía (si todo "sobresale" igual, nada se distingue más rápido) — además de leerse como neumorphism de 2020 si no se ejecuta con oficio real. **Criterio de reversión explícito, acordado de antemano:** el piloto en la tienda del papá de Abraham corre 2-3 semanas con clay completo; si el cajero reporta que cuesta leer el total/botón rápido, o hay quejas de fatiga visual, se retira el clay **primero de Cobro** (la pantalla de mayor frecuencia/presión), dejándolo en el resto, antes de tocar cualquier otra cosa. Esto NO es un "ya después lo resolvemos" silencioso — es una decisión explícita con su plan de reversión, tal como pide la regla de "nada a medias".
>
> **Guardarraíles obligatorios, sin excepción, en TODAS las pantallas** (del diseñador que acuñó el estilo — sin ellos se ve infantil/plantilla): **contraste fuerte, tipografía sobria, un solo acento de color** (el ámbar; el hecho de que ahora todo tenga sombra clay no significa que todo tenga color de acento — eso se mantiene restringido a la acción/estado principal). Plastilina **crafteada**, NUNCA el blob plástico genérico.
>
> **Regla de una línea (actualizada):** *plastilina en todo el sistema — donde se gana dinero y donde se da la bienvenida — con los mismos guardarraíles de contraste, tipografía y un solo acento.*
>
> **Objetivo visual:** [Rediseno_Claymorphism_Referencia.html](Rediseno_Claymorphism_Referencia.html) (onboarding/deleite, mockup original) + [Pulido_Operacion_Referencia.html](Pulido_Operacion_Referencia.html) (la comparación clay-completo vs. plano-completo en Cobro que decidió esto) + receta exacta en [Rediseno_Claymorphism_Spec.md](Rediseno_Claymorphism_Spec.md).
>
> **El botón CTA ya no necesita regla especial por superficie** — todo botón de acción principal lleva la plastilina completa, en deleite y en operación por igual. El detalle de qué pasó con el botón "Abrir turno" (que había quedado con una versión intermedia ya superada) está en el seguimiento de `ESTADO_DEL_PROYECTO.md`.
>
> Sustento original (investigación 7-jul-2026, todavía válido como referencia técnica de la receta, aunque el alcance cambió): [Smashing Magazine — Claymorphism](https://www.smashingmagazine.com/2022/03/claymorphism-css-ui-design-trend/) · [Malewicz/Hype4 (acuñó el término)](https://hype4.academy/articles/design/claymorphism-in-user-interfaces) · [Axess Lab — accesibilidad del neumorphism](https://axesslab.com/neumorphism/) · [Creative Navy — 16 UX factors de POS](https://medium.com/uxjournal/pos-ux-design-part-one-the-16-ux-factors-in-point-of-sale-b94661936eea).

---

## 2. Lo que ENSOULVE SÍ hace — la dirección crafteada

Diseño con oficio de verdad (estilo Linear, Apple, editorial), sin efectos baratos:

- **Superficies planas y cálidas**, color **sólido** (botones sólidos, **sin gradiente ni brillo**). El color habla por su tono, no por su reflejo.
- **Bordes de pelo (hairline)** finos e intencionales en vez de sombras por todos lados. Una sola sombra discreta, donde de verdad hay elevación.
- **Jerarquía tipográfica fuerte y variada** — tamaños y pesos deliberados, no todo igual. Usamos **Space Grotesk + IBM Plex Mono** (no solo una sans neutra); el mono le da carácter "técnico/honesto".
- **Espaciado intencional y variado** — el ritmo cambia según la importancia; no el mismo padding en todo.
- **Textura real:** el **grano (grain)** de ENSOULVE aporta calidez y "papel"/"brasa" — eso da vida sin glow.
- **Movimiento con propósito:** transiciones suaves y con sentido (eased), no fade-ins de plantilla. El movimiento comunica intención (algo se confirma, algo llega).
- **Restricción / un acento:** un solo elemento manda por pantalla (la acción principal). El resto, callado.
- **Identidad "brasa" usada con intención:** el ámbar es brasa (calor honesto), no un gradiente decorativo. Detalle, no efecto.
- **Asimetría/editorial** donde sume — no todo centrado y simétrico.
- **Detalle artesanal:** micro-decisiones (un borde inferior más marcado, un número grande bien puesto, una etiqueta mono) que se sienten **pensadas**, no automáticas.

---

## 2.1 Vocabulario prohibido (el look de IA también es en palabras)
El lenguaje genérico de marketing/IA es tan delator como el visual. **No usar** en producto, copy ni documentación de cara al cliente:
- **"premium"** ← odiada explícitamente. También: "seamless", "unlock", "elevate/eleva", "empower", "revoluciona", "potencia", "experiencia única", "next-level", "world-class", "de otro nivel".
- En su lugar: decir **qué hace** y **por qué importa**, en lenguaje directo y honesto (ENSOULVE habla claro, no infla). Ej.: en vez de "experiencia premium", *"cobra en dos toques"*.

## 3. Do / Don't (rápido)

| ❌ NO (look IA) | ✅ SÍ (ENSOULVE) |
|---|---|
| Botón con gradiente + brillo + glow | Botón **sólido**, plano, con un cambio real al presionar |
| Glow ámbar detrás de todo | Calor por **grano** + color sólido + buena tipografía |
| Todo con radius 16px | Radios **deliberados** según el elemento |
| Sombra suave en cada tarjeta | Hairline; **una** sombra solo donde hay elevación real |
| Inter en todo | **Space Grotesk + Inter + IBM Plex Mono** con jerarquía |
| Hover que "salta" | Hover **eased**, sutil, con intención |
| Gradiente morado/ámbar de fondo | Fondo **sólido** cálido + grano |

---

## 4. Cómo lo verificamos
- Antes de aprobar cualquier pantalla, pregúntate: *"¿esto se ve como las mil plantillas de IA, o se ve como ENSOULVE?"*
- Si un efecto está ahí "porque se ve bonito" y no por intención → fuera.
- Esta lista se revisa con la skill `design:design-critique` en cada pantalla.

---

## Documentos relacionados
[Sistema_de_Diseno.md](Sistema_de_Diseno.md) · [Critica_de_Diseno.md](Critica_de_Diseno.md) · [Norte_Visual_Cobro.html](Norte_Visual_Cobro.html)

## Fuentes
- [AI slop web design — 925studios](https://www.925studios.co/blog/ai-slop-web-design-guide)
- [Why AI-generated sites feel generic (y qué hace que algo se sienta bien hecho) — DEV](https://dev.to/samareshdas/why-most-ai-generated-websites-still-feel-generic-and-what-actually-makes-a-product-feel-premium-33p2)
- [Why do AI-generated websites look the same — Shuffle](https://shuffle.dev/blog/2026/01/why-do-most-ai-generated-websites-look-the-same/)
