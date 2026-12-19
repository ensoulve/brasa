// Pastilla mono pequeña para mostrar la tecla de un atajo junto a su acción
// (botones, links de navegación). Plana — sin glow/gradiente, anti-look-IA —
// y con contraste AA (bg-muted + text-muted-foreground, ver AGENTS.md).
export function KeyHint({ children }: { children: string }) {
  return (
    <span className="etiqueta shrink-0 rounded-sm border border-border/70 bg-muted px-1.5 py-0.5 text-xs leading-none text-muted-foreground">
      {children}
    </span>
  );
}
