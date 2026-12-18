"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Dialog } from "@base-ui/react/dialog";
import {
  BarChart3,
  BookOpen,
  Clock,
  KeyRound,
  LayoutDashboard,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  ReceiptText,
  ScanLine,
  Settings,
  Truck,
  Users,
  X,
} from "lucide-react";
import { useEffect, useRef, useState, useSyncExternalStore, type ComponentType } from "react";

import { cn } from "@/lib/utils";
import { ThemeToggle } from "@/components/theme-toggle";
import { SyncIndicator } from "@/components/sync-indicator";
import { fijarOperador } from "@/lib/offline/operador";
import { cerrarSesion } from "@/lib/auth/actions";
import { desactivarModoPin, leerModoPin, suscribirModoPin } from "@/lib/offline/pin";
import {
  fijarMenuCompacto,
  leerMenuCompacto,
  menuCompactoEnServidor,
  suscribirMenuCompacto,
} from "@/lib/preferencias/menu-compacto";
import type { Sesion } from "@/lib/types";

// Valor del modo PIN en el servidor y durante la hidratación (ver AppShell).
const sinModoPinEnServidor = () => null;

type NavItem = {
  href: string;
  label: string;
  icon: ComponentType<{ className?: string }>;
};

type NavGrupo = { titulo: string; items: NavItem[] };

// Menú lateral (rediseño del 18-dic-2026, reemplaza la fila de arriba con el
// desplegable "Administración"). Dos grupos a la vista, sin submenús: la
// cajera ve solo "Operación"; el dueño ve los dos.
const NAV_OPERACION: NavItem[] = [
  { href: "/cobro",    label: "Cobro",    icon: ScanLine },
  { href: "/turno",    label: "Turno",    icon: Clock },
  { href: "/catalogo", label: "Catálogo", icon: BookOpen },
  { href: "/clientes", label: "Clientes", icon: Users },
];

// Solo dueño-admin (auditoría 9-dic-2026, M1: proveedores y compras traen
// costos; el resto es administración).
const NAV_NEGOCIO: NavItem[] = [
  { href: "/panel",         label: "Hoy",           icon: LayoutDashboard },
  { href: "/ventas",        label: "Ventas",        icon: ReceiptText },
  { href: "/reportes",      label: "Reportes",      icon: BarChart3 },
  { href: "/proveedores",   label: "Proveedores",   icon: Truck },
  { href: "/configuracion", label: "Configuración", icon: Settings },
];

// Rutas de administración, para el guardia offline de modo PIN (Sprint 20 ·
// Parte A1, punto 5): en modo PIN deben quedar bloqueadas AUNQUE se entre por
// URL directa contra una foto congelada del servidor que las muestre — ver
// el efecto de abajo.
const RUTAS_ADMINISTRACION = NAV_NEGOCIO.map((i) => i.href);

function iniciales(nombre: string): string {
  const partes = nombre.trim().split(/\s+/).filter(Boolean);
  const letras = partes.length > 1 ? partes[0][0] + partes[1][0] : (partes[0] ?? "?").slice(0, 2);
  return letras.toUpperCase();
}

