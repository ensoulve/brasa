"use client";
// Input de dinero con prefijo "$" — mismo patrón exacto (marcado, tamaño,
// foco automático, Enter dispara la acción del paso) repetido en /cobro
// (recibido) y /turno (fondo inicial, efectivo contado): un solo campo de
// monto grande con foco inmediato al entrar al paso. NO cubre el precio
// inline de /catalogo ni el ajuste en lote — esos son más chicos, sin foco
// automático y viven en un contexto distinto (celda de tabla / barra de
// selección en lote), forzarlos aquí les cambiaría tamaño/comportamiento.
//
// Decisión consciente (fix del buscador de /cobro, 18-jul): se deja como
// <input> — el heurístico de Apple Passwords apunta a campos de identidad/
// contacto (usuario, contraseña, teléfono, correo), no a un monto genérico, y
// no hay evidencia de que un campo de dinero dispare el popover. Es además un
// componente compartido (/cobro Y /turno) — convertirlo a contenteditable
// sin evidencia concreta del problema sería sobre-ingeniería. Si Abraham ve el
// popover aparecer en cualquiera de sus usos, se aplica el mismo patrón de
// CampoBusqueda (src/app/(app)/cobro/_components/campo-busqueda.tsx) aquí.

import { Input } from "@/components/ui/input";

interface MoneyInputProps {
  id: string;
  value: string;
  onChange: (value: string) => void;
  onEnter?: () => void;
  // Opcionales (Sprint 21 · C, pago mixto): varias filas de monto en la misma
  // pantalla no pueden pedir todas el foco, y la fila vacía muestra lo que
  // falta como pista.
  placeholder?: string;
  autoFocus?: boolean;
  "aria-label"?: string;
}

export function MoneyInput({ id, value, onChange, onEnter, placeholder = "0.00", autoFocus = true, "aria-label": ariaLabel }: MoneyInputProps) {
  return (
    <div className="relative">
      <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground">$</span>
      <Input
        id={id}
        type="text"
        inputMode="decimal"
        autoFocus={autoFocus}
        placeholder={placeholder}
        aria-label={ariaLabel}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") onEnter?.();
        }}
        // Selecciona todo al enfocar: cuando el valor ya viene precargado
        // (ej. "recibido" en /cobro arranca en el monto exacto), un solo
        // tecleo reemplaza el default en vez de agregarse a él. Con el
        // campo vacío (fondo/conteo en /turno) no cambia nada.
        onFocus={(e) => e.target.select()}
        className="h-12 pl-7 font-mono text-base"
      />
    </div>
  );
}
