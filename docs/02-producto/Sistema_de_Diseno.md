# ENSOULVE Brasa — Sistema de Diseño (UI Kit)

*Cierra la brecha I6. Fecha: 25 de junio de 2026 · actualizado 28-jun-2026 (modo claro/oscuro, §2 y §8).*
**Para qué:** que las ~50 pantallas se construyan **consistentes y bonitas** sin reinventar estilos. Es la guía visual para Claude Code y para cualquier diseñador.
**Base:** paleta "brasa" de ENSOULVE (igual que la web y los mockups) — ver [Pantallas_Clave_Mockups.html](Pantallas_Clave_Mockups.html). **El sistema tiene dos temas:** oscuro ("brasa") y **claro (default)** — ver §2 (tokens) y §8 (selector).

---

## 0. Enfoque y herramientas de diseño (decisión, jun 2026)

**Decisión: diseñamos EN CÓDIGO con shadcn/ui + Tailwind sobre los tokens "brasa".** (Investigación del panorama 2026: shadcn/ui es el estándar que las herramientas de IA usan por defecto; el flujo Figma+IA es ideal solo cuando hay un diseñador humano dedicado — no es nuestro caso.)

**Cómo trabajamos el diseño:**
- **Componentes base:** **shadcn/ui + Tailwind** (encaja con el stack Next.js; es lo que Claude Code construye mejor).
- **Tokens brasa → variables de shadcn:** la paleta de §2 mapea a `background`, `foreground`, `primary` (=ámbar), `muted`, `destructive` (=rojo), etc. Se configura el tema una vez.
- **Diseño en código:** **Claude Code construye las pantallas reales** desde este UI kit + los [6 mockups de referencia](Pantallas_Clave_Mockups.html); se itera sobre el producto real (el demo **es** el diseño).
- **Figma: opcional, para después.** Si entra un diseñador, se conecta vía **Figma MCP** sin rehacer nada. Hoy no se usa (más rápido sin él).
- **Revisión visual:** Abraham aprueba el look sobre las pantallas reales; Cowork define la UX/estructura.
- **Iconos: librería profesional (Lucide), NO emojis.** Regla dura: **cero emojis** en la interfaz del sistema (se ven amateur, son inconsistentes entre dispositivos y no escalan). Iconos de línea, monocromáticos, que toman el color del texto (`currentColor`). Lucide pega nativo con shadcn/ui.

> Esto evita dibujar 50 mockups estáticos que luego se rehacen: se construye lo real y se pule. Lalo's juzga el producto, no un dibujo.

---

## 1. Principios de diseño
1. **Familiar pero mejor:** mismo layout que Soft Restaurant, piel brasa moderna.
2. **Táctil primero:** botones grandes, pensados para dedos en tablet/celular en hora pica.
3. **Legible a distancia:** la cocina y la caja se ven de lejos; contraste alto, números grandes.
4. **Rápido:** lo más usado (cobrar, enviar comanda) a un toque, sin menús escondidos.
5. **Estados claros:** todo elemento tiene estado normal / activo / cargando / error / vacío.

---

## 2. Color (tokens) — **dos temas: oscuro y claro**

> **El sistema tiene modo claro y modo oscuro** (ver §9 para el selector y la mecánica). Los tokens son **semánticos**: un mismo nombre (`--bg`, `--ink`, `--amber`…) resuelve a un valor distinto según el tema. **Nunca se usa un hex directo** en los componentes: siempre el token, para que el cambio de tema sea automático. La paleta clara se construyó con la **misma calidez "brasa"** (papel cálido, no blanco frío) y con **contraste WCAG AA verificado** (ver §7), no a ojo.

