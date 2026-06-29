"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { LogOut, ScanLine, Settings, Store } from "lucide-react";
import type { ComponentType } from "react";

import { cn } from "@/lib/utils";
import { buttonVariants } from "@/components/ui/button";
import { ThemeToggle } from "@/components/theme-toggle";
import { cerrarSesion } from "@/lib/auth/actions";
import type { RolClave, Sesion } from "@/lib/types";

type NavItem = {
  href: string;
  label: string;
  icon: ComponentType<{ className?: string }>;
  rol?: RolClave;
};

const NAV: NavItem[] = [
  { href: "/cobro", label: "Cobro", icon: ScanLine },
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

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="sticky top-0 z-40 border-b border-border bg-background">
        <div className="mx-auto flex h-14 w-full max-w-7xl items-center gap-3 px-8">
          <div className="flex items-center gap-2">
            <Store className="size-5 text-primary" />
            <span className="font-heading text-sm font-semibold tracking-tight">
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
                  {item.label}
                </Link>
              );
            })}
          </nav>

          <div className="ml-auto flex items-center gap-2">
            <div className="text-right">
              <div className="text-sm leading-tight">{sesion.nombre}</div>
              <div className="mono text-[10px] leading-tight text-muted-foreground">
                {rolPrincipal}
              </div>
            </div>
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
