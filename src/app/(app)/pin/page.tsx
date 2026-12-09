import { requireSesion } from "@/lib/auth/dal";
import { EstablecerPinClient } from "./_components/establecer-pin-client";

// Configurar el PIN local (Sprint 20 · Parte A1). Cualquier sesión real
// (cajero o dueño-admin) puede hacerlo — no requiere un rol concreto: incluso
// un dueño-admin puede querer un PIN de emergencia, que siempre queda
// limitado a operar como cajero (ver src/lib/offline/pin.ts). Estar en esta
// pantalla YA implica sesión real con red (requireSesion() es del servidor),
// que es justo la única condición bajo la que se puede establecer un PIN
// (§5.1 de la arquitectura: "el PIN se establece SOLO con internet").
export default async function PinPage() {
  const sesion = await requireSesion();
  return (
    <div className="flex flex-1 items-center justify-center py-8">
      <EstablecerPinClient usuarioId={sesion.id} nombre={sesion.nombre} />
    </div>
  );
}