| Token (semántico) | Oscuro ("brasa") | Claro (default) | Uso |
|---|---|---|---|
| `--bg` | `#141210` | `#EFE8DA` | Fondo principal (lienzo cálido) |
| `--surface` | `#1C1916` | `#F8F3E9` | Tarjetas / superficies |
| `--surface-2` | `#221E18` | `#FFFFFF` | Paneles elevados (más claros = más elevado) |
| `--ink` | `#F2EDE3` | `#221E18` | Texto principal (16.6 / 13.6 — AA) |
| `--muted` | `#A89D8C` | `#6B6254` | Texto secundario (7.0 / 4.92 — AA) |
| `--faint` | `#968C7A` | `#807766` | Texto terciario **solo grande/decorativo** (AA-grande) |
| `--amber` | `#D89A4B` | `#94591A` | **CTA (relleno).** Texto del botón: `--bg` en oscuro / **blanco** en claro |
| `--amber-text` | `#E8B36A` | `#8A5A1E` | Ámbar para **texto/montos/enlaces** (9.87 / 4.84 — AA) |
| `--amber-deep` | `#A56A2A` | `#B06D24` | Barras/encabezados **decorativo grande** (no texto chico) |
| `--line` / `--line-strong` | `#2B2520` / `#3A332A` | `#E2D9C8` / `#CFC4AE` | Bordes (hairlines suaves **a propósito**, no son texto) |
| `--paper` | `#F7F2E8` | `#F7F2E8` | Constante: impresión de ticket/menú (igual en ambos temas) |

**Colores de estado (semáforo, igual que SR) — cada tema usa el tono que pasa AA:**

| Estado | Oscuro | Claro | Nota |
|---|---|---|---|
| **Libre / éxito** | verde `#6FB07A` | verde `#237A3C` | en claro va como chip/borde **con etiqueta de texto** |
| **Ocupada / error / peligro** | rojo `#C9685F` | rojo `#B23B36` (4.82 — AA) | |
| **Cuenta impresa / info** | azul `#6E93C9` | azul `#2F66B0` (4.72 — AA) | |
| **Alerta / atención** | ámbar `#E0913F` | ámbar `#8A5A1E` (4.84 — AA) | |

> Reglas: (1) el **ámbar** es para acciones; los **estados** usan verde/rojo/azul — no mezclar. (2) **Nunca depender solo del color:** el semáforo siempre lleva texto/ícono (esto es lo que permite que el verde de estado pueda ir como chip grande). (3) En **claro**, el CTA ámbar lleva **texto blanco** (el `--ink` oscuro NO contrasta sobre el relleno ámbar).

---

## 3. Tipografía
| Variable | Fuente | Uso |
|---|---|---|
| Títulos / números | **Space Grotesk** (600/700) | Encabezados, montos, números de mesa |
| Cuerpo | **Inter** (400/500/600) | Texto general, listas |
| Etiquetas mono | **IBM Plex Mono** (400/500) | Folios, datos técnicos, "CANTIDAD", horas |

**Escala mínima táctil:** cuerpo ≥ 14px; montos/totales ≥ 18px; números de mesa ≥ 17px; botones de cobro grandes.

---

## 4. Componentes base
- **Botón CTA (amber):** fondo `--amber`, texto `--bg`, radio 9–11px, alto ≥ 44px (táctil).
- **Botón fantasma:** borde `--line-strong`, texto `--ink`.
- **Tarjeta:** fondo `--surface(-2)`, borde `--line-strong`, radio 10–14px.
- **Barra de menú (estilo SR):** degradado ámbar profundo, ítems claros.
- **Toolbar de iconos:** botones cuadrados 30–34px, icono ámbar.
- **Teclado numérico (cobro):** botones grandes, ENTER en ámbar.
- **Matriz de productos:** botones con nombre + precio (ámbar) + foto opcional; favoritos resaltados.
- **Mesa (mapa):** octágono con número centrado y borde por estado (verde/rojo/azul/ámbar).
- **Chips/etiquetas:** mono, fondo `--amber-tint`, para metadatos y "mejoras".

## 5. Estados obligatorios por pantalla
Cada pantalla debe diseñarse con sus 5 estados:
- **Normal** (con datos).
- **Vacío** (ej. "no hay pedidos hoy") — con guía de qué hacer.
- **Cargando** (skeleton/spinner) — nunca pantalla congelada.
- **Error** (ej. "no se pudo cobrar") — mensaje claro + acción.
- **Sin conexión (offline)** — indicador visible de "modo offline, sincronizará al volver".

> El **indicador offline** es crítico (cumple la promesa de continuidad): una banda/ícono visible cuando no hay internet.

