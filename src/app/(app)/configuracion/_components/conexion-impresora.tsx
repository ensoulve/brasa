"use client";
// Conectar impresora de UN CLIC (Configuración). Reemplaza el flujo manual de
// editar config.json y localStorage a mano (Sprint 6 · impresión, paso 5b).
//
// Vistas:
//   - cargando      comprobando el agente (/salud) y su emparejamiento (/impresoras)
//   - sin-agente    no responde -> botón "Descargar agente" (instalador) + reintentar
//   - sin-emparejar responde pero no autoriza -> botón "Conectar" (genera token,
//                   POST /emparejar, lo guarda en localStorage)
//   - elegir        emparejado, elegir impresora: lista USB o IP de red -> POST /configurar
//   - listo         "Impresora conectada: <nombre>" + "Cambiar"
//
// El token NUNCA se teclea: lo genera crypto.randomUUID() y lo fija el agente.
// La detección vuelca su resultado a UN solo estado (`vista`) con un único
// setState guardado por montaje — patrón de use-agente-impresion.ts, que mantiene
// contenta a la regla react-hooks/set-state-in-effect. Los campos del formulario
// y los estados de acción se tocan solo desde manejadores (clics), no efectos.

import { useCallback, useEffect, useRef, useState } from "react";
import { Printer, Download, RotateCw, Check, Usb, Wifi, Plug, ServerCog, ChevronDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ErrorBanner } from "@/components/ui/error-banner";
import { cn } from "@/lib/utils";
import { agenteDisponible, listarImpresoras, emparejarAgente, configurarAgente } from "@/lib/impresion/agente-cliente";
import { leerConfigAgente, guardarConfigAgente, type ConfigAgenteLocal } from "@/lib/impresion/agente-config";

type Paso = "cargando" | "sin-agente" | "sin-emparejar" | "elegir" | "listo";

// Estado de la detección (una sola pieza de estado -> un solo setState guardado).
type Vista =
  | { paso: "cargando" }
  | { paso: "sin-agente"; error?: string }
  | { paso: "sin-emparejar" }
  | { paso: "listo"; impresoras: string[] }
  | { paso: "elegir"; impresoras: string[] };

// calcularEstado hace solo llamadas de red (sin setState) y devuelve qué mostrar.
async function calcularEstado(cfg: ConfigAgenteLocal, irAElegir: boolean): Promise<Vista> {
  if (!(await agenteDisponible(cfg))) return { paso: "sin-agente" };
  const res = await listarImpresoras(cfg);
  if (res.estado === "sin-emparejar") return { paso: "sin-emparejar" };
  if (res.estado === "error") return { paso: "sin-agente", error: res.mensaje };
  if (cfg.etiquetaImpresora && !irAElegir) return { paso: "listo", impresoras: res.impresoras };
  return { paso: "elegir", impresoras: res.impresoras };
}

function impresorasDe(vista: Vista): string[] {
  return "impresoras" in vista ? vista.impresoras : [];
}

