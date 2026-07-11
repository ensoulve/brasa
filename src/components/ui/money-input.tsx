"use client";
// Input de dinero con prefijo "$" — mismo patrón exacto (marcado, tamaño,
// foco automático, Enter dispara la acción del paso) repetido en /cobro
// (recibido) y /turno (fondo inicial, efectivo contado): un solo campo de
// monto grande con foco inmediato al entrar al paso. NO cubre el precio
// inline de /catalogo ni el ajuste en lote — esos son más chicos, sin foco
// automático y viven en un contexto distinto (celda de tabla / barra de
// selección en lote), forzarlos aquí les cambiaría tamaño/comportamiento.

import { Input } from "@/components/ui/input";

interface MoneyInputProps {
  id: string;
  value: string;
  onChange: (value: string) => void;
  onEnter?: () => void;
}

export function MoneyInput({ id, value, onChange, onEnter }: MoneyInputProps) {
  return (
    <div className="relative">
      <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground">$</span>
      <Input
        id={id}
        type="text"
        inputMode="decimal"
        autoFocus
        placeholder="0.00"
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