## 6. Que se sienta "vivo" SIN verse hecho con IA  ⚠️ crítico
> **Regla de marca:** nada de **botones brillosos, gradientes decorativos, glows ni glassmorphism** — es el look genérico de IA que ENSOULVE rechaza. Detalle completo en [Anti_Look_IA.md](Anti_Look_IA.md).

La sensación de "sistema vivo y bien hecho" viene de **craft** (oficio), no de efectos:
- **Color sólido, plano y cálido.** Botones **sólidos** (sin gradiente ni brillo); el ámbar habla por su tono. Un cambio real al presionar (no glow).
- **Profundidad por jerarquía y hairlines**, no por sombras flotantes: bordes finos intencionales, valores de superficie ligeramente distintos para separar capas. **Una sola** sombra discreta donde hay elevación real (el marco), no en cada tarjeta.
- **Textura real:** **grano (grain)** sutil para calidez tipo "papel/brasa" — eso da vida sin glow. **Solo en modo claro** (§6.1) — en oscuro se retiró el 27-jul-2026, ver la nota en esa sección antes de asumir que existe ahí.
- **Jerarquía tipográfica fuerte y variada** (tamaños/pesos deliberados) + espaciado intencional (no el mismo padding/radius en todo).
- **Movimiento con propósito:** transiciones suaves *eased* (120–180ms) que comunican intención; nada de fade-ins de plantilla ni hovers que "saltan".
- **Un solo acento por pantalla** (la acción principal en ámbar sólido); el resto, callado.

### 6.1 · El grano — receta canónica (SOLO modo claro)  *(construido en Sprint 17, 25-jul-2026; oscuro retirado 27-jul-2026 — ver nota abajo)*

Una sola utilidad `.grano` en `@layer components` de `src/app/globals.css` — **un solo lugar donde ajustarla**, mismo criterio que las 5 recetas clay. El grano vive en el **`background-image` del propio elemento** (con `background-blend-mode`), **no** en un pseudo-elemento separado — ver el porqué en la nota de abajo.

```css
.grano,
.clay-panel {
  background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.82' numOctaves='4' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='160' height='160' filter='url(%23n)' opacity='0.12'/%3E%3C/svg%3E");
  background-blend-mode: multiply;
}
/* .dark .grano, .dark .clay-panel → background-image: none (sin grano, ver nota) */
```

**Dónde va:** el fondo de la app en modo claro (contenedor raíz de `app-shell.tsx`, clase `.grano`) y los `.clay-panel` directo en el selector (así cualquier panel clay lo hereda sin agregar la clase a mano).
**Dónde NO va, nunca:** el ticket impreso (`--paper`, `recibo-termico.tsx` — el grano en papel térmico no existe y ensucia el render), los flotantes chicos (dropdowns, modales, toasts), **ni modo oscuro** (ver nota abajo).

**⚠️ Modo oscuro NO lleva grano (retirado 27-jul-2026, reportado por Abraham: "no me gusta el fondo gris").** Se probaron dos correcciones en el mismo bloque de `globals.css` — bajar `opacity` de `.3` a `.2`, y teñir el ruido de ámbar con un `feColorMatrix` a medida — y ninguna cambió la percepción: verificado con Canvas 2D que `--background`/`--card` en oscuro tienen solo 3-4 unidades de separación entre canales R/G/B (casi negro puro, contra 21 unidades en claro), y a esa luminancia tan baja el ojo ya no distingue matiz — cualquier textura de alto contraste ahí se lee como estática gris sin importar el color del ruido. No es un bug de implementación, es un límite perceptual del fondo. La textura/profundidad en oscuro la sigue dando la sombra clay de 3 capas de `.clay-panel` (§ receta clay), que no depende de percibir matiz. Si algún día se sube la calidez base de `--background`/`--card` en oscuro (cambio de paleta, no de esta receta), se puede reintentar — hasta entonces, no reintroducir `background-image` en `.dark .grano`/`.dark .clay-panel`.

