"use client";
// Buscador del cobro sobre `contenteditable` en vez de <input> (fix 14-jul).
//
// POR QUÉ NO ES UN <input>: los gestores de contraseñas se enganchan a
// CUALQUIER control de formulario de texto por heurística. Los `data-*ignore`
// que traía este campo (`data-lpignore`, `data-1p-ignore`, `data-bwignore`)
// son convenciones propias de 1Password/LastPass/Bitwarden/Dashlane — NO son
// estándar web, y iCloud/Apple Passwords no implementa ningún opt-out: ni
// esos atributos ni `autocomplete="off"` lo callan, así que su popover salía
// encima del buscador cada vez que el cajero enfocaba el campo. Un elemento
// que no es control de formulario queda fuera de esa heurística, así que
// esto calla a TODOS los gestores, no solo al de Apple.
//
// Se comporta como un buscador de una sola línea: Enter nunca inserta salto
// (lo maneja el padre: escaneo/submit/cobrar), el pegado entra como texto
// plano, y el placeholder es un ::before (un contenteditable no tiene
// atributo `placeholder`). Accesible como `role="searchbox"` — el lector de
// pantalla lo anuncia como campo de búsqueda y es 100% operable por teclado.

import { forwardRef, useEffect, useImperativeHandle, useLayoutEffect, useRef } from "react";
import { cn } from "@/lib/utils";

export interface CampoBusquedaHandle {
  focus: () => void;
  clear: () => void;
  el: HTMLDivElement | null;
}

interface Props {
  value: string;
  onValueChange: (v: string) => void;
  onKeyDown?: (e: React.KeyboardEvent<HTMLDivElement>) => void;
  placeholder?: string;
  className?: string;
  autoFocus?: boolean;
  "aria-label"?: string;
}

// El texto que sale del DOM: sin saltos de línea, pase lo que pase. Enter ya
// está bloqueado y el pegado se limpia, pero un <br> suelto (arrastrar texto,
// autocorrector del sistema) no debe convertirse en un "código" con \n que
// luego no matchea ningún producto.
function textoPlano(el: HTMLElement): string {
  return (el.textContent ?? "").replace(/\r?\n/g, "");
}

function caretAlFinal(el: HTMLElement) {
  const sel = window.getSelection();
  if (!sel) return;
  const rango = document.createRange();
  rango.selectNodeContents(el);
  rango.collapse(false);
  sel.removeAllRanges();
  sel.addRange(rango);
}

