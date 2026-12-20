# ENSOULVE Brasa — Sistema de Diseño (UI Kit)

*Cierra la brecha I6. Fecha: 25 de junio de 2026 · actualizado 28-jun-2026 (modo claro/oscuro, §2 y §8) · **18-dic-2026: rediseño con menú lateral y superficies planas** (§1, §3, §6, §10; ver [ESTADO](../_meta/ESTADO_DEL_PROYECTO.md)).*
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
1. **Propio, no copia:** *(decisión de Abraham, 18-dic-2026: "ya estoy harto de querer copiar Soft Restaurant, no somos ellos")* — se conserva lo que el cajero ya sabe hacer (escanear, Enter, teclas universales), pero el **layout es de brasa**: menú lateral, superficies planas, jerarquía por tipografía. Soft Restaurant y Eleventa son referencia de **qué** necesita el negocio, no de **cómo** se ve.
2. **Táctil primero:** botones grandes, pensados para dedos en tablet/celular en hora pica.
3. **Legible a distancia:** la cocina y la caja se ven de lejos; contraste alto, números grandes.
4. **Rápido:** lo más usado (cobrar, enviar comanda) a un toque, sin menús escondidos.
5. **Estados claros:** todo elemento tiene estado normal / activo / cargando / error / vacío.

---

## 2. Color (tokens) — **dos temas: oscuro y claro**

> **El sistema tiene modo claro y modo oscuro** (ver §9 para el selector y la mecánica). Los tokens son **semánticos**: un mismo nombre (`--bg`, `--ink`, `--amber`…) resuelve a un valor distinto según el tema. **Nunca se usa un hex directo** en los componentes: siempre el token, para que el cambio de tema sea automático. La paleta clara se construyó con la **misma calidez "brasa"** (papel cálido, no blanco frío) y con **contraste WCAG AA verificado** (ver §7), no a ojo.

| Token (semántico) | Oscuro ("brasa") | Claro (default) | Uso |
|---|---|---|---|
| `--bg` | `#141210` | `#F3EFE7` | Fondo principal (lienzo cálido; claro era `#EFE8DA` hasta el 18-dic-2026) |
| `--surface` | `#1C1916` | `#FBF9F5` | Tarjetas / superficies (claro era `#F8F3E9`) |
| `--sidebar` | `#0E0C0A` | `#FBF9F5` | **Menú lateral: sigue al tema** (19-dic-2026; del 18 al 19-dic fue oscuro en los dos y Abraham pidió que en claro sea claro). Oscuro: un escalón más oscuro que el fondo, texto `#ECE6DA` (15.7:1), secundario `#A39888` (6.9:1), activo `#E0A458` (8.9:1). Claro: superficie de tarjeta + hairline, texto `#221E18` (15.8:1), secundario `#6B6254` (5.7:1), activo `#94591A` (5.4:1); fondo del activo/hover `#ECE4D5` |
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
| **Libre / éxito** | verde `#6FB07A` | verde `#1F7037` (era `#237A3C`: 4.2 sobre `--accent`) | en claro va como chip/borde **con etiqueta de texto** |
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
| Etiquetas (`.etiqueta`) | **Inter** con cifras tabulares | Rótulos chicos, folios, horas, conteos. *Desde el 18-dic-2026 ya no es IBM Plex Mono en mayúsculas* (§6.2) |
| Captura de cifras | **IBM Plex Mono** (`font-mono`) | Solo campos donde se teclea dinero o cantidades (MoneyInput, producto libre) |

**Escala mínima táctil:** cuerpo ≥ 14px; montos/totales ≥ 18px; números de mesa ≥ 17px; botones de cobro grandes.

---

## 4. Componentes base
- **Botón CTA (amber):** fondo `--amber`, texto `--bg`, radio 9–11px, alto ≥ 44px (táctil).
- **Botón fantasma:** borde `--line-strong`, texto `--ink`.
- **Tarjeta:** fondo `--surface(-2)`, borde `--line-strong`, radio 10–14px.
- **Menú lateral (18-dic-2026):** superficie `--sidebar` (clara en claro, más oscura que el fondo en oscuro), grupos "Operación" (todos) y "Negocio" (solo dueño) a la vista, sin submenús. Activo = fondo `--sidebar-accent` + barra ámbar de 3 px al borde. Ver §10.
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
- **Sin textura ni relieve** (18-dic-2026, §6.1): el grano de papel y el claymorphism se retiraron. El carácter lo dan el menú lateral, la tipografía y el ámbar usado una sola vez por pantalla.
- **Jerarquía tipográfica fuerte y variada** (tamaños/pesos deliberados) + espaciado intencional (no el mismo padding/radius en todo).
- **Movimiento con propósito:** transiciones suaves *eased* (120–180ms) que comunican intención; nada de fade-ins de plantilla ni hovers que "saltan".
- **Un solo acento por pantalla** (la acción principal en ámbar sólido); el resto, callado.

