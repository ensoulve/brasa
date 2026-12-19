import { requireSesion } from "@/lib/auth/dal";
import { EstablecerPinClient } from "./_components/establecer-pin-client";
import { CambiarContrasenaClient } from "./_components/cambiar-contrasena-client";

// Configurar el PIN local (Sprint 20 · Parte A1). Cualquier sesión real
// (cajero o dueño-admin) puede hacerlo — no requiere un rol concreto: incluso
// un dueño-admin puede querer un PIN de emergencia, que siempre queda
// limitado a operar como cajero (ver src/lib/offline/pin.ts). Estar en esta
// pantalla YA implica sesión real con red (requireSesion() es del servidor),
// que es justo la única condición bajo la que se puede establecer un PIN
// (§5.1 de la arquitectura: "el PIN se establece SOLO con internet").
// Desde el 9-dic-2026 también es donde cada quien cambia su contraseña
// ("Tu acceso": cómo entro con internet y cómo entro sin él).
export default async function PinPage() {
  const sesion = await requireSesion();
  return (
    <div className="flex flex-col gap-5">
      <div>
        <p className="etiqueta text-xs text-muted-foreground">{sesion.nombre}</p>
        <h1 className="font-heading text-2xl font-semibold tracking-tight">Tu acceso</h1>
      </div>
      <style>{`
        @media (min-width: 768px) {
          .acceso-grid { flex-direction: row; align-items: flex-start; }
        }
      `}</style>
      <div className="acceso-grid flex flex-col gap-5">
        <CambiarContrasenaClient />
        <EstablecerPinClient usuarioId={sesion.id} nombre={sesion.nombre} />
      </div>
    </div>
  );
}
