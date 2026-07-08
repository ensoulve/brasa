"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { BarChart3, BookOpen, Clock, LayoutDashboard, LogOut, ScanLine, Settings, Store, Truck, Users } from "lucide-react";
import type { ComponentType } from "react";

import { cn } from "@/lib/utils";
import { buttonVariants } from "@/components/ui/button";
import { ThemeToggle } from "@/components/theme-toggle";
import { SyncIndicator } from "@/components/sync-indicator";
import { KeyHint } from "@/components/ui/key-hint";
import { ATAJOS_COBRO } from "@/lib/cobro/atajos";
import { cerrarSesion } from "@/lib/auth/actions";
import type { RolClave, Sesion } from "@/lib/types";

type NavItem = {
  href: string;
  label: string;
  icon: ComponentType<{ className?: string }>;
  rol?: RolClave;
  atajo?: string; // solo se muestra en /cobro — ahí vive el listener global (ver cobro-client.tsx)
};

const NAV: NavItem[] = [
  { href: "/cobro",         label: "Cobro",         icon: ScanLine },
  { href: "/turno",         label: "Turno",         icon: Clock },
  { href: "/catalogo",      label: "Catálogo",      icon: BookOpen, atajo: ATAJOS_COBRO.catalogo.label },
  { href: "/clientes",      label: "Clientes",      icon: Users, atajo: ATAJOS_COBRO.clientes.label },
  { href: "/proveedores",   label: "Proveedores",   icon: Truck },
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
  // El listener de teclado de Catálogo/Clientes solo vive montado en
  // /cobro (cobro-client.tsx) — mostrar su hint en otra pantalla prometería
  // una tecla que ahí no dispara nada.
  const enCobro = pathname === "/cobro" || pathname.startsWith("/cobro/");
  const rolPrincipal = sesion.roles.includes("dueno_admin") ? "Dueño / Admin" : "Cajero";

  return (
    <div className="flex min-h-dvh flex-col">
      {/* Tailwind v4 no genera responsive prefixes — usamos media queries directas */}
      <style>{`
        @media (max-width: 639px) {
          .shell-user-info { display: none !important; }
          .shell-nav-label { display: none !important; }
          .shell-logo-text { display: none !important; }
        }
      `}</style>

      <header className="sticky top-0 z-40 border-b border-border bg-background">
        <div className="mx-auto flex h-14 w-full max-w-7xl items-center gap-3 px-4" style={{ paddingLeft: "1rem", paddingRight: "1rem" }}>
          <div className="flex shrink-0 items-center gap-2">
            <Store className="size-5 text-primary" />
            <span className="shell-logo-text font-heading text-sm font-semibold tracking-tight">
              ENSOULVE Brasa
            </span>
          </div>

          <nav className="ml-2 flex items-center gap-1">
            {items.map((item) => {
              const active = pathname === item.href || pathname.startsWith(item.href + "/");
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    buttonVariants({ variant: active ? "secondary" : "ghost", size: "sm" }),
                    "h-11 gap-1.5",
                  )}
                >
                  <Icon className="size-4" />
                  <span className="shell-nav-label inline-flex items-center gap-1.5">
                    {item.label}
                    {enCobro && item.atajo && <KeyHint>{item.atajo}</KeyHint>}
                  </span>
                </Link>
              );
            })}
          </nav>

          <div className="ml-auto flex shrink-0 items-center gap-2">
            <div className="shell-user-info text-right">
              <div className="text-sm leading-tight">{sesion.nombre}</div>
              <div className="mono text-[10px] leading-tight text-muted-foreground">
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

      <main className="mx-auto w-full max-w-7xl flex-1 px-8 py-6">{children}</main>
    </div>
  );
}
