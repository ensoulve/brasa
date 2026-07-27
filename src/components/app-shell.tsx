"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { BarChart3, BookOpen, Clock, LayoutDashboard, LogOut, ReceiptText, ScanLine, Settings, Store, Truck, Users } from "lucide-react";
import { useEffect, useRef, useState, type ComponentType } from "react";

import { cn } from "@/lib/utils";
import { buttonVariants } from "@/components/ui/button";
import { ThemeToggle } from "@/components/theme-toggle";
import { SyncIndicator } from "@/components/sync-indicator";
import { cerrarSesion } from "@/lib/auth/actions";
import type { RolClave, Sesion } from "@/lib/types";

type NavItem = {
  href: string;
  label: string;
  icon: ComponentType<{ className?: string }>;
  rol?: RolClave;
};

// Navegación entre secciones: Tab entra al menú, ←/→ se mueven DENTRO de él
// (patrón *menubar* de WAI-ARIA APG — roving tabindex: un solo <Link> del
// menú es alcanzable por Tab a la vez, el resto tabIndex=-1; ←/→/Home/End
// mueven el foco real entre ellos, Enter/clic siguen el link nativo). Sin
// F-keys (decisión de Abraham: ni combos ni F-keys, solo teclas universales +
// botones — ver src/lib/cobro/atajos.ts y docs/02-producto/Mapa_de_Teclas_Decisiones.md).
// Foco visible: mismas clases focus-visible de buttonVariants.
const NAV: NavItem[] = [
  { href: "/cobro",         label: "Cobro",         icon: ScanLine },
  { href: "/turno",         label: "Turno",         icon: Clock },
  { href: "/catalogo",      label: "Catálogo",      icon: BookOpen },
  { href: "/clientes",      label: "Clientes",      icon: Users },
  { href: "/proveedores",   label: "Proveedores",   icon: Truck },
  { href: "/ventas",        label: "Ventas",        icon: ReceiptText, rol: "dueno_admin" },
  { href: "/panel",         label: "Panel",         icon: LayoutDashboard, rol: "dueno_admin" },
  { href: "/reportes",      label: "Reportes",      icon: BarChart3, rol: "dueno_admin" },
  { href: "/configuracion", label: "Configuración", icon: Settings, rol: "dueno_admin" },
];

export function AppShell({
  sesion,
  children,
}: {
  sesion: Sesion;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const items = NAV.filter((i) => !i.rol || sesion.roles.includes(i.rol));
  const rolPrincipal = sesion.roles.includes("dueno_admin") ? "Dueño / Admin" : "Cajero";

  // Roving tabindex del menubar: el Tab-stop único empieza en la sección
  // activa (la página en la que ya estás) y se re-sincroniza cada vez que
  // cambias de ruta; ←/→/Home/End lo mueven con foco real (navRefs), sin
  // esperar a que el usuario navegue para "ponerse al día".
  const activeIndex = items.findIndex((i) => pathname === i.href || pathname.startsWith(i.href + "/"));
  const navRefs = useRef<(HTMLAnchorElement | null)[]>([]);
  const [focoNav, setFocoNav] = useState(() => (activeIndex >= 0 ? activeIndex : 0));

  useEffect(() => {
    if (activeIndex >= 0) setFocoNav(activeIndex);
  }, [activeIndex]);

  function handleNavKeyDown(e: React.KeyboardEvent<HTMLElement>) {
    if (!["ArrowRight", "ArrowLeft", "Home", "End"].includes(e.key)) return;
    e.preventDefault();
    let next = focoNav;
    if (e.key === "ArrowRight") next = (focoNav + 1) % items.length;
    else if (e.key === "ArrowLeft") next = (focoNav - 1 + items.length) % items.length;
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = items.length - 1;
    navRefs.current[next]?.focus();
  }

  return (
    <div className="grano flex min-h-dvh flex-col">
      {/* Tailwind v4 no genera responsive prefixes — usamos media queries directas */}
      <style>{`
        @media (max-width: 639px) {
          .shell-user-info { display: none !important; }
          .shell-nav-label { display: none !important; }
          .shell-logo-text { display: none !important; }
        }
      `}</style>

      <header className="sticky top-0 z-40 border-b border-border bg-card">
        <div className="mx-auto flex h-14 w-full max-w-7xl items-center gap-3 px-8">
          <div className="flex shrink-0 items-center gap-2">
            <Store className="size-5 text-primary" />
            <span className="shell-logo-text font-heading text-sm font-semibold tracking-tight">
              ENSOULVE Brasa
            </span>
          </div>

          <nav role="menubar" onKeyDown={handleNavKeyDown} className="ml-2 flex items-center gap-1">
            {items.map((item, i) => {
              const active = pathname === item.href || pathname.startsWith(item.href + "/");
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  ref={(el) => { navRefs.current[i] = el; }}
                  href={item.href}
                  role="menuitem"
                  tabIndex={i === focoNav ? 0 : -1}
                  onFocus={() => setFocoNav(i)}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    buttonVariants({ variant: active ? "secondary" : "ghost", size: "sm" }),
                    "h-11 gap-1.5",
                    // Ítem de menú activo (Spec §2, receta "ítem de menú") —
                    // el más sutil de los cinco, es un control chico y frecuente.
                    // bg-accent (no el bg-secondary del variant "secondary"): el
                    // header ahora es bg-card, y --secondary/--card son casi
                    // idénticos en oscuro — el activo se perdía contra el
                    // header. --accent es el siguiente escalón de superficie,
                    // así el activo resalta sobre el header en los dos temas.
                    active && "clay-nav-item bg-accent",
                  )}
                >
                  <Icon className="size-4" />
                  <span className="shell-nav-label">{item.label}</span>
                </Link>
              );
            })}
          </nav>

          <div className="ml-auto flex shrink-0 items-center gap-2">
            <div className="shell-user-info text-right">
              <div className="text-sm leading-tight">{sesion.nombre}</div>
              <div className="mono text-[11px] leading-tight text-muted-foreground">
                {rolPrincipal}
              </div>
            </div>
            <SyncIndicator />
            <ThemeToggle />
            <form action={cerrarSesion}>
              <button
                type="submit"
                aria-label="Cerrar sesión"
                title="Cerrar sesión"
                className={cn(buttonVariants({ variant: "ghost", size: "icon" }), "size-11")}
              >
                <LogOut className="size-5" />
              </button>
            </form>
          </div>
        </div>
      </header>

      {/* flex flex-col: sin esto, un hijo con flex-1/min-h-0 (ej. /cobro,
          Sprint 18 · A1) no puede llenar el alto de main — el alto de main
          viene de flex-grow (sin un height explícito), y Chromium NO trata
          eso como "definido" para que un hijo resuelva height:100% (bug
          reproducido y confirmado: un div vacío con height:100% dentro de
          un flex:1 sin flex-col da 0). display:flex + flex-col en main no
          cambia nada visualmente para las pantallas que no lo piden (un solo
          hijo por página, mismo comportamiento que block), pero habilita que
          ese hijo use flex-1 real (no porcentaje) para llenar el alto. */}
      <main className="mx-auto flex w-full max-w-7xl flex-1 flex-col px-8 py-6">{children}</main>
    </div>
  );
}
