import { cn } from "@/lib/utils";

// Marca de brasa (rediseño 18-dic-2026): un solo dibujo para el menú lateral,
// el inicio de sesión y el alta. Usa --foreground/--muted-foreground, así
// que dentro de `.shell-oscuro` toma solo los colores del menú.

/** Cuadro con la "b": el logo cuando no cabe la palabra (menú compacto) o junto a ella. */
export function LogoBrasa({ className }: { className?: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        "font-heading flex size-9 shrink-0 items-center justify-center rounded-lg bg-[var(--sidebar-primary)] text-base leading-none font-bold text-[var(--sidebar-primary-foreground)]",
        className,
      )}
    >
      b
    </span>
  );
}

/** Palabra "brasa" con "ENSOULVE" chico al lado. */
export function Marca({ grande = false, className }: { grande?: boolean; className?: string }) {
  return (
    <span className={cn("flex min-w-0 items-baseline gap-1.5", className)}>
      <span
        className={cn(
          "font-heading leading-none font-bold tracking-tight text-foreground",
          grande ? "text-[28px]" : "text-[19px]",
        )}
      >
        brasa
      </span>
      <span className="shell-solo-completo text-[10px] leading-none font-semibold tracking-[0.14em] text-muted-foreground">
        ENSOULVE
      </span>
    </span>
  );
}
