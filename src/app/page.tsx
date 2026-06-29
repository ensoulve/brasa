import { redirect } from "next/navigation";

// La raíz manda a la pantalla principal. El proxy redirige a /login si no hay
// sesión; si la hay, la pantalla principal del vertical Comercio es el cobro.
export default function Home() {
  redirect("/cobro");
}
