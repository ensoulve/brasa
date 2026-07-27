"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { BarChart3, BookOpen, Briefcase, ChevronDown, Clock, LayoutDashboard, LogOut, ReceiptText, ScanLine, Settings, Store, Truck, Users } from "lucide-react";
import { useEffect, useRef, useState, type ComponentType } from "react";

import { cn } from "@/lib/utils";
import { buttonVariants } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuLinkItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { ThemeToggle } from "@/components/theme-toggle";
import { SyncIndicator } from "@/components/sync-indicator";
import { cerrarSesion } from "@/lib/auth/actions";
import type { Sesion } from "@/lib/types";

type NavItem = {
  href: string;
  label: string;
  icon: ComponentType<{ className?: string }>;
};

// Fila de operación: la ve cualquier rol (Sprint 19 — antes vivían junto a
// las 4 de administración en un solo NAV plano de 9 ítems).
const NAV_OPERACION: NavItem[] = [
  { href: "/cobro",       label: "Cobro",       icon: ScanLine },
  { href: "/turno",       label: "Turno",       icon: Clock },
  { href: "/catalogo",    label: "Catálogo",    icon: BookOpen },
  { href: "/clientes",    label: "Clientes",    icon: Users },
  { href: "/proveedores", label: "Proveedores", icon: Truck },
];

// Solo dueño-admin: viven dentro del menú desplegable "Administración"
// (Sprint 19 — antes eran 4 ítems sueltos en la fila, ya filtrados por rol).
const NAV_ADMINISTRACION: NavItem[] = [
  { href: "/ventas",        label: "Ventas",        icon: ReceiptText },
  { href: "/panel",         label: "Panel",         icon: LayoutDashboard },
  { href: "/reportes",      label: "Reportes",      icon: BarChart3 },
  { href: "/configuracion", label: "Configuración", icon: Settings },
];

// Cada entrada de la fila es o un link directo (operación) o el punto de
// entrada "Administración" (submenú, solo dueño-admin).
type NavEntrada =
  | { tipo: "link"; item: NavItem }
  | { tipo: "admin"; label: string; icon: ComponentType<{ className?: string }>; items: NavItem[] };

// Navegación entre secciones: Tab entra al menú, ←/→ se mueven DENTRO de él
// (patrón *menubar* de WAI-ARIA APG — roving tabindex: un solo ítem del
// menú es alcanzable por Tab a la vez, el resto tabIndex=-1; ←/→/Home/End
// mueven el foco real entre ellos, Enter/clic siguen el link nativo). Sin
// F-keys (decisión de Abraham: ni combos ni F-keys, solo teclas universales +
// botones — ver src/lib/cobro/atajos.ts y docs/02-producto/Mapa_de_Teclas_Decisiones.md).
// Foco visible: mismas clases focus-visible de buttonVariants. El ítem
// "Administración" (Sprint 19) suma su propio patrón de teclado de menú
// (WAI-ARIA menu button, ya lo trae dropdown-menu.tsx) encima de este
// roving tabindex — no lo reemplaza.