/*
  Distribución (Tailwind v4 no genera prefijos responsivos en este proyecto:
  todo lo que cambia con el ancho va en este <style>, ver AGENTS.md):

  - ≥ 1200 px: menú lateral fijo de 248 px con íconos y nombres. El botón de
    abajo lo compacta a 72 px (solo íconos); la preferencia se guarda por
    dispositivo.
  - 640–1199 px (tablet, laptop chica): siempre compacto, para dejarle el ancho al cobro.
  - < 640 px (celular): sin menú lateral; barra arriba con el botón "Menú",
    que abre el mismo menú como panel deslizable.

  El menú es una superficie oscura en los dos temas (--sidebar*). En vez de
  pintar cada control a mano, `.shell-oscuro` reasigna los tokens dentro de
  su árbol (--foreground, --muted, --border, --primary…), así los botones
  ghost, el indicador de sincronización y el foco usan los colores correctos
  sobre el fondo oscuro sin variantes nuevas. Los menús desplegables se
  pintan en un portal fuera de ese árbol y conservan el tema normal.
*/
const CSS_SHELL = `
  .shell-oscuro {
    --background: var(--sidebar);
    --foreground: var(--sidebar-foreground);
    --card: var(--sidebar);
    --muted: var(--sidebar-accent);
    --muted-foreground: var(--sidebar-muted);
    --accent: var(--sidebar-accent);
    --accent-foreground: var(--sidebar-accent-foreground);
    --border: var(--sidebar-border);
    --input: var(--sidebar-border);
    --primary: var(--sidebar-primary);
    --primary-foreground: var(--sidebar-primary-foreground);
    --ring: var(--sidebar-ring);
    --destructive: var(--sidebar-destructive);
    background-color: var(--sidebar);
    color: var(--sidebar-foreground);
  }

  .shell-lateral {
    position: sticky;
    top: 0;
    height: 100dvh;
    width: 248px;
    flex-shrink: 0;
    display: flex;
    flex-direction: column;
    border-right: 1px solid var(--sidebar-border);
  }
  .shell-barra-movil { display: none; }

  .shell-nav-item {
    position: relative;
    display: flex;
    align-items: center;
    gap: 12px;
    height: 44px;
    padding: 0 12px;
    border-radius: 8px;
    font-size: 14px;
    font-weight: 500;
    color: var(--sidebar-foreground);
    outline: none;
  }
  .shell-nav-item:hover { background-color: var(--sidebar-accent); }
  .shell-nav-item:focus-visible { box-shadow: 0 0 0 2px var(--sidebar-ring); }
  .shell-nav-item[aria-current="page"] {
    background-color: var(--sidebar-accent);
    color: var(--sidebar-accent-foreground);
  }
  /* Marca del activo: barra ámbar sólida al borde, no un relleno de color. */
  .shell-nav-item[aria-current="page"]::before {
    content: "";
    position: absolute;
    left: -12px;
    top: 10px;
    bottom: 10px;
    width: 3px;
    border-radius: 0 2px 2px 0;
    background-color: var(--sidebar-primary);
  }
  .shell-nav-item svg { color: var(--sidebar-muted); flex-shrink: 0; }
  .shell-nav-item[aria-current="page"] svg { color: var(--sidebar-primary); }

  /* Compacto: a mano (botón) en escritorio, siempre en tablet. */
  .shell-lateral[data-compacto="si"] { width: 72px; }
  .shell-lateral[data-compacto="si"] .shell-solo-completo { display: none !important; }
  .shell-lateral[data-compacto="si"] .shell-nav-item { justify-content: center; padding: 0; }
  .shell-lateral[data-compacto="si"] .shell-pie-acciones { flex-direction: column; }
  .shell-lateral[data-compacto="si"] .sync-text { display: none !important; }
  .shell-lateral[data-compacto="si"] .shell-solo-compacto { display: flex !important; }

  @media (max-width: 1199px) {
    .shell-lateral { width: 72px; }
    .shell-lateral .shell-solo-completo { display: none !important; }
    .shell-lateral .shell-solo-compacto { display: flex !important; }
    .shell-lateral .shell-nav-item { justify-content: center; padding: 0; }
    .shell-lateral .shell-pie-acciones { flex-direction: column; }
    .shell-lateral .sync-text { display: none !important; }
    .shell-compactar { display: none !important; }
  }

  @media (max-width: 639px) {
    .shell-lateral { display: none; }
    .shell-barra-movil {
      display: flex;
      position: sticky;
      top: 0;
      z-index: 40;
      height: 56px;
      align-items: center;
      gap: 8px;
      padding: 0 8px 0 4px;
      border-bottom: 1px solid var(--sidebar-border);
    }
    .shell-contenido { padding: 16px !important; }
  }
`;