**Por qué es `background-image` + `background-blend-mode` y no un `::after` con `mix-blend-mode`:** la primera versión (25-jul, mismo día) usaba un pseudo-elemento (`position:absolute` + `mix-blend-mode` + `isolation:isolate` + `z-index:-1`, para protegerlo de comerse clics y quedar detrás del contenido). Computaba bien pero **no se veía nada**: `isolation:isolate` abre un grupo de composición nuevo y transparente, el `::after` es el único contenido pintado ahí, y `multiply`/`overlay` contra un backdrop transparente no produce nada visible — confirmado en vivo por Cowork en los dos temas, subiendo la opacidad hasta 12x el valor de producción sin que apareciera textura. `background-blend-mode` evita el problema de raíz: mezcla la imagen directo contra el `background-color` REAL del elemento (`--card`/`--background`), vive en la capa de fondo por construcción (detrás de todo el contenido, sin pseudo-elemento, sin z-index, sin isolation) y no necesita `pointer-events: none` — el fondo nunca intercepta un clic. **No reintroducir el mecanismo de `::after`.**

**La intensidad se calibra con el atributo `opacity` DENTRO del SVG**, no con `opacity` de CSS en el selector (aquí no hay una capa CSS separada que bajar).

**Restricciones no negociables (modo claro, el único que lo lleva):** el contraste WCAG AA se re-verifica después de aplicarlo (§7); si un par texto/fondo cae por debajo de AA, se **baja la `opacity` dentro del SVG** — nunca se cambia el color del texto. `.12` es el valor más alto que deja a **todos** los pares texto/fondo de §7 con margen sobre 4.5 (medido con Canvas 2D real — mismo `background-blend-mode` que aplica el navegador — promediando la textura completa contra `--card`/`--background`; a la primera prueba visual, `.5`, `--amber-text` y `--destructive` sobre `--background` caían a 4.49/4.48). Si se sube la opacidad, repetir esa medición antes de darla por buena a ojo. Los clics no dependen de `pointer-events` aquí (no hay pseudo-elemento que gestionar), pero se prueban igual con clics reales.

### 6.2 · Cuándo usar mono-mayúscula  *(regla cerrada 25-jul-2026)*

La mono-mayúscula (`--font-mono` + `uppercase` + `tracking`) es un recurso de identidad fuerte. Antes del Sprint 17 estaba aplicada a *todo* lo pequeño (`TICKET`, `0 ARTÍCULOS`, `AGENTE CONECTADO`, `EXACTA: COSTO DEL MOMENTO DE LA VENTA`…) — y cuando todo grita, nada se oye.

- **Sí:** títulos de sección y datos tabulares/numéricos.
- **No:** notas al pie, aclaraciones y textos explicativos → `text-xs text-muted-foreground` en *sentence case*.
- **El *eyebrow* no repite el `h1`.** Se queda solo con lo que aporta información: el nombre del negocio (`Tienda Piloto · Comercio`).
- **Un conteo, una vez por pantalla.** Nada de la pastilla arriba y el mismo número repetido abajo.

### 6.3 · Color semántico — un color, un trabajo  *(regla cerrada 25-jul-2026)*

Los tokens ya existían desde el inicio y no se estaban usando: el ámbar hacía de acento **y** de advertencia a la vez.

| Color | Su único trabajo | Ejemplos |
|---|---|---|
| **`--amber-text`** | **Dinero.** Siempre, y solo. | Totales, saldos, valor de inventario, ganancia |
| **`--destructive`** | **Requiere acción / condición inválida** | Existencia negativa, sobregiro de límite, error de campo |
| **`--warning`** — en **pastilla**, nunca texto suelto | **Aviso que no bloquea** | "1 sin costo capturado" |
| **`--muted-foreground`** | Nota informativa neutra | "Flujo real de caja — no incluye crédito" |
| **`--success`** / **`--info`** | Estado confirmado / dato contextual | Ver §7 (el verde va como chip con etiqueta, nunca color solo) |

**Corolario de producto:** una **existencia negativa** es un error operativo real (se vendió lo que no había, o falta capturar una compra) — va en `--destructive` con ícono, en *todos* los lugares donde se muestre existencia. Antes se veía idéntica a una existencia normal.

## 7. Accesibilidad (contraste VERIFICADO con WCAG) — **en los dos temas**
Medido (no a ojo) con la fórmula de luminancia relativa WCAG, en **ambos temas**:

