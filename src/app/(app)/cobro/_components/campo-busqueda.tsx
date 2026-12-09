"use client";
// Campo de texto de una sola línea del cobro sobre `contenteditable` en vez
// de <input> (fix 14-jul; generalizado 18-jul para cubrir TODA la pantalla,
// no solo el buscador de productos — ver "nada a medias" en CLAUDE.md).
//
// POR QUÉ NO ES UN <input>: los gestores de contraseñas se enganchan a
// CUALQUIER control de formulario de texto por heurística. Los `data-*ignore`
// que traía originalmente el buscador de productos (`data-lpignore`,
// `data-1p-ignore`, `data-bwignore`) son convenciones propias de
// 1Password/LastPass/Bitwarden/Dashlane — NO son estándar web, y
// iCloud/Apple Passwords no implementa ningún opt-out: ni esos atributos ni
// `autocomplete="off"` lo callan. Apple además sugiere autofill de CONTACTO
// (teléfono/correo), no solo contraseñas, así que un `type="tel"` como el de
// WhatsApp es blanco igual que un campo de usuario. Un elemento que no es
// control de formulario queda fuera de toda esa heurística — esto calla a
// TODOS los gestores, no solo al de Apple.
//
// Se comporta como un campo de una sola línea: Enter nunca inserta salto
// (lo maneja el padre: escaneo/submit/cobrar/elegir), el pegado entra como
// texto plano, y el placeholder es un ::before (un contenteditable no tiene
// atributo `placeholder`). Accesible como `role="searchbox"` (default) o
// `role="textbox"` (campos que no son de búsqueda, ej. teléfono) — el lector
// de pantalla lo anuncia correctamente y es 100% operable por teclado.
//
// Filtro numérico opcional (`soloNumeros`/`maxLongitud`, ej. el teléfono a 10
// dígitos): se aplica en cada `input` y corrige el DOM a mano si el texto
// tecleado se descarta completo (una letra sobre un valor que no cambia) —
// si no, el DOM se quedaría con la letra sucia porque `value` (prop) no
// habría cambiado y el efecto de sincronización de abajo no correría.

import { forwardRef, useEffect, useImperativeHandle, useLayoutEffect, useRef } from "react";
import { cn } from "@/lib/utils";

export interface CampoBusquedaHandle {
  focus: () => void;
  clear: () => void;
  // Enfoca y selecciona todo el texto: lo siguiente que se teclee (o escanee)
  // lo reemplaza en vez de pegarse al final (Sprint 21 · A, "no encontrado").
  seleccionarTodo: () => void;
  el: HTMLDivElement | null;
}

interface Props {
  value: string;
  onValueChange: (v: string) => void;
  onKeyDown?: (e: React.KeyboardEvent<HTMLDivElement>) => void;
  placeholder?: string;
  className?: string;
  autoFocus?: boolean;
  id?: string;
  role?: "searchbox" | "textbox";
  inputMode?: React.HTMLAttributes<HTMLDivElement>["inputMode"];
  // Filtro numérico (ej. teléfono): descarta todo lo que no sea dígito y
  // trunca a `maxLongitud`. No es un filtro genérico a propósito — el único
  // caso real en esta pantalla es "solo dígitos, máx N".
  soloNumeros?: boolean;
  maxLongitud?: number;
  // Dónde arranca el placeholder (el ::before de abajo, posicionado
  // absoluto — no sigue el flujo, así que su offset no lo da el padding del
  // className). Default 2.25rem: coincide con el `pl-9` que usan los dos
  // buscadores (icono a la izquierda). El teléfono no lleva icono → pásale
  // "0.75rem" para que combine con su `pl-3`.
  placeholderLeft?: string;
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
  {
    value,
    onValueChange,
    onKeyDown,
    placeholder,
    className,
    autoFocus,
    id,
    role = "searchbox",
    inputMode,
    soloNumeros,
    maxLongitud,
    placeholderLeft,
    "aria-label": ariaLabel,
  },
  ref,
) {
  const elRef = useRef<HTMLDivElement>(null);

  function aplicarFiltro(texto: string): string {
    let t = texto;
    if (soloNumeros) t = t.replace(/\D/g, "");
    if (maxLongitud != null) t = t.slice(0, maxLongitud);
    return t;
  }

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
    seleccionarTodo: () => {
      const el = elRef.current;
      if (!el) return;
      el.focus();
      const sel = window.getSelection();
      if (!sel) return;
      const rango = document.createRange();
      rango.selectNodeContents(el);
      sel.removeAllRanges();
      sel.addRange(rango);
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
             campo vacío se dibujaría después del placeholder. Offset por
             variable CSS (ver prop placeholderLeft, sin backticks a
             propósito: este bloque vive en un template literal) — un campo
             sin icono a la izquierda (ej. teléfono) necesita otro arranque. */
          position: absolute;
          left: var(--campo-placeholder-left, 2.25rem);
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
        id={id}
        role={role}
        aria-label={ariaLabel ?? "Buscar o escanear producto"}
        aria-multiline="false"
        tabIndex={0}
        inputMode={inputMode}
        spellCheck={false}
        autoCorrect="off"
        autoCapitalize="off"
        data-vacio={vacio}
        data-placeholder={placeholder}
        style={placeholderLeft ? ({ "--campo-placeholder-left": placeholderLeft } as React.CSSProperties) : undefined}
        onInput={(e) => {
          const el = e.currentTarget;
          const crudo = textoPlano(el);
          const filtrado = aplicarFiltro(crudo);
          if (filtrado !== crudo) {
            // El texto tecleado se descartó completo (ej. una letra sobre un
            // campo `soloNumeros`) — si además `filtrado` coincide con el
            // `value` actual, el padre ni siquiera dispara un re-render (el
            // estado no cambia), así que el DOM se queda con la letra sucia
            // si no se corrige aquí mismo.
            el.textContent = filtrado;
            caretAlFinal(el);
          }
          onValueChange(filtrado);
        }}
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
