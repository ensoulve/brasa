import { requireSesion } from "@/lib/auth/dal";
import { AppShell } from "@/components/app-shell";

// Layout protegido: exige sesión (defensa en profundidad junto al proxy y los
// chequeos por página) y monta el shell con la sesión del usuario.
export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const sesion = await requireSesion();
  return <AppShell sesion={sesion}>{children}</AppShell>;
}