### 6.1 · Superficies planas — receta vigente  *(18-dic-2026; reemplaza el grano del Sprint 17 y el claymorphism de los Sprints 15-16)*

Abraham pidió el rediseño ("está feo el actual… no IA"). La revisión del 9-dic-2026 ya había marcado que el relieve chocaba con la regla de [Anti_Look_IA.md](Anti_Look_IA.md). Se retiró todo efecto de volumen y textura; quedan cuatro clases en `src/app/globals.css` (`@layer components`):

| Clase | Qué es | Receta |
|---|---|---|
| `.superficie` | Panel / tarjeta (antes `.clay-panel`) | `bg-card` + línea de 1 px (`box-shadow: 0 0 0 1px var(--border)`) |
| `.superficie-bloque` | Bloque dentro de un panel: total, línea de compra (antes `.clay-renglon`) | misma línea |
| `.renglon-lista` | Renglón de lista: ticket, clientes, catálogo (antes `.clay-renglon-discreto`) | sin caja; solo la división de abajo. `.renglon-resaltado` = anillo `--success` de 2 px |
| `.insignia` | Ícono de cabecera en login/PIN y estado vacío | cuadro con línea |

El botón principal es ámbar **sólido**, sin sombra (`.clay-cta` desapareció). La línea va con `box-shadow` y no con `border` a propósito: no ocupa espacio de caja, así el cambio no movió ningún pixel (el renglón del ticket sigue midiendo 56 px). Las ventanas flotantes (diálogos, menús) sí conservan su sombra: ahí hay elevación real.

**Revisión de UI/UX del 18-dic-2026 (mismo PR), reglas que salieron de ahí:**
- **Títulos de sección** (el nombre de una tarjeta: "Turno actual", "Equipo", "Movimientos de caja") van en `text-sm font-semibold` color de texto normal. Los rótulos de un dato ("Total", "Vendido hoy") y los subtítulos dentro de una tarjeta ("Pagos por forma") sí van en `text-xs text-muted-foreground`.
- **Listas:** los renglones viven dentro de UN panel `.superficie`, sin espacio entre ellos; la división la da `.renglon-lista` y el último no la lleva. Nada de renglones sueltos como tarjetas.
- **Foco:** línea sólida, nunca halo translúcido. Campos: borde + `ring-1` del color `--ring`. Botones: `ring-2` con `ring-offset-2` (se ve también sobre el botón ámbar).
- **Un ámbar por pantalla:** los botones de apoyo junto a un CTA (buscar en cobro, "Enviar" por WhatsApp) van en `variant="outline"`.
- **Selección en botones de filtro** (Hoy / Ayer…, Turno abierto / Todas hoy): `bg-accent` + `font-medium` y `aria-pressed`.
- **Textos para personas, no claves:** nada de claves de base en pantalla (`cobro_mostrador`, `America/Mazatlan`, "cola offline"): se traducen ("Cobro de mostrador", "Hora de Mazatlan", "ventas guardadas sin internet").
- **Marca:** `src/components/marca.tsx` (`LogoBrasa` + `Marca`) es el único dibujo del logo: menú lateral, barra del celular, inicio de sesión y alta.

**No reintroducir** sombras de relieve, insets ni el grano sin una decisión nueva de Abraham. La historia de esas recetas queda en [Rediseno_Claymorphism_Spec.md](Rediseno_Claymorphism_Spec.md) (marcado como reemplazado) y en el git log.

### 6.2 · Etiquetas chicas  *(18-dic-2026; reemplaza la regla de mono-mayúscula del 25-jul-2026)*

La revisión del 9-dic-2026 encontró que tanto texto de máquina en mayúsculas (`0 ARTÍCULOS`, `IMPRESIÓN POR NAVEGADOR`, `↑↓ RENGLÓN`) se veía técnico y le costaba leerlo a una persona mayor. Ahora:

- **`.etiqueta`** (antes `.mono`): Inter, en el uso de mayúsculas del propio texto (*sentence case*), cifras tabulares. Mínimo **12 px** (`text-xs`); el 11 px salió de la app.
- La jerarquía la dan el tamaño, el peso y el color (`text-muted-foreground`), no las mayúsculas.
- **Sin *eyebrow* con el nombre del negocio** arriba de cada título: el negocio y la caja ya están en el menú lateral. El `h1` va solo. En `/cobro` el `h1` es `sr-only` para darle ese alto al panel de pago.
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
- **Verde de estado `#1F7037`** (era `#237A3C`, 18-dic-2026): va como **chip/borde con etiqueta de texto** (AA-grande), nunca como color solo — cumple la regla de "no depender del color".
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
- El cambio de tema **NO** introduce gradientes, glows ni glassmorphism en ninguno de los dos. Claro = papel cálido y plano + hairlines; oscuro = brasa. Mismo **oficio**, distinta piel. El **menú lateral sigue al tema** (claro en claro, oscuro en oscuro; 19-dic-2026).
- **Un solo acento por pantalla** (ámbar sólido) en los dos temas.
- Las superficies claras son blanco **cálido** (`#FBF9F5`), nunca `#FFF` puro (evita el blanco clínico de plantilla IA).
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

## 10. Layout: menú lateral + contenido  *(18-dic-2026; reemplaza la barra superior del 28-jun-2026)*

`src/components/app-shell.tsx`. El menú vive a la izquierda y el contenido ocupa el resto (`max-w-[1440px]`, `px-8 py-6`; `p-4` en celular).

| Ancho de ventana | Menú |
|---|---|
| **≥ 1200 px** | Completo, 248 px: marca, negocio y caja, grupos con nombres, persona y acciones abajo. Un botón lo compacta a 72 px (solo íconos); la preferencia se guarda por dispositivo (`src/lib/preferencias/menu-compacto.ts`). |
| **640–1199 px** (tablet, laptop chica) | Siempre compacto (72 px), para dejarle el ancho al cobro. |
| **< 640 px** (celular) | Sin menú lateral: barra de 56 px con los colores del menú con "Menú" (abre el mismo menú como panel deslizable, Base UI `Dialog`: atrapa el foco, Esc cierra) y el indicador de sincronización. |

- **Tokens dentro del menú:** `.shell-menu` reasigna `--foreground`, `--muted`, `--border`, `--primary`, `--ring`… a los `--sidebar-*`, así los botones `ghost`, el indicador de sincronización y el foco se pintan con los colores del menú sin variantes nuevas. Los menús desplegables salen en un portal y conservan el tema normal.
- **Teclado:** un solo Tab-stop en el menú (el de la sección activa); ↑/↓/Inicio/Fin se mueven entre secciones. Sin F-keys.
- **Tablas que dependen del ancho:** usa **container queries** sobre el contenedor de la tabla, no media queries de la ventana (con el menú, la ventana ya no dice cuánto cabe). Ejemplo: `.cat-table-wrap` en `catalogo-client.tsx`.

### Responsive — patrón obligatorio
**Tailwind v4 no genera responsive prefixes en este proyecto** (`lg:flex`, `sm:block`, etc. nunca llegan al bundle). El patrón correcto es un `<style>` tag con media queries directas + clases nominadas (ver `CSS_SHELL` en `app-shell.tsx`):

```tsx
<style>{`
  @media (max-width: 1199px) {
    .shell-lateral { width: 72px; }
    .shell-lateral .shell-solo-completo { display: none !important; }
  }
  @media (max-width: 639px) {
    .shell-lateral { display: none; }
    .shell-barra-movil { display: flex; }
  }
`}</style>
```

### Objetivos táctiles (refuerza §7 — WCAG 2.5.5)
- **Controles operativos ≥ 44×44px.** Es un POS táctil (tablet/celular en mostrador). Los controles compactos de shadcn (`size="sm"` ≈28px, `size="icon"` ≈32px) **se quedan cortos** para dedos en hora pica → en barra superior y pantallas operativas usar **≥44px** (alto `h-11`, íconos `size-11`).
- Reservar los tamaños chicos para densidad no táctil (tablas de escritorio, metadatos).

### Densidad y legibilidad "a distancia" (§1.3)
- El texto operativo (montos, nombres de producto, totales) debe leerse **de lejos**: cuerpo ≥14px; evitar 11px para datos que el cajero necesita ver rápido (ese tamaño solo para metadatos secundarios).

---

## Documentos relacionados
[Pantallas_Clave_Mockups.html](Pantallas_Clave_Mockups.html) · [Sitemap_y_Roles_Permisos.md](Sitemap_y_Roles_Permisos.md) · [../03-tecnico/Arquitectura_Tecnica.md](../03-tecnico/Arquitectura_Tecnica.md)