export function AppShell({
  sesion,
  children,
}: {
  sesion: Sesion;
  children: React.ReactNode;
}) {
  const pathname = usePathname();

  // Modo PIN (Sprint 20 · Parte A1): sessionStorage no existe en el servidor,
  // así que la hidratación usa el valor del servidor (sin modo PIN) y React
  // lo corrige justo después con la lectura real (useSyncExternalStore).
  const modoPin = useSyncExternalStore(suscribirModoPin, leerModoPin, sinModoPinEnServidor);
  const compacto = useSyncExternalStore(suscribirMenuCompacto, leerMenuCompacto, menuCompactoEnServidor);

  // navigator.storage.persist() — Sprint 20 · Parte A4. Una sola vez por
  // sesión de navegador; el resultado se consulta fresco en Configuración.
  useEffect(() => {
    if (typeof navigator === "undefined" || !navigator.storage?.persist) return;
    if (sessionStorage.getItem("brasa-storage-persist-solicitado")) return;
    sessionStorage.setItem("brasa-storage-persist-solicitado", "1");
    void navigator.storage.persist();
  }, []);

  // Guardia offline de rutas de administración (Sprint 20 · Parte A1, punto
  // 5 / A.2): middleware.ts no corre sin red, así que esta pantalla puede
  // estar sirviendo una foto congelada de /reportes (o cualquier otra de
  // administración) de ANTES de entrar en modo PIN. window.location, NO
  // router.replace(): offline, el fetch del RSC de /cobro fallaría y el
  // cajero se quedaría atorado; una navegación real la atiende el service
  // worker.
  useEffect(() => {
    if (modoPin && RUTAS_ADMINISTRACION.some((r) => pathname === r || pathname.startsWith(r + "/"))) {
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- navegación real a propósito: sin internet solo una navegación completa la atiende el service worker
      window.location.href = "/cobro";
    }
  }, [modoPin, pathname]);

  // Quién opera esta caja, para que la cola offline guarde de quién es cada
  // operación (auditoría 9-dic-2026, M4).
  useEffect(() => {
    fijarOperador(
      modoPin
        ? { tenantId: sesion.tenant.id, usuarioId: modoPin.usuarioId, nombre: modoPin.nombre }
        : { tenantId: sesion.tenant.id, usuarioId: sesion.id, nombre: sesion.nombre },
    );
  }, [modoPin, sesion.tenant.id, sesion.id, sesion.nombre]);

  // Identidad efectiva: la del PIN si está activo (SIEMPRE cajero — ver
  // src/lib/offline/pin.ts), o si no la de la sesión real.
  const nombreMostrado = modoPin ? modoPin.nombre : sesion.nombre;
  const rolesEfectivos = modoPin ? modoPin.roles : sesion.roles;
  const esDuenoAdmin = rolesEfectivos.includes("dueno_admin");
  const rolPrincipal = modoPin ? "Cajero (PIN)" : esDuenoAdmin ? "Dueño" : "Cajero";

  const grupos: NavGrupo[] = [
    { titulo: "Operación", items: NAV_OPERACION },
    ...(esDuenoAdmin ? [{ titulo: "Negocio", items: NAV_NEGOCIO }] : []),
  ];

  // Panel deslizable del celular: se cierra solo al cambiar de ruta (se
  // ajusta durante el render, no en un efecto — ver AGENTS.md).
  const [menuMovilAbierto, setMenuMovilAbierto] = useState(false);
  const [rutaPrevia, setRutaPrevia] = useState(pathname);
  if (pathname !== rutaPrevia) {
    setRutaPrevia(pathname);
    setMenuMovilAbierto(false);
  }

  // Salir del modo PIN: no hay sesión de Supabase que cerrar. Navegación
  // REAL (window.location) para que, sin internet, la atienda el service
  // worker (ver AGENTS.md / A2).
  function alSalirDeModoPin() {
    desactivarModoPin();
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- navegación real a propósito: sin internet solo una navegación completa la atiende el service worker
    window.location.href = "/login";
  }

  const menu = (enPanelMovil: boolean) => (
    <MenuLateral
      grupos={grupos}
      pathname={pathname}
      negocio={sesion.tenant.nombre}
      nombre={nombreMostrado}
      rol={rolPrincipal}
      modoPin={!!modoPin}
      puedeResolver={!modoPin && sesion.roles.includes("dueno_admin")}
      onSalirModoPin={alSalirDeModoPin}
      compacto={enPanelMovil ? false : compacto}
      enPanelMovil={enPanelMovil}
    />
  );

  return (
    <div className="flex min-h-dvh">
      <style>{CSS_SHELL}</style>

      <aside className="shell-lateral shell-oscuro" data-compacto={compacto ? "si" : "no"}>
        {menu(false)}
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Celular: barra oscura con el botón del menú y la marca. */}
        <Dialog.Root open={menuMovilAbierto} onOpenChange={setMenuMovilAbierto}>
          <header className="shell-barra-movil shell-oscuro">
            <Dialog.Trigger
              aria-label="Abrir menú"
              className="flex size-11 items-center justify-center rounded-lg outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
            >
              <Menu className="size-5" />
            </Dialog.Trigger>
            <Marca />
            <div className="ml-auto flex items-center gap-1">
              <SyncIndicator puedeResolver={!modoPin && sesion.roles.includes("dueno_admin")} />
            </div>
          </header>
          <Dialog.Portal>
            <Dialog.Backdrop className="fixed inset-0 z-50 bg-black/50" />
            <Dialog.Popup className="shell-oscuro fixed inset-y-0 left-0 z-50 flex w-[min(300px,86vw)] flex-col outline-none">
              <Dialog.Title className="sr-only">Menú</Dialog.Title>
              <Dialog.Close
                aria-label="Cerrar menú"
                className="absolute top-2 right-2 flex size-11 items-center justify-center rounded-lg outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
              >
                <X className="size-5" />
              </Dialog.Close>
              {menu(true)}
            </Dialog.Popup>
          </Dialog.Portal>
        </Dialog.Root>

        {/* flex flex-col: sin esto, un hijo con flex-1/min-h-0 (ej. /cobro,
            Sprint 18 · A1) no puede llenar el alto disponible — Chromium no
            trata un alto que viene de flex-grow como "definido" para un
            height:100% del hijo, pero sí deja crecer a un hijo flex-1. */}
        <main className="shell-contenido mx-auto flex w-full max-w-[1440px] flex-1 flex-col px-8 py-6">
          {children}
        </main>
      </div>
    </div>
  );
}

