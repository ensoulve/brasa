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

## 1.1 Alcance y la única excepción acotada — claymorphism en superficies de deleite  → 📝 BORRADOR (7-jul-2026, pendiente OK final de Jesús)

> Esta prohibición gobierna las **superficies de OPERACIÓN** — donde el usuario trabaja rápido y con dinero: **cobro, corte, turnos, inventario, catálogo, panel**. Ahí manda el plano nítido, **sin excepción** (una caja debe leerse de un vistazo, aguantar reflejos del mostrador y sentirse confiable).
>
> **Excepción acotada — superficies de DELEITE:** en **bienvenida/onboarding** ("elige tu giro"), **estados vacíos**, **momentos de éxito**, **ilustraciones** y la **web de marketing**, sí se permite un **acento claymorphism** (plastilina cálida, paleta brasa).
>
> **Por qué (lo decidió una investigación imparcial, no el gusto):** el claymorphism —a diferencia del neumorphism— **no es inaccesible** (usa rellenos de color, sí cumple contraste y jerarquía), y su **mejor caso de uso documentado** es justo el deleite/onboarding; pero **estorba en pantallas densas y rápidas** ("mover información densa rápido → la plastilina estorba"). Por eso: sí en deleite, nunca en operación.
>
> **Guardarraíles obligatorios** (del diseñador que acuñó el estilo): **contraste fuerte, tipografía sobria, un solo acento**. Plastilina **crafteada**, NUNCA el blob plástico genérico de la fila de arriba — la distinción es craft y contraste, no efecto por defecto.
>
> **Regla de una línea:** *plano donde se gana dinero, plastilina donde se da la bienvenida.*
>
> **Objetivo visual congelado (Sprint 11):** [Rediseno_Claymorphism_Referencia.html](Rediseno_Claymorphism_Referencia.html) (mockup aprobado, claro+oscuro) + receta exacta en [Rediseno_Claymorphism_Spec.md](Rediseno_Claymorphism_Spec.md).
>
> Sustento (investigación 7-jul-2026): [Smashing Magazine — Claymorphism](https://www.smashingmagazine.com/2022/03/claymorphism-css-ui-design-trend/) · [Malewicz/Hype4 (acuñó el término)](https://hype4.academy/articles/design/claymorphism-in-user-interfaces) · [Axess Lab — accesibilidad del neumorphism](https://axesslab.com/neumorphism/) · [Creative Navy — 16 UX factors de POS](https://medium.com/uxjournal/pos-ux-design-part-one-the-16-ux-factors-in-point-of-sale-b94661936eea).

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