export function ConexionImpresora() {
  const [config, setConfig] = useState<ConfigAgenteLocal>(() => leerConfigAgente());
  const [vista, setVista] = useState<Vista>({ paso: "cargando" });
  const [errorAccion, setErrorAccion] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);

  // Formulario de elección (lo tocan solo los manejadores de clic).
  const [transporteSel, setTransporteSel] = useState<"usb" | "red">("usb");
  const [usbSel, setUsbSel] = useState("");
  const [ip, setIp] = useState("");
  // Ancho de papel: SIEMPRE se elige al conectar (default 80mm) — es un ajuste
  // por instalación, no un valor fijo de la plataforma (cada tienda/impresora
  // trae el rollo que trae).
  const [anchoPapelSel, setAnchoPapelSel] = useState<58 | 80>(80);
  // Opción secundaria (portable) colapsada por default — la principal es el
  // instalador con servicio de Windows (arranca solo, sin ventana).
  const [mostrarPortable, setMostrarPortable] = useState(false);

  const montadoRef = useRef(true);
  const pasoRef = useRef<Paso>("cargando");
  useEffect(() => {
    pasoRef.current = vista.paso;
  }, [vista.paso]);

  // detectar: TODO el trabajo async primero; luego UN setState guardado por
  // montaje (misma forma que probarConexion de use-agente-impresion).
  const detectar = useCallback(async (cfg: ConfigAgenteLocal, irAElegir = false) => {
    const v = await calcularEstado(cfg, irAElegir);
    if (montadoRef.current) setVista(v);
  }, []);

  useEffect(() => {
    montadoRef.current = true;
    void detectar(leerConfigAgente());
    // Re-detecta al volver a la pestaña, pero SOLO si sigue pendiente (sin agente
    // o sin emparejar) — así no interrumpe una elección en curso ni el estado ya
    // listo si el usuario alterna de ventana.
    function reintentarSiPendiente() {
      if (pasoRef.current === "sin-agente" || pasoRef.current === "sin-emparejar") {
        void detectar(leerConfigAgente());
      }
    }
    function alVisibilidad() {
      if (document.visibilityState === "visible") reintentarSiPendiente();
    }
    window.addEventListener("focus", reintentarSiPendiente);
    document.addEventListener("visibilitychange", alVisibilidad);
    return () => {
      montadoRef.current = false;
      window.removeEventListener("focus", reintentarSiPendiente);
      document.removeEventListener("visibilitychange", alVisibilidad);
    };
  }, [detectar]);

  // Prellena el formulario con lo ya configurado (se llama desde manejadores).
  function prellenar(cfg: ConfigAgenteLocal, impresoras: string[]) {
    const t = cfg.transporte ?? "usb";
    setTransporteSel(t);
    setUsbSel(t === "usb" ? cfg.etiquetaImpresora ?? impresoras[0] ?? "" : impresoras[0] ?? "");
    setIp(t === "red" ? cfg.etiquetaImpresora ?? "" : "");
    setAnchoPapelSel(cfg.anchoPapel ?? 80);
  }

  async function conectar() {
    setOcupado(true);
    setErrorAccion(null);
    try {
      const token = crypto.randomUUID();
      const nueva: ConfigAgenteLocal = { ...config, token };
      await emparejarAgente(nueva, token);
      guardarConfigAgente(nueva);
      setConfig(nueva);
      const v = await calcularEstado(nueva, true); // ya emparejado -> a elegir
      setVista(v);
      prellenar(nueva, impresorasDe(v));
    } catch (e) {
      setErrorAccion(e instanceof Error ? e.message : "No se pudo conectar con el agente.");
    } finally {
      setOcupado(false);
    }
  }

  function cambiar() {
    setErrorAccion(null);
    prellenar(config, impresorasDe(vista));
    setVista({ paso: "elegir", impresoras: impresorasDe(vista) });
  }

  async function actualizarLista() {
    setOcupado(true);
    setErrorAccion(null);
    try {
      const res = await listarImpresoras(config);
      if (res.estado === "ok") {
        setVista({ paso: "elegir", impresoras: res.impresoras });
        if (!usbSel) setUsbSel(res.impresoras[0] ?? "");
      } else if (res.estado === "sin-emparejar") {
        setVista({ paso: "sin-emparejar" });
      } else {
        setErrorAccion(res.mensaje);
      }
    } finally {
      setOcupado(false);
    }
  }

  async function guardarImpresora() {
    setErrorAccion(null);
    let etiqueta: string;
    let body;
    if (transporteSel === "usb") {
      if (!usbSel) {
        setErrorAccion("Elige una impresora de la lista.");
        return;
      }
      etiqueta = usbSel;
      body = { transporte: "usb" as const, impresoraUsb: usbSel, anchoPapel: anchoPapelSel };
    } else {
      const ipTrim = ip.trim();
      if (!ipTrim) {
        setErrorAccion("Escribe la IP de la impresora de red.");
        return;
      }
      etiqueta = ipTrim;
      body = { transporte: "red" as const, impresora: { ip: ipTrim, puerto: 9100 }, anchoPapel: anchoPapelSel };
    }
    setOcupado(true);
    try {
      await configurarAgente(config, body);
      const nueva: ConfigAgenteLocal = {
        ...config,
        transporte: transporteSel,
        etiquetaImpresora: etiqueta,
        anchoPapel: anchoPapelSel,
      };
      guardarConfigAgente(nueva);
      setConfig(nueva);
      setVista({ paso: "listo", impresoras: impresorasDe(vista) });
    } catch (e) {
      setErrorAccion(e instanceof Error ? e.message : "No se pudo configurar la impresora.");
    } finally {
      setOcupado(false);
    }
  }

  function reintentar() {
    setErrorAccion(null);
    setVista({ paso: "cargando" });
    void detectar(leerConfigAgente());
  }

  const impresoras = impresorasDe(vista);

  return (
    <section className="rounded-xl border border-border bg-card p-4" data-testid="conexion-impresora">
      <div className="mb-3 flex items-center gap-2">
        <Printer className="size-4 text-muted-foreground" />
        <h2 className="mono text-[11px] text-muted-foreground">Impresora</h2>
      </div>

      {errorAccion && (
        <div className="mb-3">
          <ErrorBanner>{errorAccion}</ErrorBanner>
        </div>
      )}

      {vista.paso === "cargando" && (
        <p className="mono text-[11px] text-muted-foreground">Comprobando el agente de impresión…</p>
      )}

      {vista.paso === "sin-agente" && (
        <div className="flex flex-col gap-3">
          {vista.error && <ErrorBanner>{vista.error}</ErrorBanner>}
          <p className="text-sm text-muted-foreground">
            No encontramos el agente de impresión en esta computadora. Instálalo para imprimir en
            silencio, con corte de papel y cajón de dinero.
          </p>

          {/* Opción PRINCIPAL: instalador con servicio de Windows. Es la que se
              recomienda para dejar el mostrador funcionando de verdad: el agente
              arranca solo con Windows (no depende de que alguien lo abra cada
              vez) y corre en segundo plano, sin ventana que alguien pueda
              cerrar sin querer. */}
          <div className="rounded-lg border border-primary/40 bg-primary/5 p-4 flex flex-col gap-3.5">
            <div className="flex items-center gap-2">
              <ServerCog className="size-4 text-primary" />
              <h3 className="mono text-[11px] font-semibold text-foreground uppercase tracking-wider">
                Recomendado — Instalar agente
              </h3>
            </div>
            <p className="text-xs text-muted-foreground">
              Se instala una sola vez y queda corriendo como servicio de Windows: arranca solo al
              prender la PC, sin ventana ni consola que dejar abierta, y sigue activo aunque se
              reinicie el equipo.
            </p>
            <div>
              <a
                href="/descargas/ensoulve-agente-impresion-setup.exe"
                download="ensoulve-agente-impresion-setup.exe"
                className="inline-flex h-11 items-center justify-center gap-2 rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
              >
                <Download className="size-4" />
                Instalar agente de impresión
              </a>
            </div>
            <ol className="list-decimal pl-4 mono text-[10px] text-muted-foreground flex flex-col gap-1.5">
              <li>Descarga y corre el instalador (Windows pedirá permiso de Administrador).</li>
              <li>Listo — no hay que abrir nada ni dejar ventanas abiertas.</li>
              <li>Pulsa &quot;Ya lo instalé, reintentar&quot; abajo para conectarlo.</li>
            </ol>
          </div>

          {/* Opción SECUNDARIA: el .exe portable. Útil para una prueba rápida,
              pero no arranca solo (hay que abrirlo a mano cada vez que se
              reinicia la PC) y deja una consola abierta — por eso va colapsada
              y con la advertencia explícita. */}
          <div className="rounded-lg border border-border p-3">
            <button
              type="button"
              onClick={() => setMostrarPortable((v) => !v)}
              className="flex w-full items-center justify-between gap-2 text-left"
              aria-expanded={mostrarPortable}
            >
              <span className="mono text-[11px] text-muted-foreground">
                Modo rápido, portable (no arranca solo)
              </span>
              <ChevronDown
                className={cn(
                  "size-3.5 text-muted-foreground transition-transform",
                  mostrarPortable && "rotate-180",
                )}
              />
            </button>

            {mostrarPortable && (
              <div className="mt-3 flex flex-col gap-3">
                <p className="text-xs text-muted-foreground">
                  Para probar sin instalar nada. Hay que abrirlo a mano cada vez que se reinicia la
                  PC y deja una ventana de consola abierta — no es lo que se debe dejar corriendo
                  en el mostrador todos los días.
                </p>
                <div className="flex flex-wrap gap-2.5">
                  <a
                    href="/descargas/agente-impresion-amd64.exe"
                    download="agente-impresion-amd64.exe"
                    className="inline-flex h-11 items-center justify-center gap-2 rounded-md border border-border bg-card px-4 text-sm font-medium text-foreground transition-colors hover:bg-accent"
                  >
                    <Download className="size-4" />
                    Windows 64 bits
                  </a>
                  <a
                    href="/descargas/agente-impresion-386.exe"
                    download="agente-impresion-386.exe"
                    className="inline-flex h-11 items-center justify-center gap-2 rounded-md border border-border bg-card px-4 text-sm font-medium text-foreground transition-colors hover:bg-accent"
                  >
                    <Download className="size-4" />
                    Windows 32 bits (Windows 7 / Viejo)
                  </a>
                </div>
                <ol className="list-decimal pl-4 mono text-[10px] text-muted-foreground flex flex-col gap-1.5">
                  <li>Descarga el archivo que corresponda a tu Windows.</li>
                  <li>Haz doble clic sobre el archivo descargado para ejecutarlo.</li>
                  <li>Manten abierta la ventana negra de la consola (puedes minimizarla) mientras uses el sistema.</li>
                  <li>Pulsa &quot;Ya lo inicié, reintentar&quot; abajo para conectarlo.</li>
                </ol>
              </div>
            )}
          </div>

          <div className="flex flex-wrap gap-2 mt-1">
            <button
              type="button"
              onClick={reintentar}
              className="inline-flex h-11 items-center gap-2 rounded-md border border-border px-4 text-sm text-muted-foreground transition-colors hover:bg-accent"
            >
              <RotateCw className="size-4" />
              Ya lo instalé/inicié, reintentar
            </button>
          </div>
        </div>
      )}

      {vista.paso === "sin-emparejar" && (
        <div className="flex flex-col gap-3">
          <p className="text-sm text-muted-foreground">
            Agente detectado. Conéctalo a esta cuenta para imprimir en silencio.
          </p>
          <div>
            <Button onClick={conectar} disabled={ocupado} className="h-11 gap-2">
              <Plug className="size-4" />
              {ocupado ? "Conectando…" : "Conectar"}
            </Button>
          </div>
        </div>
      )}

      {vista.paso === "elegir" && (
        <div className="flex flex-col gap-3">
          <p className="text-sm text-muted-foreground">Elige por dónde imprime esta caja.</p>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setTransporteSel("usb")}
              className={cn(
                "flex h-11 items-center justify-center gap-2 rounded-md border text-sm transition-colors",
                transporteSel === "usb"
                  ? "border-primary bg-accent text-foreground"
                  : "border-border text-muted-foreground hover:bg-accent",
              )}
            >
              <Usb className="size-4" />
              USB
            </button>
            <button
              type="button"
              onClick={() => setTransporteSel("red")}
              className={cn(
                "flex h-11 items-center justify-center gap-2 rounded-md border text-sm transition-colors",
                transporteSel === "red"
                  ? "border-primary bg-accent text-foreground"
                  : "border-border text-muted-foreground hover:bg-accent",
              )}
            >
              <Wifi className="size-4" />
              Red
            </button>
          </div>

          {transporteSel === "usb" ? (
            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between">
                <label className="text-xs text-muted-foreground">Impresora instalada</label>
                <button
                  type="button"
                  onClick={actualizarLista}
                  disabled={ocupado}
                  className="mono inline-flex items-center gap-1 text-[11px] text-muted-foreground transition-colors hover:text-foreground"
                >
                  <RotateCw className="size-3" />
                  Actualizar
                </button>
              </div>
              {impresoras.length === 0 ? (
                <p className="mono text-[11px] text-muted-foreground">
                  Sin impresoras instaladas en Windows. Instala el driver y pulsa Actualizar.
                </p>
              ) : (
                <div className="flex max-h-48 flex-col gap-1 overflow-y-auto">
                  {impresoras.map((nombre) => (
                    <button
                      key={nombre}
                      type="button"
                      onClick={() => setUsbSel(nombre)}
                      className={cn(
                        "flex items-center justify-between gap-2 rounded-md border px-3 py-2.5 text-left text-sm transition-colors",
                        usbSel === nombre ? "border-primary bg-accent" : "border-border hover:bg-accent",
                      )}
                    >
                      <span className="truncate">{nombre}</span>
                      {usbSel === nombre && <Check className="size-4 shrink-0 text-primary" />}
                    </button>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <label className="flex flex-col gap-1 text-xs text-muted-foreground">
              IP de la impresora de red (puerto 9100)
              <Input
                value={ip}
                onChange={(e) => setIp(e.target.value)}
                inputMode="decimal"
                placeholder="192.168.1.50"
                className="h-11 font-mono text-sm"
              />
            </label>
          )}

          {/* Ancho de papel: SIEMPRE se elige aquí, como parte de conectar la
              impresora — es un ajuste por instalación (cada tienda/impresora
              trae su rollo), no un valor fijo de la plataforma. */}
          <div className="flex flex-col gap-2">
            <label className="text-xs text-muted-foreground">Ancho de papel</label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setAnchoPapelSel(58)}
                className={cn(
                  "flex h-11 items-center justify-center gap-2 rounded-md border text-sm transition-colors",
                  anchoPapelSel === 58
                    ? "border-primary bg-accent text-foreground"
                    : "border-border text-muted-foreground hover:bg-accent",
                )}
              >
                58 mm
              </button>
              <button
                type="button"
                onClick={() => setAnchoPapelSel(80)}
                className={cn(
                  "flex h-11 items-center justify-center gap-2 rounded-md border text-sm transition-colors",
                  anchoPapelSel === 80
                    ? "border-primary bg-accent text-foreground"
                    : "border-border text-muted-foreground hover:bg-accent",
                )}
              >
                80 mm
              </button>
            </div>
          </div>

          <div className="flex gap-2">
            <Button onClick={guardarImpresora} disabled={ocupado} className="h-11 flex-1">
              {ocupado ? "Guardando…" : "Guardar impresora"}
            </Button>
            {config.etiquetaImpresora && (
              <button
                type="button"
                onClick={() => setVista({ paso: "listo", impresoras })}
                className="h-11 rounded-md border border-border px-4 text-sm text-muted-foreground transition-colors hover:bg-accent"
              >
                Cancelar
              </button>
            )}
          </div>
        </div>
      )}

      {vista.paso === "listo" && (
        <div className="flex flex-col gap-3">
          <div className="flex items-center gap-2">
            <span className="flex size-8 items-center justify-center rounded-full border border-success/40 bg-success/10 text-success">
              <Check className="size-4" />
            </span>
            <div>
              <p className="text-sm font-medium">Impresora conectada</p>
              <p className="mono text-[11px] text-muted-foreground">
                {config.transporte === "red" ? "Red · " : "USB · "}
                {config.etiquetaImpresora}
                {config.anchoPapel && ` · ${config.anchoPapel}mm`}
              </p>
            </div>
          </div>
          <div>
            <button
              type="button"
              onClick={cambiar}
              className="inline-flex h-11 items-center gap-2 rounded-md border border-border px-4 text-sm text-muted-foreground transition-colors hover:bg-accent"
            >
              <RotateCw className="size-4" />
              Cambiar
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