function Marca() {
  return (
    <div className="flex min-w-0 items-baseline gap-1.5">
      <span className="font-heading text-[19px] leading-none font-bold tracking-tight text-[var(--sidebar-foreground)]">
        brasa
      </span>
      <span className="shell-solo-completo text-[10px] leading-none font-semibold tracking-[0.14em] text-[var(--sidebar-muted)]">
        ENSOULVE
      </span>
    </div>
  );
}

// Navegación con teclado: Tab entra al menú en la sección activa (un solo
// Tab-stop, roving tabindex) y ↑/↓/Home/End se mueven dentro; Enter sigue el
// link. Sin F-keys (decisión de Abraham: solo teclas universales + botones —
// docs/02-producto/Mapa_de_Teclas_Decisiones.md).
function MenuLateral({
  grupos,
  pathname,
  negocio,
  nombre,
  rol,
  modoPin,
  puedeResolver,
  onSalirModoPin,
  compacto,
  enPanelMovil,
}: {
  grupos: NavGrupo[];
  pathname: string;
  negocio: string;
  nombre: string;
  rol: string;
  modoPin: boolean;
  puedeResolver: boolean;
  onSalirModoPin: () => void;
  compacto: boolean;
  enPanelMovil: boolean;
}) {
  const items = grupos.flatMap((g) => g.items);
  const coincide = (href: string) => pathname === href || pathname.startsWith(href + "/");
  const activo = items.findIndex((i) => coincide(i.href));

  const refs = useRef<(HTMLAnchorElement | null)[]>([]);
  const [foco, setFoco] = useState(() => (activo >= 0 ? activo : 0));
  const [activoPrevio, setActivoPrevio] = useState(activo);
  if (activo !== activoPrevio) {
    setActivoPrevio(activo);
    if (activo >= 0) setFoco(activo);
  }

  function alTeclear(e: React.KeyboardEvent<HTMLElement>) {
    if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(e.key)) return;
    e.preventDefault();
    let sig = foco;
    if (e.key === "ArrowDown") sig = (foco + 1) % items.length;
    else if (e.key === "ArrowUp") sig = (foco - 1 + items.length) % items.length;
    else if (e.key === "Home") sig = 0;
    else sig = items.length - 1;
    refs.current[sig]?.focus();
  }

  const botonIcono =
    "flex size-11 shrink-0 items-center justify-center rounded-lg text-[var(--sidebar-muted)] outline-none hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring";

  // Índice global de cada link (para el roving tabindex), calculado antes
  // de pintar: los grupos se pintan por separado.
  const inicioDeGrupo = grupos.map((_, gi) => grupos.slice(0, gi).reduce((n, g) => n + g.items.length, 0));

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {/* Marca + tienda. */}
      <div className={cn("flex flex-col gap-1 px-5 pt-5 pb-4", enPanelMovil && "pr-14")}>
        <div className="shell-solo-completo flex flex-col gap-3">
          <Marca />
          <div className="min-w-0">
            <div className="truncate text-sm font-semibold text-foreground" title={negocio}>
              {negocio}
            </div>
            <div className="text-xs text-muted-foreground">Caja 1</div>
          </div>
        </div>
        <div className="shell-solo-compacto hidden justify-center">
          <span
            className="font-heading flex size-9 items-center justify-center rounded-lg bg-primary text-base font-bold text-primary-foreground"
            title={`brasa · ${negocio}`}
            aria-label={`brasa · ${negocio}`}
          >
            b
          </span>
        </div>
      </div>

      <nav
        aria-label="Secciones"
        onKeyDown={alTeclear}
        className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto px-3 pt-1 pb-4"
      >
        {grupos.map((grupo, gi) => (
          <div key={grupo.titulo} className="flex flex-col gap-0.5">
              <div className="shell-solo-completo px-3 pb-1.5 text-xs font-medium text-muted-foreground">
                {grupo.titulo}
              </div>
              {gi > 0 && <div className="shell-solo-compacto mx-3 mb-2 hidden h-px bg-border" aria-hidden />}
              {grupo.items.map((item, j) => {
                const i = inicioDeGrupo[gi] + j;
                const Icon = item.icon;
                return (
                  <Link
                    key={item.href}
                    ref={(el) => {
                      refs.current[i] = el;
                    }}
                    href={item.href}
                    tabIndex={i === foco ? 0 : -1}
                    onFocus={() => setFoco(i)}
                    aria-current={coincide(item.href) ? "page" : undefined}
                    aria-label={item.label}
                    title={compacto ? item.label : undefined}
                    className="shell-nav-item"
                  >
                    <Icon className="size-[18px]" />
                    <span className="shell-solo-completo truncate">{item.label}</span>
                  </Link>
                );
              })}
          </div>
        ))}
      </nav>

      {/* Pie: sincronización, persona y acciones de la sesión. */}
      <div className="flex flex-col gap-3 border-t border-border px-3 py-3">
        {!enPanelMovil && (
          <div className="flex justify-center empty:hidden">
            <SyncIndicator puedeResolver={puedeResolver} />
          </div>
        )}

        <div className="flex items-center gap-3 px-1">
          <span
            className="flex size-9 shrink-0 items-center justify-center rounded-full bg-accent text-xs font-semibold text-accent-foreground"
            title={`${nombre} · ${rol}`}
            aria-hidden
          >
            {iniciales(nombre)}
          </span>
          <div className="shell-solo-completo min-w-0">
            <div className="truncate text-sm leading-tight font-medium">{nombre}</div>
            <div className="text-xs leading-tight text-muted-foreground">{rol}</div>
          </div>
        </div>

        <div className="shell-pie-acciones flex items-center gap-1">
          {/* "Tu acceso": contraseña y PIN local. Oculto en modo PIN: los dos
              exigen sesión real (requireSesion() del servidor). */}
          {!modoPin && (
            <Link href="/pin" aria-label="Tu acceso: contraseña y PIN" title="Tu acceso: contraseña y PIN" className={botonIcono}>
              <KeyRound className="size-[18px]" />
            </Link>
          )}
          <ThemeToggle className={botonIcono} />
          {modoPin ? (
            <button type="button" onClick={onSalirModoPin} aria-label="Salir del modo PIN" title="Salir del modo PIN" className={botonIcono}>
              <LogOut className="size-[18px]" />
            </button>
          ) : (
            <form action={cerrarSesion} className="contents">
              <button type="submit" aria-label="Cerrar sesión" title="Cerrar sesión" className={botonIcono}>
                <LogOut className="size-[18px]" />
              </button>
            </form>
          )}
          {!enPanelMovil && (
            <button
              type="button"
              onClick={() => fijarMenuCompacto(!compacto)}
              aria-label={compacto ? "Mostrar nombres del menú" : "Compactar menú"}
              title={compacto ? "Mostrar nombres del menú" : "Compactar menú"}
              className={cn(botonIcono, "shell-compactar", !compacto && "ml-auto")}
            >
              {compacto ? <PanelLeftOpen className="size-[18px]" /> : <PanelLeftClose className="size-[18px]" />}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
