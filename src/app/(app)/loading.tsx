// Skeleton de ruta del grupo (app) — cubre las 9 pantallas operativas de una
// sola vez (mismo mecanismo de Next.js que ya usa error.tsx en este nivel).
// Antes de este archivo, navegar a una pantalla con datos lentos (Supabase
// caído/lento) dejaba la pantalla anterior "congelada" hasta que el Server
// Component terminaba de cargar — viola §5 Sistema_de_Diseno ("Cargando:
// nunca pantalla congelada"). Plano, sin clay: el estado Cargando es
// operación, no deleite (ver Sprint_15_Rediseno_Claymorphism.md §0.2).
import { Loader2 } from "lucide-react";

export default function Loading() {
  return (
    <div className="flex min-h-[60dvh] items-center justify-center" role="status" aria-label="Cargando">
      <Loader2 className="size-6 animate-spin text-muted-foreground" />
    </div>
  );
}