**Modo oscuro ("brasa"):**
- **Pasan AA** (≥4.5): texto `--ink` (16.0), `--muted` (7.0), ámbar `--amber-text` (9.87) y `--amber` (7.2), texto sobre botones ámbar (7.7), y los colores de estado verde/rojo/azul.
- **Corregido:** `--faint` pasó de `#7E7464` (4.07 — **fallaba**) a **`#968C7A`** (5.63 — **pasa AA**).
- `--amber-deep` (4.18) solo para barras/decorativo grande, **no** para texto chico.

**Modo claro (default):**
- **Pasan AA** (≥4.5): `--ink #221E18` (13.6 sobre fondo), `--muted #6B6254` (4.92 fondo / 5.42 tarjeta), `--amber-text #8A5A1E` (4.84), **texto blanco** sobre el CTA `--amber #94591A` (5.67), y estados rojo `#B23B36` (4.82) / azul `#2F66B0` (4.72) / alerta `#8A5A1E` (4.84).
- `--faint #807766` (3.77) → **solo texto grande/decorativo** (AA-grande).
- **Verde de estado `#237A3C`**: va como **chip/borde con etiqueta de texto** (AA-grande), nunca como color solo — cumple la regla de "no depender del color".
- **OJO:** sobre el relleno ámbar del CTA en claro va **texto blanco**; el `--ink` oscuro NO contrasta (2.9 — falla).

**Comunes a ambos temas:** objetivos táctiles ≥ 44×44px · no depender solo del color (el semáforo lleva texto/monto) · pensado para **personal de cualquier edad** y pantallas con reflejo (caja con sol, cocina). Hairlines de borde son suaves **a propósito** (no son texto; no aplican el umbral AA).

---

## 8. Temas claro y oscuro (selector)  *(decisión 28-jun-2026)*

**Decisión:** el sistema ofrece **modo claro y modo oscuro**, y el usuario **elige**. La elección es **por dispositivo** y el **default es claro**.

### Cómo funciona
- **Por dispositivo:** cada equipo (caja, tablet de mostrador, oficina) **recuerda su propio tema**. La caja del frente con sol fuerte puede ir en claro; la oficina de atrás, en oscuro. Es el patrón correcto para un POS donde un negocio tiene varias estaciones con luz distinta.
- **Default claro:** la primera vez, el equipo arranca en **modo claro** (encaja con el primer vertical, Comercio: tiendas de abarrotes/forrajes con mucha luz de día y reflejo). El usuario lo cambia cuando quiera.
- **Persistencia:** la preferencia se guarda **localmente en ese dispositivo** (p. ej. `localStorage`/preferencia local), **no** en la cuenta ni en el negocio. Así no "viaja" entre equipos ni cambia según quién inicie sesión.
- **Selector visible:** un control de tema (sol/luna, ícono Lucide) en un lugar estable — encabezado o configuración del equipo. Cambio **instantáneo**, sin recargar, con la transición *eased* de marca (120–180ms), sin parpadeo.
- **Futuro (opcional, no ahora):** "Seguir el sistema" (tomar claro/oscuro del SO) y override por usuario quedan como mejora posterior; hoy se construye solo claro/oscuro manual por dispositivo.

### Reglas de marca en AMBOS temas (anti-look-IA, §6)
- El cambio de tema **NO** introduce gradientes, glows ni glassmorphism en ninguno de los dos. Claro = papel cálido y plano + hairlines; oscuro = brasa. Mismo **oficio**, distinta piel.
- **Un solo acento por pantalla** (ámbar sólido) en los dos temas.
- El **grano/textura** se mantiene sutil y cálido también en claro (evita el blanco clínico de plantilla IA).
- Iconos Lucide monocromáticos que toman `currentColor` → se adaptan solos al tema.