export function AppShell({
  sesion,
  children,
}: {
  sesion: Sesion;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const esDuenoAdmin = sesion.roles.includes("dueno_admin");
  const rolPrincipal = esDuenoAdmin ? "Dueño / Admin" : "Cajero";

  function coincideRuta(href: string) {
    return pathname === href || pathname.startsWith(href + "/");
  }

  // La fila de dueño-admin suma un 6° ítem ("Administración") al final; el
  // cajero sigue viendo solo los 5 de operación (Sprint 19).
  const entradas: NavEntrada[] = [
    ...NAV_OPERACION.map((item): NavEntrada => ({ tipo: "link", item })),
    ...(esDuenoAdmin
      ? [{ tipo: "admin" as const, label: "Administración", icon: Briefcase, items: NAV_ADMINISTRACION }]
      : []),
  ];

  // Roving tabindex del menubar: el Tab-stop único empieza en la sección
  // activa (la página en la que ya estás) y se re-sincroniza cada vez que
  // cambias de ruta; ←/→/Home/End lo mueven con foco real (navRefs), sin
  // esperar a que el usuario navegue para "ponerse al día". Cuando la ruta
  // activa es una de las 4 de administración, la sección activa es el ítem
  // "Administración" (entradas[5]), no una ruta suelta.
  const activeIndex = entradas.findIndex((e) =>
    e.tipo === "link" ? coincideRuta(e.item.href) : e.items.some((i) => coincideRuta(i.href)),
  );
  const navRefs = useRef<(HTMLElement | null)[]>([]);
  const [focoNav, setFocoNav] = useState(() => (activeIndex >= 0 ? activeIndex : 0));

  useEffect(() => {
    if (activeIndex >= 0) setFocoNav(activeIndex);
  }, [activeIndex]);

  function handleNavKeyDown(e: React.KeyboardEvent<HTMLElement>) {
    if (!["ArrowRight", "ArrowLeft", "Home", "End"].includes(e.key)) return;
    e.preventDefault();
    let next = focoNav;
    if (e.key === "ArrowRight") next = (focoNav + 1) % entradas.length;
    else if (e.key === "ArrowLeft") next = (focoNav - 1 + entradas.length) % entradas.length;
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = entradas.length - 1;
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
            {entradas.map((entrada, i) => {
              // Mismas clases de "ítem activo" para las dos formas de entrada
              // (link directo o botón "Administración") — Spec §2, receta
              // "ítem de menú": el más sutil de los seis, es un control chico
              // y frecuente. bg-accent (no el bg-secondary del variant
              // "secondary"): el header ahora es bg-card, y --secondary/--card
              // son casi idénticos en oscuro — el activo se perdía contra el
              // header. --accent es el siguiente escalón de superficie, así
              // el activo resalta sobre el header en los dos temas.
              const itemClassName = (active: boolean) =>
                cn(
                  buttonVariants({ variant: active ? "secondary" : "ghost", size: "sm" }),
                  "h-11 gap-1.5",
                  active && "clay-nav-item bg-accent",
                );

              if (entrada.tipo === "link") {
                const { item } = entrada;
                const active = coincideRuta(item.href);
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
                    className={itemClassName(active)}
                  >
                    <Icon className="size-4" />
                    <span className="shell-nav-label">{item.label}</span>
                  </Link>
                );
              }

              // Punto de entrada "Administración" (Sprint 19): agrupa las 4
              // rutas de administración en un menú desplegable — clic/tap
              // para abrir (openOnHover no se activa: dropdown-menu.tsx no lo
              // pasa), teclado WAI-ARIA de menú lo trae ya resuelto
              // MenuPrimitive (Enter/Espacio/↓ abre y enfoca el primero,
              // ↓/↑/Home/End navegan dentro, Escape cierra y regresa el foco
              // aquí). Se ve "activo" aunque el menú esté cerrado si la ruta
              // visitada es una de las 4 de adentro.
              const active = entrada.items.some((item) => coincideRuta(item.href));
              const Icon = entrada.icon;
              return (
                <DropdownMenu key="administracion">
                  <DropdownMenuTrigger
                    ref={(el) => { navRefs.current[i] = el; }}
                    role="menuitem"
                    tabIndex={i === focoNav ? 0 : -1}
                    onFocus={() => setFocoNav(i)}
                    aria-current={active ? "page" : undefined}
                    className={itemClassName(active)}
                  >
                    <Icon className="size-4" />
                    <span className="shell-nav-label">{entrada.label}</span>
                    <ChevronDown className="size-3.5" />
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="start" className="min-w-56">
                    {entrada.items.map((item) => {
                      const ItemIcon = item.icon;
                      return (
                        <DropdownMenuLinkItem key={item.href} render={<Link href={item.href} />} className="h-11">
                          <ItemIcon className="size-4" />
                          {item.label}
                        </DropdownMenuLinkItem>
                      );
                    })}
                  </DropdownMenuContent>
                </DropdownMenu>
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