export const CampoBusqueda = forwardRef<CampoBusquedaHandle, Props>(function CampoBusqueda(
  { value, onValueChange, onKeyDown, placeholder, className, autoFocus, "aria-label": ariaLabel },
  ref,
) {
  const elRef = useRef<HTMLDivElement>(null);

  useImperativeHandle(ref, () => ({
    focus: () => elRef.current?.focus(),
    // Limpia el DOM. El camino normal para vaciar el campo es que el padre
    // ponga `value` en "" (el efecto de abajo lo refleja solo); esto existe
    // para el contrato imperativo y es idempotente con aquél.
    clear: () => {
      const el = elRef.current;
      if (!el) return;
      el.textContent = "";
      if (document.activeElement === el) caretAlFinal(el);
    },
    get el() {
      return elRef.current;
    },
  }));

  // Semi-controlado. Mientras el cajero teclea, el DOM y `value` ya coinciden
  // (el evento `input` sube el texto y el padre lo devuelve idéntico), así
  // que esto es un no-op y el caret NUNCA brinca. Solo actúa cuando el valor
  // cambia desde afuera — p. ej. `setQuery("")` tras agregar un producto.
  useLayoutEffect(() => {
    const el = elRef.current;
    if (!el) return;
    if (textoPlano(el) === value) return;
    el.textContent = value;
    if (document.activeElement === el) caretAlFinal(el);
  }, [value]);

  // `autoFocus` no es un atributo válido en un <div>: se aplica a mano.
  useEffect(() => {
    if (autoFocus) elRef.current?.focus();
  }, [autoFocus]);

  function handleKeyDown(e: React.KeyboardEvent<HTMLDivElement>) {
    // Una sola línea: Enter jamás inserta un salto. Quién decide qué HACE el
    // Enter (agregar el resaltado / cobrar con el buscador vacío) sigue
    // siendo el padre — este componente solo impide que el navegador meta un
    // <br>/<div> en el contenteditable.
    if (e.key === "Enter") e.preventDefault();
    onKeyDown?.(e);
  }

  function handlePaste(e: React.ClipboardEvent<HTMLDivElement>) {
    e.preventDefault();
    const texto = e.clipboardData.getData("text/plain").replace(/\r?\n/g, " ").trim();
    if (!texto) return;
    // execCommand está deprecado pero sigue siendo la única forma de insertar
    // texto en el caret conservando el deshacer nativo; si el navegador ya no
    // lo soporta, se cae a concatenar al final (peor UX, nunca pierde datos).
    const ok = document.execCommand("insertText", false, texto);
    if (!ok) onValueChange(value + texto);
  }

  const vacio = value.length === 0;

  return (
    <>
      <style>{`
        .campo-busqueda {
          /* 42px de línea + 2px de borde = 44px (h-11), texto centrado en
             vertical sin usar flex (un contenteditable vacío dentro de un
             contenedor flex puede colapsar el caret en algunos navegadores). */
          line-height: 2.625rem;
          white-space: nowrap;
          /* Una sola línea, pero un código largo debe poder desplazarse para
             que el caret no se salga de vista. Barra oculta: en un campo de
             44px se ve mal y el cajero nunca la usa. */
          overflow-x: auto;
          overflow-y: hidden;
          scrollbar-width: none;
          /* CLAVE (regresión encontrada al verificar en navegador): un input
             NO crece con su contenido; un div SÍ. Sin esto, un código largo
             ensanchaba el campo hasta el largo del texto y el desborde subía
             por toda la cadena de ancestros hasta romper el layout de la
             página — la tarjeta del ticket es un grid item con min-width auto,
             así que se niega a encogerse bajo el min-content de su contenido.
             width 0 deja la contribución de min-content en cero (el ancestro ya
             puede encogerse) y min-width 100% devuelve el ancho real del
             contenedor. Eso sirve en TODO el browserslist del proyecto,
             incluido Safari 15.4; contain inline-size hace lo mismo de forma
             más directa pero pide Safari 16+, así que va como refuerzo, no
             como única defensa.
             (Ojo: nada de backticks en estos comentarios — este bloque vive
             dentro de un template literal y un backtick lo cerraría.) */
          width: 0;
          min-width: 100%;
          contain: inline-size;
        }
        .campo-busqueda::-webkit-scrollbar { display: none; }
        .campo-busqueda[data-vacio="true"]::before {
          content: attr(data-placeholder);
          /* Absoluto para que NO ocupe flujo: si fuera inline, el caret del
             campo vacío se dibujaría después del placeholder. */
          position: absolute;
          left: 2.25rem;
          right: 0.625rem;
          top: 0;
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
          color: var(--muted-foreground);
          pointer-events: none;
        }
      `}</style>

      <div
        ref={elRef}
        // `contentEditable={true}` (no "plaintext-only"): Firefox ESR 115
        // — la PC de la tienda del piloto, ver browserslist en package.json —
        // deja el campo NO EDITABLE con "plaintext-only" (soporte parcial de
        // esa variante). El texto plano ya está garantizado por otro lado: el
        // preventDefault de Enter bloquea el único salto de línea posible, y
        // handlePaste limpia cualquier formato del portapapeles — así que
        // "true" queda igual de limpio sin depender de esa variante.
        contentEditable={true}
        suppressContentEditableWarning
        role="searchbox"
        aria-label={ariaLabel ?? "Buscar o escanear producto"}
        aria-multiline="false"
        tabIndex={0}
        spellCheck={false}
        autoCorrect="off"
        autoCapitalize="off"
        data-vacio={vacio}
        data-placeholder={placeholder}
        onInput={(e) => onValueChange(textoPlano(e.currentTarget))}
        onKeyDown={handleKeyDown}
        onPaste={handlePaste}
        // Arrastrar texto al campo puede inyectar nodos con formato; el
        // buscador no necesita drop.
        onDrop={(e) => e.preventDefault()}
        className={cn(
          // El ancho lo fija .campo-busqueda (width:0 + min-width:100%), no
          // `w-full`/`min-w-0`: dos reglas de la misma especificidad compitiendo
          // por el mismo par de propiedades es una carrera de orden de hoja.
          "campo-busqueda relative rounded-lg border border-input bg-transparent py-0 pr-2.5 pl-9 text-base transition-colors outline-none",
          "focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50",
          "dark:bg-input/30",
          className,
        )}
      />
    </>
  );
});
