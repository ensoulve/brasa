# ENSOULVE Brasa — Crítica de Diseño (pantallas clave)

*Hecha con la skill `design:design-critique`. Fecha: 25 de junio de 2026.*
**Sobre:** los 6 mockups de [Pantallas_Clave_Mockups.html](Pantallas_Clave_Mockups.html). **Etapa:** refinamiento. **Objetivo:** que se vea cuidado y con carácter para enamorar a Lalo's y que sea usable en una caja/cocina real.

> Esto es la **lista de pendientes de diseño** para cuando Claude Code construya las pantallas reales. No todo se arregla en el mockup estático; varias son decisiones que se aplican al construir.

---

## Impresión general
La dirección visual (paleta brasa + layout familiar de SR + profundidad nueva) **funciona y se ve distintiva**. La mayor oportunidad: **afinar la jerarquía** — hoy el ámbar se usa en demasiados elementos a la vez, lo que diluye cuál es LA acción principal de cada pantalla.

## Usabilidad
| Hallazgo | Severidad | Recomendación |
|---|---|---|
| Botones de barra (iconos) y barra de menú estilo Windows son **chicos para táctil** (~30px) | 🟡 Moderado | Subir objetivos táctiles a ≥44px en lo que se toca en operación |
| La **barra de menú "Archivo/Ventas/…"** (copia literal de SR) es ruido visual y no es táctil | 🟡 Moderado | Reemplazar por una **barra de app limpia** (logo + contexto de pantalla + turno/estado). La familiaridad está en el **flujo**, no en copiar un menú de Windows |
| Metadatos en gris muy chico ("hace 1 min", "última orden") | 🟢 Menor | Ya se mejoró el contraste; mantener ≥12px |
| En cobro, 3 columnas densas | 🟢 Menor | En táctil, priorizar teclado + total + botón; la cuenta puede colapsarse |

## Jerarquía visual
- **Qué jala el ojo primero:** el ámbar — pero está en encabezados, seleccionados Y botones a la vez. **Debería jalar primero la acción principal** (Cobrar, Enviar comanda).
- **Flujo de lectura:** correcto (izquierda cuenta → derecha acciones/productos), familiar a SR.
- **Énfasis:** los **montos** bien resaltados. El problema es el exceso de ámbar compitiendo.

## Consistencia
| Elemento | Issue | Recomendación |
|---|---|---|
| Uso del ámbar | Se usa para CTA, encabezado, seleccionado y acentos a la vez | **Un acento primario por pantalla:** ámbar fuerte solo para la acción principal; encabezados/seleccionados en **tinte** (ámbar suave) o borde |
| Iconos | Ya unificados (línea, Lucide) | Mantener set Lucide al construir |
| Tipografía | Consistente (Space Grotesk/Inter/Mono) | OK |

## Accesibilidad (verificada)
- **Contraste:** pasa AA tras corregir `--faint` (#968C7A). Ámbar de marca y texto principal, muy por encima del mínimo.
- **Objetivos táctiles:** varios por debajo de 44px → subir.
- **Legibilidad:** buena; cuidar tamaños ≥12px y números grandes para lectura a distancia (cocina).
- **No solo color:** el semáforo de mesas lleva texto/monto además del color. ✓

## Lo que funciona bien
- **Layout familiar de Soft Restaurant** — el activo estratégico (cero curva de aprendizaje).
- **Paleta brasa** cálida y distintiva; con la profundidad nueva se siente sólida y con oficio.
- **Pantalla de IA de voz** — un diferenciador visual fuerte para el pitch.
- **Mapa de mesas** con octágonos + glow por estado — claro y a distancia.

## Recomendaciones prioritarias
1. **Disciplina de un acento** — reservar el ámbar **sólido** (sin gradiente ni glow) **solo** para la acción principal de cada pantalla; bajar encabezados/seleccionados a tinte suave. Esto se ve más cuidado y sube la claridad de un golpe.
2. **Reemplazar la barra de menú Windows** por una barra de app moderna (logo + contexto + turno/estado). Mantener la familiaridad en el **flujo**, no en el cromo de Windows.
3. **Objetivos táctiles ≥44px** en todo lo que se opera con el dedo en hora pico.

---

## Documentos relacionados
[Pantallas_Clave_Mockups.html](Pantallas_Clave_Mockups.html) · [Sistema_de_Diseno.md](Sistema_de_Diseno.md) · [Sitemap_y_Roles_Permisos.md](Sitemap_y_Roles_Permisos.md)