### Implementación (para Claude Code)
- **Tokens semánticos en CSS variables** (los de §2). Se definen dos bloques: `:root` (claro, default) y `.dark` (o `[data-theme="dark"]`) que **redefine** las mismas variables. Los componentes usan **solo** la variable, nunca el hex → el tema cambia con una clase en `<html>`.
- **Tailwind** con `darkMode: 'class'`; shadcn/ui ya está pensado para este patrón (mapea `background`, `foreground`, `primary`, `muted`, `destructive`… a las variables brasa).
- **Sin flash (FOUC):** aplicar el tema guardado **antes** del primer render (script inline que lee la preferencia del dispositivo y pone la clase en `<html>`), para que no parpadee de oscuro a claro al cargar.
- **Estado del componente:** verificar **cada uno de los 5 estados** (§5) y los colores de estado en **los dos temas** — un error que se ve bien en oscuro puede lavarse en claro y al revés.
- **Impresión (`--paper`)** es constante: el ticket/menú impreso se ve igual sin importar el tema de la pantalla.

## 9. Branding por contexto
- **Pantallas internas (POS, KDS, cobro):** marca ENSOULVE Brasa.
- **Cara al cliente (menú QR/en línea, ticket, autofactura):** **marca del restaurante** (logo y colores de Lalo's), no la de ENSOULVE.

---

## 10. Layout y densidad (ancho por tipo de pantalla)  *(decisión 28-jun-2026)*

**Problema que resuelve:** un POS se usa en monitores anchos; un contenedor centrado angosto (estilo página web) desperdicia la pantalla y aprieta el trabajo. Pero estirar formularios a todo lo ancho cansa la lectura. Por eso el ancho **depende del tipo de pantalla**.

| Tipo de pantalla | Ancho | Por qué |
|---|---|---|
| **Operativa** (cobro/mostrador, inventario, listas densas, futuros KDS) | **`max-w-7xl mx-auto px-8`** (header y main) — 1280px máximo centrado con 32px de respiro lateral. | La caja necesita espacio: ticket grande + matriz de productos + teclado de cobro. No pegado al borde, pero tampoco sin tope. |
| **Formulario / lectura** (login, configuración) | **Centrado y angosto** (login ≈`max-w-sm`; configuración ≈`max-w-2xl/3xl`). | Líneas cortas se leen y se llenan mejor. |

> **Regla:** la **barra superior** usa el **mismo ancho y padding** que el contenido operativo (`max-w-7xl mx-auto px-8`), para que logo, navegación y controles queden alineados con lo de abajo. Si se cambia el ancho del main, cambiar también el header.

### Header responsive (mobile < 640px) — patrón obligatorio
**Tailwind v4 no genera responsive prefixes en este proyecto** (`lg:flex`, `sm:block`, etc. nunca llegan al bundle). El patrón correcto para comportamiento responsive es un `<style>` tag con media queries directas + clases nominadas:

```tsx
<style>{`
  @media (max-width: 639px) {
    .shell-user-info { display: none !important; }
    .shell-nav-label { display: none !important; }
    .shell-logo-text { display: none !important; }
  }
`}</style>
```

En mobile el header queda: **ícono de tienda · íconos de nav · toggle de tema · logout** — limpio, sin texto que desborde. El nombre/rol y los labels de nav se muestran solo en ≥ 640px. Aplicar este mismo patrón en cualquier componente que necesite comportamiento responsive.

### Objetivos táctiles (refuerza §7 — WCAG 2.5.5)
- **Controles operativos ≥ 44×44px.** Es un POS táctil (tablet/celular en mostrador). Los controles compactos de shadcn (`size="sm"` ≈28px, `size="icon"` ≈32px) **se quedan cortos** para dedos en hora pica → en barra superior y pantallas operativas usar **≥44px** (alto `h-11`, íconos `size-11`).
- Reservar los tamaños chicos para densidad no táctil (tablas de escritorio, metadatos).

### Densidad y legibilidad "a distancia" (§1.3)
- El texto operativo (montos, nombres de producto, totales) debe leerse **de lejos**: cuerpo ≥14px; evitar 11px para datos que el cajero necesita ver rápido (ese tamaño solo para metadatos secundarios).

---

## Documentos relacionados
[Pantallas_Clave_Mockups.html](Pantallas_Clave_Mockups.html) · [Sitemap_y_Roles_Permisos.md](Sitemap_y_Roles_Permisos.md) · [../03-tecnico/Arquitectura_Tecnica.md](../03-tecnico/Arquitectura_Tecnica.md)
