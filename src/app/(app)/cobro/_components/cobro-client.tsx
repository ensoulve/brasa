"use client";
// Cobro de mostrador (Sprint 3 · E2): el carrito vive en este componente —
// solo el cobro final toca la base (server action crearVenta -> RPC atómico).
// Escaneo = el cajero teclea/lee el código y presiona Enter (lector = teclado).
// Búsqueda por nombre/marca/código sobre el catálogo ya cargado (sin red por
// artículo, igual patrón que /catalogo) para cumplir la meta de ≤ 8 s.
//
// Sprint 7 (Crédito): "Crédito" es una forma de pago más. Exige elegir cliente,
// muestra su saldo + límite, permite pagar una parte en efectivo (pago mixto) y
// pide confirmación si la venta rebasa el límite. El RPC recalcula y revalida
// todo del lado servidor (nunca confía en el total ni en el saldo del cliente).

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { flushSync } from "react-dom";
import Link from "next/link";
import {
  ScanLine, Search, Plus, Minus, X, Banknote, CreditCard,
  ArrowLeftRight, Check, ArrowLeft, Printer, MessageSquare, NotebookPen, UserRound, Tags,
  Clock, Layers, CircleAlert, ArrowDownUp,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { ErrorBanner } from "@/components/ui/error-banner";
import { EstadoVacio } from "@/components/ui/estado-vacio";
import { Input } from "@/components/ui/input";
import { MoneyInput } from "@/components/ui/money-input";
import { cn } from "@/lib/utils";
import { esCodigoBarras } from "@/lib/barcode";
import { formatPeso, parsePeso } from "@/lib/catalogo/formato";
import { buscarPorBarcode } from "@/lib/catalogo/actions";
import { crearVenta, type LineaCarritoInput, type PagoInput } from "@/lib/cobro/actions";
import { resolverNivelId, nivelPorId, siguienteNivelManual, type NivelManual } from "@/lib/cobro/precio-nivel";
import { encolarVenta, esErrorDeRed } from "@/lib/offline/cola";
import { registrarVentaLocal } from "@/lib/offline/turno-local";
import { reproducirSonidoError } from "@/lib/cobro/sonido";
import { calcularPagoMixto, siguienteFormaLibre, FORMAS_REALES, type FilaPagoMixto, type FormaReal, type ResultadoPagoMixto } from "@/lib/cobro/pago-mixto";
import { imprimir } from "@/lib/impresion/imprimir";
import { construirTicket, type LineaTicket, type PagoTicket, type TicketVenta } from "@/lib/impresion/ticket";
import { useAgenteImpresion } from "@/lib/impresion/use-agente-impresion";
import { AgregarForm } from "../../catalogo/_components/agregar-form";
import { AgenteImpresionIndicador } from "./agente-impresion-indicador";
import { AyudaAtajos } from "./ayuda-atajos";
import { CampoBusqueda, type CampoBusquedaHandle } from "./campo-busqueda";
import { DialogoAparcar } from "./dialogo-aparcar";
import { ProductoLibre } from "./producto-libre";
import { MovimientoCajaDialogo } from "./movimiento-caja-dialogo";
import { VerificadorPrecios } from "./verificador-precios";
import { TicketsEnEspera } from "./tickets-en-espera";
import { ReciboTermico } from "./recibo-termico";
import { KeyHint } from "@/components/ui/key-hint";
import { ATAJOS_COBRO } from "@/lib/cobro/atajos";
import {
  barrerCaducados,
  borrar as borrarEnEspera,
  guardar as guardarEnEspera,
  listar as listarEnEspera,
  siguienteNumero as siguienteNumeroEnEspera,
  type TicketEnEspera,
} from "@/lib/offline/en-espera";
import type { PrecioNivel, Producto, SaldoCliente } from "@/lib/types";
import type { FormaPagoCobro } from "@/lib/cobro/actions";
import { desenvolver, mensajeDeError } from "@/lib/acciones/resultado";

// Da por caída la conexión si el servidor no responde en este tiempo — cubre
// el caso "wifi conectado pero sin internet real", donde navigator.onLine
// sigue en true pero cualquier petición se queda colgada.
const TIMEOUT_RED_MS = 8_000;

function conTimeout<T>(promesa: Promise<T>, ms: number): Promise<T> {
  return Promise.race([
    promesa,
    new Promise<never>((_, reject) =>
      setTimeout(() => reject(new DOMException("Tiempo de espera agotado.", "AbortError")), ms),
    ),
  ]);
}

// "cantidad*código" (Sprint 8, paridad Eleventa §9.1: ej. "5*7501055300114"
// agrega 5 piezas de un jalón). Solo enteros positivos antes del "*" —
// decimales (peso) no matchean esta regex a propósito, caen al camino normal
// de código/texto de abajo y truenan como "no encontrado" (el peso se sigue
// capturando como hoy: agregar el producto y teclear los kg en su renglón).
const CANTIDAD_CODIGO_RE = /^(\d+)\s*\*\s*(.+)$/;

function parseCantidadCodigo(raw: string): { cantidad: number; codigo: string; conMultiplicador: boolean } {
  const texto = raw.trim();
  const m = texto.match(CANTIDAD_CODIGO_RE);
  if (!m) return { cantidad: 1, codigo: texto, conMultiplicador: false };
  return { cantidad: parseInt(m[1], 10), codigo: m[2].trim(), conMultiplicador: true };
}

// Sprint 18 · C4: se observó un eco de ~50 caracteres dentro del mensaje de
// "no encontrado" (el término tecleado, repetido tal cual) — se trunca antes
// de insertarlo en el mensaje, nunca el mensaje completo.
function truncarTermino(s: string, max = 24): string {
  return s.length > max ? `${s.slice(0, max)}…` : s;
}

// A diferencia de las F-keys/Enter/Esc (nunca insertan texto), "?" SÍ es un
// carácter imprimible — el listener global de abajo solo la trata como
// atajo de ayuda cuando el foco NO está en un campo de texto (si no, un
// cajero buscando "¿tiene salsa?" abriría el modal a medio tecleo).
function estaEnCampoDeTexto(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || target.isContentEditable;
}

// Escáner sin foco (Sprint 21 · A). El lector de código de barras es un
// teclado que teclea rapidísimo y termina con Enter: si el foco no está en un
// campo de texto, esas teclas se pierden en silencio. Una tecla "de texto" es
// un carácter imprimible sin Ctrl/Cmd/Alt (AltGr sí: en teclado español "@" es
// AltGr+2 y el navegador lo reporta con Ctrl+Alt). El espacio no cuenta: con
// el foco en un botón, el espacio lo activa y eso no debe cambiar.
function esTeclaDeTexto(e: KeyboardEvent): boolean {
  if (e.key.length !== 1 || e.key === " " || e.isComposing || e.metaKey) return false;
  return (!e.ctrlKey && !e.altKey) || e.getModifierState("AltGraph");
}

// Widgets que usan letras por su cuenta (búsqueda por primera letra en menús
// y listas) o modales que atrapan el teclado: ahí el tecleo no se toca.
const SELECTOR_TECLADO_PROPIO = '[role="dialog"], [role="alertdialog"], [role="menu"], [role="menubar"], [role="listbox"]';
function hayTecladoPropio(target: EventTarget | null): boolean {
  if (target instanceof Element && target.closest(SELECTOR_TECLADO_PROPIO)) return true;
  return document.querySelector('[role="dialog"], [role="alertdialog"]') !== null;
}

// Exportado (Sprint 12): el snapshot de un ticket en espera guarda un
// `carrito: CarritoLinea[]` tal cual — en-espera.ts necesita el tipo.
export interface CarritoLinea {
  producto: Producto;
  cantidad: number;
  cantidadStr?: string;
  // Estado del nivel de precio de este renglón (Sprint 9B). undefined = AUTO
  // (el nivel se elige por la cantidad-umbral); null = Normal forzado a mano;
  // string = id de un precio_nivel forzado a mano. El resting state al agregar
  // es AUTO. Ver los helpers en @/lib/cobro/precio-nivel.
  nivelManual: NivelManual;
  // Producto común (Sprint 14): true si esta línea viene del modal "Producto
  // libre", no del catálogo. `producto` de arriba es entonces un objeto
  // SINTÉTICO (id "generico:<uuid>", niveles:[], existencia:0) — solo para
  // reusar el render/edición del carrito sin bifurcar toda la pantalla; este
  // flag es lo único que el resto del código necesita mirar (ver dónde se
  // arma `lineas` para crearVenta, más abajo).
  generico?: boolean;
}

// Helpers de nivel por línea (envuelven los helpers puros de precio-nivel.ts con
// la forma CarritoLinea; a nivel de módulo para no re-crearse por render). El
// nivel se RESUELVE de la cantidad actual: en modo auto puede saltar solo al
// cambiar las piezas. El precio realmente cobrado lo recalcula el servidor
// (crear_venta); esto es solo el espejo local para el total y el ticket.

// nivel_id a enviar (o null = Normal): en manual, lo forzado tal cual; en auto,
// el que la cantidad dispare.
function nivelIdDeLinea(l: CarritoLinea): string | null {
  return resolverNivelId(l.producto, l.cantidad, l.nivelManual);
}

// El PrecioNivel resuelto del renglón, o null si es Normal (o si el id forzado
// ya no existe en la copia del producto — cae a Normal en el espejo; el servidor
// TRUENA al cobrarlo, comportamiento buscado offline, caso-borde #1 del plan).
function nivelDeLinea(l: CarritoLinea): PrecioNivel | null {
  return nivelPorId(l.producto, nivelIdDeLinea(l));
}

// Precio unitario aplicado (centavos): el del nivel resuelto, o el normal.
// Exportado (Sprint 12): tickets-en-espera.tsx la reusa para el total/vista
// previa de un ticket aparcado, sin duplicar la lógica de niveles.
export function precioUnitAplicado(l: CarritoLinea): number {
  const nivel = nivelDeLinea(l);
  return nivel ? nivel.precio : (l.producto.precio ?? 0);
}

type Step = "carrito" | "pago" | "ticket";

// Formas de pago del cobro (incluye 'credito', que NO es un FormaPago del libro
// `pago` — ver crear_venta()).
const FORMAS: { value: FormaPagoCobro; label: string; icon: typeof Banknote }[] = [
  { value: "efectivo", label: "Efectivo", icon: Banknote },
  { value: "tarjeta", label: "Tarjeta", icon: CreditCard },
  { value: "transferencia", label: "Transferencia", icon: ArrowLeftRight },
  { value: "credito", label: "Crédito", icon: NotebookPen },
];

const FORMA_LABEL: Record<FormaPagoCobro, string> = {
  efectivo: "Efectivo",
  tarjeta: "Tarjeta",
  transferencia: "Transferencia",
  credito: "Crédito",
};

// Billetes comunes en México para el teclado rápido de "recibido".
const BILLETES = [5000, 10000, 20000, 50000]; // centavos: $50, $100, $200, $500

interface Props {
  productosIniciales: Producto[];
  clientesIniciales: SaldoCliente[]; // con saldo (Sprint 7)
  negocio: string;       // sesion.tenant.nombre — header del ticket
  cajero: string | null; // sesion.nombre
  usuarioId: string;     // sesion.id — entradas/salidas solo de quien abrió el turno o del dueño
  esDueno: boolean;
}

export function CobroClient({ productosIniciales, clientesIniciales, negocio, cajero, usuarioId, esDueno }: Props) {
  const [productos, setProductos]   = useState(productosIniciales);
  const [clientes, setClientes]     = useState(clientesIniciales);
  const [carrito, setCarrito]       = useState<CarritoLinea[]>([]);
  const [query, setQuery]           = useState("");
  // Dropdown de sugerencias por teclado (Sprint 8 cierre): índice resaltado
  // (↑/↓ lo mueven, Enter agrega ese) y "cerradas" para que Esc oculte la
  // lista SIN borrar lo tecleado (distinto de vaciar `query`).
  const [resaltado, setResaltado]   = useState(0);
  const [sugerenciasCerradas, setSugerenciasCerradas] = useState(false);
  const [buscandoCodigo, setBuscandoCodigo] = useState(false);
  const [altaBarcode, setAltaBarcode]       = useState<string | null>(null);
  const [confirmarCancelar, setConfirmarCancelar] = useState(false);
  // Overlay de ayuda de atajos ("?", auditoría 8-jul) — único modal de
  // verdad de la pantalla; mientras está abierto, el listener global de
  // abajo se calla por completo y le cede el teclado (ver AyudaAtajos).
  const [ayudaAbierta, setAyudaAbierta] = useState(false);
  // Sprint 14: "Producto libre" (Parte A) y "Consultar precio" (Parte B) —
  // mismo patrón de modal real que AyudaAtajos/DialogoAparcar (ver el guard
  // del teclado global más abajo).
  const [productoLibreAbierto, setProductoLibreAbierto] = useState(false);
  const [verificadorAbierto, setVerificadorAbierto] = useState(false);
  // Sprint 21 · B: entrada/salida de efectivo sin salir de Cobro.
  const [movCajaAbierto, setMovCajaAbierto] = useState(false);

  const [step, setStep]             = useState<Step>("carrito");
  const [pagoForma, setPagoForma]   = useState<FormaPagoCobro | null>(null);
  const [recibidoStr, setRecibidoStr] = useState("");
  // Pago mixto (Sprint 21 · C): null = una sola forma (el caso de siempre,
  // sin pasos extra); con filas = dos o tres formas reales que suman el total.
  const [filasMixtas, setFilasMixtas] = useState<FilaPagoMixto[] | null>(null);
  const [pending, startTransition]  = useTransition();
  const [error, setError]           = useState<string | null>(null);

  // Resalte del renglón recién agregado (Sprint 18 · C1): ~600ms de borde
  // --success para que el ojo lo encuentre sin dejar estado permanente ni
  // mover el layout (border-2 border-transparent en reposo, mismo box-model
  // siempre — solo cambia el color). El timeout se reinicia con cada
  // agregado nuevo, no se acumulan.
  const [renglonNuevoId, setRenglonNuevoId] = useState<string | null>(null);
  const renglonNuevoTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  function marcarRenglonNuevo(productoId: string) {
    if (renglonNuevoTimeoutRef.current) clearTimeout(renglonNuevoTimeoutRef.current);
    setRenglonNuevoId(productoId);
    renglonNuevoTimeoutRef.current = setTimeout(() => setRenglonNuevoId(null), 600);
  }
  useEffect(() => {
    return () => {
      if (renglonNuevoTimeoutRef.current) clearTimeout(renglonNuevoTimeoutRef.current);
    };
  }, []);

  // "Código no encontrado" (Sprint 18 · C2/C3/C4): único caso de error de
  // escaneo que suena — el escáner ya beepea al LEER el código, esto avisa
  // que el POS no lo encontró, que es un caso distinto. Término truncado
  // para no repetir un eco largo dentro del mensaje.
  function reportarNoEncontrado(code: string) {
    setError(`No se encontró "${truncarTermino(code)}" en el catálogo.`);
    reproducirSonidoError();
    // Sprint 21 · A: el foco regresa al buscador (pudo estar en la lupa) con
    // el texto seleccionado, así el siguiente escaneo lo reemplaza en vez de
    // pegarse detrás del código que no existe.
    inputRef.current?.seleccionarTodo();
  }

  // ---- crédito (Sprint 7) ----------------------------------------------------
  const [clienteSel, setClienteSel]     = useState<SaldoCliente | null>(null);
  const [clienteQuery, setClienteQuery] = useState("");
  const [abonoAhoraStr, setAbonoAhoraStr] = useState(""); // pago mixto: parte en efectivo
  const [confirmarSobregiro, setConfirmarSobregiro] = useState(false);
  // Mismo patrón de dropdown por teclado que el buscador de producto (Sprint 8 cierre).
  const [clienteResaltado, setClienteResaltado] = useState(0);
  const [clienteListaCerrada, setClienteListaCerrada] = useState(false);

  // El detalle de líneas para el ticket sale del propio `carrito` (no se
  // limpia hasta "Nueva venta"), así que aquí solo guardamos lo que cambia.
  const [ticket, setTicket] = useState<{
    folio: string;
    total: number;
    pagos: PagoTicket[];
    aCredito: boolean;
    clienteNombre: string | null;
    saldoNuevo: number | null;
    pendienteSync: boolean;
  } | null>(null);

  // Impresión (Sprint 6 · paso 1/6, ver docs/03-tecnico/Arquitectura_de_Impresion.md).
  const [ultimoTicket, setUltimoTicket] = useState<TicketVenta | null>(null);
  const [reciboActual, setReciboActual] = useState<TicketVenta | null>(null);
  const [solicitudImpresion, setSolicitudImpresion] = useState(0);
  const [telefono, setTelefono] = useState("");

  // ---- ventas en espera (Sprint 12) ------------------------------------------
  // Puro estado de cliente en IndexedDB — aparcar NUNCA llama crear_venta ni
  // toca ningún store de dinero/inventario (ver en-espera.ts). ticketActivo*
  // es null/undefined cuando el carrito actual nace desde cero; se llena al
  // recuperar un ticket (o tras aparcar uno nuevo por primera vez), para que
  // volver a aparcar actualice el MISMO registro en vez de duplicarlo.
  const [enEspera, setEnEspera] = useState<TicketEnEspera[]>([]);
  const [ticketActivoId, setTicketActivoId] = useState<string | null>(null);
  const [ticketActivoNombre, setTicketActivoNombre] = useState<string | undefined>(undefined);
  const [ticketActivoNumero, setTicketActivoNumero] = useState<number | null>(null);
  const [ticketActivoCreadoEn, setTicketActivoCreadoEn] = useState<number | null>(null);
  const [modalEsperaAbierto, setModalEsperaAbierto] = useState(false);
  const [dialogoNombreAbierto, setDialogoNombreAbierto] = useState(false);

  // Barrido de caducidad + primera carga de la lista al entrar a /cobro.
  useEffect(() => {
    (async () => {
      await barrerCaducados();
      setEnEspera(await listarEnEspera());
    })();
  }, []);

  function enviarWhatsApp() {
    if (!ultimoTicket) return;
    const limpio = telefono.replace(/\D/g, "");
    if (limpio.length !== 10) return;
    const mensaje = formatearTicketWhatsApp(ultimoTicket);
    const url = `https://wa.me/52${limpio}?text=${encodeURIComponent(mensaje)}`;
    window.open(url, "_blank");
  }

  const { conectado: agenteConectado, necesitaActualizar: agenteDesactualizado, probarConexion: probarConexionAgente } = useAgenteImpresion();

  // El buscador es un contenteditable (ver campo-busqueda.tsx), no un
  // <input>: el ref expone focus()/clear(), que es todo lo que usa esta
  // pantalla.
  const inputRef = useRef<CampoBusquedaHandle>(null);
  // Campo de teléfono (WhatsApp, paso "ticket") — mismo contrato que
  // inputRef: solo se usa focus() (clic en la etiqueta, ver el <label> más abajo).
  const telefonoRef = useRef<CampoBusquedaHandle>(null);
  // Botones de forma de pago (Sprint 8): foco nativo real (roving), no un
  // "resaltado" solo visual — así Enter/Espacio confirman por comportamiento
  // nativo del <button> y el anillo de foco es el mismo que usa el resto del
  // sistema de diseño, sin reinventar accesibilidad a mano.
  const formaBtnRefs = useRef<(HTMLButtonElement | null)[]>([]);
  // Dropdown de producto/cliente (Sprint 8 cierre): para hacer scrollIntoView
  // del renglón resaltado cuando la lista no cabe entera.
  const sugerenciaRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const clienteRefs = useRef<(HTMLButtonElement | null)[]>([]);
  // Carrito por teclado (Sprint 8 cierre): foco nativo real por renglón
  // (mismo patrón de roving focus que formaBtnRefs) + ref al input de kg de
  // los renglones "por peso" (Enter en el renglón lo enfoca para teclear).
  const carritoRowRefs = useRef<(HTMLLIElement | null)[]>([]);
  const pesoInputRefs = useRef<(HTMLInputElement | null)[]>([]);
  // A qué renglón devolver el foco tras borrar uno con Supr/"−" (el nodo
  // borrado desaparece del DOM, no hay a quién refocar hasta el próximo
  // render). Es un ref, no estado: escribirlo no dispara re-render, así que
  // limpiarlo en el efecto de abajo no cae en la regla "no llames setState
  // dentro de un efecto" (react-hooks/set-state-in-effect).
  const focoPendienteRef = useRef<number | null>(null);

  function dispararImpresion(ticketAImprimir: TicketVenta) {
    setReciboActual(ticketAImprimir);
    setSolicitudImpresion((n) => n + 1);
  }

  useEffect(() => {
    if (solicitudImpresion === 0) return;
    if (reciboActual) imprimir(reciboActual);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [solicitudImpresion]);

  // Baja/actualiza el saldo local del cliente tras una venta a crédito, para
  // que una segunda venta en la misma sesión vea el saldo ya movido (el
  // servidor es la verdad; esto es solo para el UX inmediato).
  function ajustarSaldoLocal(clienteId: string, delta: number) {
    setClientes((prev) =>
      prev.map((c) => (c.cliente_id === clienteId ? { ...c, saldo: c.saldo + delta } : c)),
    );
    setClienteSel((prev) =>
      prev && prev.cliente_id === clienteId ? { ...prev, saldo: prev.saldo + delta } : prev,
    );
  }

  // ---- búsqueda en memoria (catálogo ya cargado) -----------------------------
  // El prefijo "cantidad*" (Sprint 8) se despoja ANTES de filtrar, para que
  // escribir "5*coca" siga mostrando sugerencias de "coca" en vez de nada.
  // La dependencia del memo sigue siendo "query" (el estado en sí, no un
  // valor derivado) para que el compilador de React pueda preservar la
  // memoización; el parseo se repite adentro, es barato.
  const resultados = useMemo(() => {
    const q = parseCantidadCodigo(query).codigo.toLowerCase();
    if (!q) return [];
    return productos
      .filter(
        (p) =>
          p.nombre.toLowerCase().includes(q) ||
          (p.marca ?? "").toLowerCase().includes(q) ||
          (p.codigo_barras ?? "").includes(q),
      )
      .slice(0, 8);
  }, [productos, query]);

  const { cantidad: cantidadTecleada, conMultiplicador } = parseCantidadCodigo(query);

  // Visibilidad del dropdown de sugerencias (Sprint 8 cierre): separado de
  // "hay resultados" porque Esc lo cierra sin tocar `query` — reabre solo al
  // volver a teclear (ver onChange del input de escaneo).
  const dropdownVisible = query.trim() !== "" && resultados.length > 0 && !sugerenciasCerradas;

  useEffect(() => {
    sugerenciaRefs.current[resaltado]?.scrollIntoView({ block: "nearest" });
  }, [resaltado]);

  // Carrito por teclado (Sprint 8 cierre): re-enfoca tras borrar un renglón
  // con Supr/"−" — corre en cada cambio de `carrito` pero es no-op salvo que
  // handleCarritoKeyDown haya marcado un destino; para las demás mutaciones
  // (agregar, +, cambiar cantidad) el ref sigue en null y el efecto no hace nada.
  useEffect(() => {
    if (focoPendienteRef.current == null) return;
    const idx = focoPendienteRef.current;
    focoPendienteRef.current = null;
    const destino = idx >= 0 ? carritoRowRefs.current[idx] : null;
    (destino ?? inputRef.current)?.focus();
  }, [carrito]);

  const clientesFiltrados = useMemo(() => {
    const q = clienteQuery.trim().toLowerCase();
    if (!q) return clientes.slice(0, 8);
    return clientes
      .filter(
        (c) =>
          c.nombre.toLowerCase().includes(q) ||
          (c.telefono ?? "").includes(q),
      )
      .slice(0, 8);
  }, [clientes, clienteQuery]);

  useEffect(() => {
    clienteRefs.current[clienteResaltado]?.scrollIntoView({ block: "nearest" });
  }, [clienteResaltado]);

  const totalCentavos = useMemo(
    () => carrito.reduce((acc, l) => acc + precioUnitAplicado(l) * l.cantidad, 0),
    [carrito],
  );
  const totalArticulos = useMemo(
    () => carrito.reduce((acc, l) => acc + l.cantidad, 0),
    [carrito],
  );

  // ---- carrito ----------------------------------------------------------------
  // cantidadExtra (Sprint 8): cuántas piezas agrega esta llamada — 1 por
  // default (escaneo/clic normal), o n cuando viene de "cantidad*código". No
  // aplica a productos por peso (su cantidad siempre se captura en kg en el
  // renglón, nunca por este atajo — ver parseCantidadCodigo).
  function agregarProducto(p: Producto, cantidadExtra: number = 1) {
    if (p.precio == null) {
      setError(`"${p.nombre}" no tiene precio fijado — edítalo en Catálogo antes de venderlo.`);
      return;
    }
    setError(null);
    setCarrito((prev) => {
      const existe = prev.find((l) => l.producto.id === p.id);
      if (existe) {
        return prev.map((l) => {
          if (l.producto.id === p.id) {
            const num = p.vendido_por === "peso" ? l.cantidad : l.cantidad + cantidadExtra;
            return { ...l, cantidad: num, cantidadStr: String(num) };
          }
          return l;
        });
      }
      // nivelManual: undefined = AUTO (resting state 9B — el nivel lo elige la cantidad).
      return [...prev, { producto: p, cantidad: p.vendido_por === "peso" ? 0 : cantidadExtra, cantidadStr: p.vendido_por === "peso" ? "" : String(cantidadExtra), nivelManual: undefined }];
    });
    marcarRenglonNuevo(p.id);
    setQuery("");
    inputRef.current?.focus();
  }

  // Producto común (Sprint 14, Parte A): agrega una línea SIN pasar por el
  // catálogo — descripción/cantidad/precio los captura el cajero en el modal
  // ProductoLibre (que ya validó los mismos topes que crear_venta()). Se
  // modela como un Producto sintético (id único, niveles:[], vendido_por:
  // 'unidad') para reusar el render/edición del carrito; nunca se fusiona con
  // una línea existente — cada alta es su propio renglón.
  function agregarProductoLibre(descripcion: string, precioUnitario: number, cantidad: number) {
    const ahora = new Date().toISOString();
    const producto: Producto = {
      id: `generico:${crypto.randomUUID()}`,
      tenant_id: "",
      codigo_barras: null,
      nombre: descripcion,
      marca: null,
      presentacion: null,
      categoria: null,
      unidad_venta: "pieza",
      precio: precioUnitario,
      costo: null,
      activo: true,
      vendido_por: "unidad",
      existencia: 0,
      stock_minimo: null,
      niveles: [],
      created_at: ahora,
      updated_at: ahora,
    };
    setCarrito((prev) => [...prev, { producto, cantidad, cantidadStr: String(cantidad), nivelManual: undefined, generico: true }]);
    marcarRenglonNuevo(producto.id);
    setProductoLibreAbierto(false);
  }

  // Guardia compartida: la sintaxis "cantidad*código" no aplica a productos
  // por peso (su cantidad son kg, no piezas) — usado en handleSubmitScan y en
  // el clic del dropdown de sugerencias.
  function intentarAgregarConCantidad(p: Producto, cantidad: number, conMultiplicador: boolean): boolean {
    if (conMultiplicador && p.vendido_por === "peso") {
      setError(`"${p.nombre}" se vende por peso — agrégalo y captura los kg en su renglón (no uses "cantidad*código").`);
      return false;
    }
    agregarProducto(p, cantidad);
    return true;
  }

  function cambiarCantidad(productoId: string, delta: number) {
    setCarrito((prev) =>
      prev
        .map((l) => {
          if (l.producto.id === productoId) {
            const num = Math.max(0, l.cantidad + delta);
            return { ...l, cantidad: num, cantidadStr: String(num) };
          }
          return l;
        })
        .filter((l) => l.cantidad > 0 || l.producto.vendido_por === "peso"),
    );
  }

  function fijarCantidadManual(productoId: string, str: string) {
    setCarrito((prev) =>
      prev.map((l) => {
        if (l.producto.id === productoId) {
          const num = parseFloat(str) || 0;
          return { ...l, cantidad: num, cantidadStr: str };
        }
        return l;
      })
    );
  }

  function limpiarLineaVacia() {
    setCarrito((prev) => prev.filter((l) => l.cantidad > 0));
  }

  // Cicla el estado de nivel del renglón (Sprint 9B): Auto → nivel₁ → … → nivelₙ
  // → Normal → Auto. Auto deja que la cantidad elija; forzar un nivel/Normal
  // ignora el umbral. El precio a cobrar lo recalcula el servidor por el
  // nivel_id resuelto que se envía; esto solo mueve el estado local.
  function ciclarNivelLinea(productoId: string) {
    setCarrito((prev) =>
      prev.map((l) => (l.producto.id === productoId ? { ...l, nivelManual: siguienteNivelManual(l.producto, l.nivelManual) } : l)),
    );
  }

  function eliminarLinea(productoId: string) {
    setCarrito((prev) => prev.filter((l) => l.producto.id !== productoId));
  }

  // Carrito por teclado (Sprint 8 cierre, paridad Eleventa "DEL Borrar
  // Art."): ↑/↓ mueven el foco nativo entre renglones (↑ en el primero
  // regresa al buscador), +/− ajustan cantidad en piezas (no aplica a
  // "peso" — su cantidad son kg, no piezas enteras; ahí Enter enfoca el
  // input de kg para teclear el valor). Supr borra el renglón completo.
  function handleCarritoKeyDown(e: React.KeyboardEvent<HTMLLIElement>, index: number, linea: CarritoLinea) {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      if (index < carrito.length - 1) carritoRowRefs.current[index + 1]?.focus();
      return;
    }
    if (e.key === "ArrowUp") {
      e.preventDefault();
      if (index === 0) inputRef.current?.focus();
      else carritoRowRefs.current[index - 1]?.focus();
      return;
    }
    if (e.key === "Delete") {
      e.preventDefault();
      focoPendienteRef.current = carrito.length > 1 ? Math.min(index, carrito.length - 2) : -1;
      eliminarLinea(linea.producto.id);
      return;
    }
    if (linea.producto.vendido_por !== "peso") {
      if (e.key === "+" || e.key === "=") {
        e.preventDefault();
        cambiarCantidad(linea.producto.id, 1);
        return;
      }
      if (e.key === "-") {
        e.preventDefault();
        // Igual que el botón "−" con mouse: bajar de 1 pieza borra el
        // renglón — hay que devolver el foco igual que con Supr.
        if (linea.cantidad <= 1) {
          focoPendienteRef.current = carrito.length > 1 ? Math.min(index, carrito.length - 2) : -1;
        }
        cambiarCantidad(linea.producto.id, -1);
        return;
      }
    } else if (e.key === "Enter") {
      e.preventDefault();
      // stopPropagation: sin cortar la burbuja, este Enter (buscador vacío +
      // carrito con artículos) también dispararía Cobrar en el listener
      // global — dos efectos por un solo tecleo.
      e.stopPropagation();
      pesoInputRefs.current[index]?.focus();
    }
  }

  // Buscador de cliente por teclado (Sprint 8 cierre) — mismo patrón que el
  // dropdown de producto. stopPropagation en Enter/Escape/flechas porque
  // este input vive dentro del paso "pago": sin cortar la burbuja, el
  // listener global de window también vería la tecla (Enter dispararía
  // confirmarCobro, Escape cancelaría todo el pago) además de esta acción
  // local — dos efectos por un solo tecleo.
  // El evento viene de un <div contenteditable> (campo-busqueda.tsx), no de
  // un <input> — mismo motivo que handleScanKeyDown: este handler nunca leyó
  // `e.currentTarget.value`, solo usa `clienteQuery`/`clientesFiltrados`.
  function handleClienteKeyDown(e: React.KeyboardEvent<HTMLDivElement>) {
    if (clienteListaCerrada) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      e.stopPropagation();
      if (clientesFiltrados.length > 0) setClienteResaltado((i) => (i + 1) % clientesFiltrados.length);
      return;
    }
    if (e.key === "ArrowUp") {
      e.preventDefault();
      e.stopPropagation();
      if (clientesFiltrados.length > 0) setClienteResaltado((i) => (i - 1 + clientesFiltrados.length) % clientesFiltrados.length);
      return;
    }
    if (e.key === "Enter" && clientesFiltrados.length > 0) {
      e.preventDefault();
      e.stopPropagation();
      const elegido = clientesFiltrados[Math.min(clienteResaltado, clientesFiltrados.length - 1)];
      setClienteSel(elegido);
      setClienteQuery("");
      setConfirmarSobregiro(false);
      return;
    }
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      setClienteListaCerrada(true);
    }
  }

  // ---- ventas en espera (Sprint 12): aparcar/recuperar ------------------------
  // Guarda el snapshot actual (carrito/cliente/teléfono) en el store en
  // espera — función de bajo nivel, NO toca el estado del carrito (aparcar lo
  // vacía después; recuperar lo reemplaza con el ticket entrante, sin vaciarlo
  // primero). Reusa id/numero/creadoEn si el carrito activo ya venía de un
  // ticket (aparcar de nuevo actualiza el MISMO registro, no crea uno nuevo).
  async function aparcarSnapshot(nombre: string | undefined): Promise<void> {
    const id = ticketActivoId ?? crypto.randomUUID();
    const numero = ticketActivoNumero ?? (await siguienteNumeroEnEspera());
    const creadoEn = ticketActivoCreadoEn ?? Date.now();
    await guardarEnEspera({
      id,
      numero,
      nombre: nombre?.trim() || undefined,
      creadoEn,
      carrito,
      clienteId: clienteSel?.cliente_id ?? null,
      telefono,
    });
    setEnEspera(await listarEnEspera());
  }

  // Aparcar de verdad: guarda + vacía el carrito activo. `nombre` ya viene
  // resuelto (del diálogo, o reusado si el ticket activo ya tenía uno).
  async function guardarAparcado(nombre: string | undefined) {
    setDialogoNombreAbierto(false);
    try {
      await aparcarSnapshot(nombre);
    } catch (e) {
      setError(mensajeDeError(e, "No se pudo aparcar el ticket."));
      return;
    }
    setCarrito([]);
    setClienteSel(null);
    setClienteQuery("");
    setTelefono("");
    setQuery("");
    setTicketActivoId(null);
    setTicketActivoNombre(undefined);
    setTicketActivoNumero(null);
    setTicketActivoCreadoEn(null);
    inputRef.current?.focus();
  }

  // Botón "En espera": si el ticket activo ya tiene nombre, no vuelve a
  // preguntar (reusa el mismo); si no, pide uno opcional antes de guardar.
  function iniciarAparcar() {
    if (carrito.length === 0) return;
    if (ticketActivoNombre) {
      void guardarAparcado(ticketActivoNombre);
      return;
    }
    setDialogoNombreAbierto(true);
  }

  // Recuperar un ticket de la lista: si había un carrito activo SIN aparcar,
  // se aparca solo primero (nunca se pierde en silencio) antes de reemplazarlo.
  async function recuperarTicket(t: TicketEnEspera) {
    if (carrito.length > 0) {
      try {
        await aparcarSnapshot(ticketActivoNombre);
      } catch (e) {
        setError(mensajeDeError(e, "No se pudo aparcar el ticket activo antes de cambiar."));
        return;
      }
    }
    setCarrito(t.carrito);
    setTelefono(t.telefono);
    setClienteSel(t.clienteId ? clientes.find((c) => c.cliente_id === t.clienteId) ?? null : null);
    setTicketActivoId(t.id);
    setTicketActivoNombre(t.nombre);
    setTicketActivoNumero(t.numero);
    setTicketActivoCreadoEn(t.creadoEn);
    setModalEsperaAbierto(false);
    await borrarEnEspera(t.id);
    setEnEspera(await listarEnEspera());
    setQuery("");
    inputRef.current?.focus();
  }

  // Ticket recuperado que se cobra o se cancela: ya no queda "activo" — se
  // borra del store en espera (nunca deja un fantasma) y se limpia el estado.
  // Si no venía de un ticket recuperado (ticketActivoId es null), es no-op.
  function limpiarTicketActivoSiHabia() {
    const id = ticketActivoId;
    setTicketActivoId(null);
    setTicketActivoNombre(undefined);
    setTicketActivoNumero(null);
    setTicketActivoCreadoEn(null);
    if (!id) return;
    void (async () => {
      await borrarEnEspera(id);
      setEnEspera(await listarEnEspera());
    })();
  }

  function cancelarVenta() {
    if (!confirmarCancelar) {
      setConfirmarCancelar(true);
      return;
    }
    setCarrito([]);
    setConfirmarCancelar(false);
    setError(null);
    setQuery("");
    limpiarTicketActivoSiHabia();
    inputRef.current?.focus();
  }

  // ---- escaneo / búsqueda -------------------------------------------------------
  async function handleSubmitScan() {
    const raw = query.trim();
    if (!raw) return;
    setError(null);

    // "cantidad*código" (Sprint 8) — ej. "5*7501055300114". Si el prefijo no
    // parsea a un entero positivo con algo después del "*", se avisa en vez
    // de tragárselo en silencio (evita, p. ej., "0*7501..." agregando 0 piezas).
    const { cantidad, codigo: code, conMultiplicador } = parseCantidadCodigo(raw);
    if (conMultiplicador && (cantidad <= 0 || !code)) {
      setError(`Escribe "cantidad*código" (ej. 5*7501055300114).`);
      return;
    }

    const exacto = productos.find((p) => p.codigo_barras === code);
    if (exacto) { intentarAgregarConCantidad(exacto, cantidad, conMultiplicador); return; }

    const esBarcode = esCodigoBarras(code);
    if (!esBarcode && resultados.length > 0) {
      // Respeta el renglón resaltado por ↑/↓ (default 0 = el primero, mismo
      // comportamiento de siempre si el cajero no tocó las flechas).
      const elegido = resultados[Math.min(resaltado, resultados.length - 1)] ?? resultados[0];
      intentarAgregarConCantidad(elegido, cantidad, conMultiplicador);
      return;
    }

    if (esBarcode) {
      setBuscandoCodigo(true);
      const enServidor = await buscarPorBarcode(code, { soloActivos: true }).catch(() => null);
      setBuscandoCodigo(false);
      if (enServidor) {
        setProductos((prev) => [...prev, enServidor]);
        intentarAgregarConCantidad(enServidor, cantidad, conMultiplicador);
        return;
      }
      if (conMultiplicador) {
        // El alta rápida por código nuevo asume una pieza (flujo normal); no
        // tiene sentido ofrecerla a medio "cantidad*código" sin producto aún.
        reportarNoEncontrado(code);
        return;
      }
      setAltaBarcode(code);
      return;
    }

    reportarNoEncontrado(code);
  }

  // Flechas/Enter/Esc en el dropdown de sugerencias (Sprint 8 cierre,
  // paridad Eleventa: hoy solo funcionaba con mouse).
  //
  // Enter es dueño único aquí (corrección 9-jul): con texto, agrega el
  // renglón resaltado vía handleSubmitScan (ya sabe la lógica de
  // "cantidad*código" / código exacto / alta rápida, no se duplica); con el
  // buscador VACÍO y carrito con artículos, cobra (pasa al paso de pago).
  // Un Enter dispara UNA sola de las dos — nunca agrega y cobra a la vez.
  // El evento viene de un <div contenteditable> (campo-busqueda.tsx), no de
  // un <input> — pero esta función nunca leyó `e.currentTarget.value`: el
  // texto tecleado siempre se lee del estado `query`, así que el cambio de
  // elemento no altera nada de la lógica de abajo.
  function handleScanKeyDown(e: React.KeyboardEvent<HTMLDivElement>) {
    if (dropdownVisible) {
      if (e.key === "ArrowDown") {
        e.preventDefault();
        setResaltado((i) => (i + 1) % resultados.length);
        return;
      }
      if (e.key === "ArrowUp") {
        e.preventDefault();
        setResaltado((i) => (i - 1 + resultados.length) % resultados.length);
        return;
      }
      if (e.key === "Escape") {
        e.preventDefault();
        setSugerenciasCerradas(true);
        return;
      }
    } else if (e.key === "ArrowDown" && !query.trim() && carrito.length > 0) {
      // Buscador vacío + sin sugerencias que navegar: ↓ entra al carrito
      // (Sprint 8 cierre, carrito operable por teclado).
      e.preventDefault();
      carritoRowRefs.current[0]?.focus();
      return;
    }
    if (e.key === "Enter") {
      e.preventDefault();
      if (query.trim()) {
        handleSubmitScan();
      } else if (carrito.length > 0) {
        irACobrar();
      }
    }
  }

  // ---- pago -------------------------------------------------------------------
  const montoRecibido = recibidoStr ? parsePeso(recibidoStr) : null;
  const cambio = montoRecibido != null ? montoRecibido - totalCentavos : null;
  // Cambio a entregar en el comprobante: solo en un cobro de una sola forma,
  // en efectivo y con monto recibido (en pago mixto o crédito no hay cambio).
  const pagoUnico = ticket?.pagos.length === 1 ? ticket.pagos[0] : null;
  const cambioTicket =
    pagoUnico && pagoUnico.forma === "efectivo" && pagoUnico.recibido != null && pagoUnico.cambio != null
      ? pagoUnico.cambio
      : null;

  const esCredito = pagoForma === "credito";
  // Parte en efectivo de un pago a crédito (pago mixto). Vacío = 0 (todo a crédito).
  const abonoAhora = esCredito && abonoAhoraStr.trim() ? (parsePeso(abonoAhoraStr) ?? 0) : 0;
  const creditoMonto = esCredito ? totalCentavos - abonoAhora : 0;
  const limiteCliente = clienteSel?.limite_credito ?? null;
  const saldoNuevoCliente = (clienteSel?.saldo ?? 0) + creditoMonto;
  const excedeLimite = esCredito && limiteCliente != null && saldoNuevoCliente > limiteCliente;
  const abonoAhoraValido = abonoAhora >= 0 && abonoAhora <= totalCentavos;

  const pagoMixto = filasMixtas ? calcularPagoMixto(totalCentavos, filasMixtas, parsePeso) : null;

  const puedeConfirmar = pagoMixto ? pagoMixto.ok :
    pagoForma != null &&
    (pagoForma === "efectivo"
      ? montoRecibido != null && montoRecibido >= totalCentavos
      : pagoForma === "credito"
        ? clienteSel != null && abonoAhoraValido && (!excedeLimite || confirmarSobregiro)
        : true); // tarjeta / transferencia

  // Efectivo llega ya elegido y con el monto exacto (revisión de diseño,
  // 9-dic-2026): casi toda venta de mostrador es en efectivo, y antes cada
  // una pedía un Enter extra solo para confirmar la forma. El foco cae en
  // "Recibido" (MoneyInput se enfoca y selecciona solo): Enter cobra exacto,
  // o se teclea el billete y Enter. Otra forma: clic, o Shift+Tab a la rejilla.
  function irACobrar() {
    setError(null);
    setPagoForma("efectivo");
    setRecibidoStr((totalCentavos / 100).toFixed(2));
    setFilasMixtas(null);
    setClienteSel(null);
    setClienteQuery("");
    setAbonoAhoraStr("");
    setConfirmarSobregiro(false);
    setClienteResaltado(0);
    setClienteListaCerrada(false);
    setStep("pago");
  }

  // Foco por default al entrar al paso "pago" (Sprint 8): el primer botón de
  // forma de pago recibe el foco real, para que flechas+Enter funcionen sin
  // que el cajero tenga que tocar Tab primero.
  // Con efectivo preseleccionado el foco lo toma "Recibido" (autoFocus del
  // MoneyInput); este efecto solo actúa si se entra al pago sin forma elegida.
  useEffect(() => {
    if (step === "pago" && pagoForma == null) formaBtnRefs.current[0]?.focus();
  }, [step, pagoForma]);

  // Navegación por flechas en la rejilla 2x2 de forma de pago (Sprint 8,
  // paridad Eleventa: "tecla o flechas+Enter"). Mueve el foco NATIVO al
  // siguiente botón — Enter/Espacio ya disparan su onClick por comportamiento
  // estándar de <button>, no hace falta código aparte para "confirmar".
  function handleFormaKeyDown(e: React.KeyboardEvent<HTMLButtonElement>, index: number) {
    const cols = 2;
    let next = index;
    if (e.key === "ArrowRight") next = (index + 1) % FORMAS.length;
    else if (e.key === "ArrowLeft") next = (index - 1 + FORMAS.length) % FORMAS.length;
    else if (e.key === "ArrowDown") next = (index + cols) % FORMAS.length;
    else if (e.key === "ArrowUp") next = (index - cols + FORMAS.length) % FORMAS.length;
    else return;
    e.preventDefault();
    formaBtnRefs.current[next]?.focus();
  }

  // imprimir: true = cobra e imprime (default, botón "Cobrar e imprimir" y
  // Enter); false = cobra SIN disparar la impresión automática (botón
  // "Cobrar sin imprimir", sin tecla) — el ticket sigue disponible para
  // reimprimir a mano desde el paso siguiente, solo se salta el auto-print
  // de este momento.
  function confirmarCobro(imprimir: boolean = true) {
    if (!pagoForma || !puedeConfirmar) return;
    setError(null);
    const forma = pagoForma;

    const lineas: LineaCarritoInput[] = carrito.map((l) =>
      l.generico
        ? {
            // Producto común (Sprint 14): el precio/descripción SÍ viajan del
            // cliente — única excepción al candado, acotada y validada de
            // nuevo por el servidor (ver crear_venta()). Nunca lleva nivel_id.
            generico: true as const,
            descripcion: l.producto.nombre,
            precio_unitario: l.producto.precio ?? 0,
            cantidad: l.cantidad,
          }
        : {
            producto_id: l.producto.id,
            cantidad: l.cantidad,
            // Nivel resuelto (manual tal cual, o auto por cantidad). null = Normal; el
            // servidor recobra el precio del nivel por su id (nunca del cliente).
            nivel_id: nivelIdDeLinea(l),
          },
    );
    const lineasTicket: LineaTicket[] = carrito.map((l) => {
      const nivel = nivelDeLinea(l);
      const precioU = precioUnitAplicado(l);
      return {
        nombre: l.producto.nombre,
        cantidad: l.cantidad,
        precioUnitario: precioU,
        importe: Math.round(precioU * l.cantidad),
        vendidoPor: l.producto.vendido_por,
        // Solo se marca el nivel en líneas NO normales (transparencia al cliente
        // de mayoreo); las normales salen idénticas al ticket de siempre.
        ...(nivel ? { nivel: nivel.nombre } : {}),
      };
    });

    // Construir los pagos (arreglo — soporta pago mixto).
    let pagos: PagoInput[];
    let pagosTicket: PagoTicket[];
    let aCredito = false;
    let clienteNombre: string | null = null;
    let saldoNuevoTicket: number | null = null;
    const opciones: { clienteId?: string; permitirSobregiro?: boolean; idempotencia?: string; creadoEn?: string } = {};

    if (pagoMixto) {
      if (!pagoMixto.ok) return;
      pagos = pagoMixto.pagos;
      pagosTicket = pagoMixto.pagosTicket;
    } else if (forma === "credito") {
      const cliente = clienteSel!;
      const efectivoParte = abonoAhora;
      const creditoParte = totalCentavos - efectivoParte;
      pagos = [];
      pagosTicket = [];
      if (efectivoParte > 0) {
        pagos.push({ forma: "efectivo", monto: efectivoParte, recibido: efectivoParte });
        pagosTicket.push({ forma: "efectivo", monto: efectivoParte, recibido: efectivoParte, cambio: 0 });
      }
      if (creditoParte > 0) {
        pagos.push({ forma: "credito", monto: creditoParte });
        aCredito = true;
        clienteNombre = cliente.nombre;
        saldoNuevoTicket = cliente.saldo + creditoParte;
      }
      opciones.clienteId = cliente.cliente_id;
      opciones.permitirSobregiro = confirmarSobregiro;
    } else {
      const recibido = forma === "efectivo" ? (montoRecibido ?? undefined) : undefined;
      pagos = [{ forma, monto: totalCentavos, recibido }];
      pagosTicket = [{ forma, monto: totalCentavos, recibido: recibido ?? null, cambio: forma === "efectivo" ? cambio : null }];
    }

    const clienteIdParaSaldo = forma === "credito" ? clienteSel!.cliente_id : null;
    const creditoParteParaSaldo = forma === "credito" ? totalCentavos - abonoAhora : 0;

    async function guardarLocalYMostrar() {
      const pendiente = await encolarVenta(lineas, pagos, {
        clienteId: opciones.clienteId,
        permitirSobregiro: opciones.permitirSobregiro,
      });
      // Corte local (Sprint 20 · Parte A3): esta venta cuenta para el
      // efectivo esperado del turno aunque el servidor todavía no la vea —
      // sin esto, cerrar turno offline sale mal (A.3 del plan).
      await registrarVentaLocal(pagos, totalCentavos);
      setTicket({ folio: pendiente.folioLocal, total: totalCentavos, pagos: pagosTicket, aCredito, clienteNombre, saldoNuevo: saldoNuevoTicket, pendienteSync: true });
      const nuevoTicket = construirTicket({
        negocio,
        folio: pendiente.folioLocal,
        fecha: pendiente.creadoEn,
        cajero,
        lineas: lineasTicket,
        subtotal: totalCentavos,
        total: totalCentavos,
        pagos: pagosTicket,
        aCredito,
        clienteNombre,
        saldoNuevo: saldoNuevoTicket,
      });
      setUltimoTicket(nuevoTicket);
      if (imprimir && agenteConectado) dispararImpresion(nuevoTicket);
      if (clienteIdParaSaldo && creditoParteParaSaldo > 0) ajustarSaldoLocal(clienteIdParaSaldo, creditoParteParaSaldo);
      limpiarTicketActivoSiHabia();
      setStep("ticket");
    }

    startTransition(async () => {
      if (!navigator.onLine) {
        try {
          await guardarLocalYMostrar();
        } catch {
          setError("No se pudo guardar la venta localmente. Intenta de nuevo.");
        }
        return;
      }

      try {
        const venta = desenvolver(await conTimeout(crearVenta(lineas, pagos, opciones), TIMEOUT_RED_MS));
        // Corte local (Sprint 20 · Parte A3): el ledger local se alimenta de
        // TODA venta que se complete, en línea o encolada — si solo se
        // alimentara del camino offline, el corte local saldría corto en
        // cuanto el turno tuviera aunque fuera una sola venta cobrada con
        // internet antes de que este se cayera.
        await registrarVentaLocal(pagos, venta.total);
        setTicket({ folio: venta.folio, total: venta.total, pagos: pagosTicket, aCredito, clienteNombre, saldoNuevo: saldoNuevoTicket, pendienteSync: false });
        const nuevoTicket = construirTicket({
          negocio,
          folio: venta.folio,
          fecha: venta.created_at,
          cajero,
          lineas: lineasTicket,
          subtotal: venta.subtotal,
          total: venta.total,
          pagos: pagosTicket,
          aCredito,
          clienteNombre,
          saldoNuevo: saldoNuevoTicket,
        });
        setUltimoTicket(nuevoTicket);
        if (imprimir && agenteConectado) dispararImpresion(nuevoTicket);
        if (clienteIdParaSaldo && creditoParteParaSaldo > 0) ajustarSaldoLocal(clienteIdParaSaldo, creditoParteParaSaldo);
        limpiarTicketActivoSiHabia();
        setStep("ticket");
      } catch (e) {
        if (esErrorDeRed(e)) {
          try {
            await guardarLocalYMostrar();
          } catch {
            setError("No se pudo guardar la venta localmente. Intenta de nuevo.");
          }
          return;
        }
        setError(mensajeDeError(e, "Error al cobrar la venta."));
      }
    });
  }

  // Regresar del pago al ticket (botón o Esc). Los controles del pago se
  // desmontan y el foco caería en <body>: se devuelve al buscador para que el
  // siguiente escaneo entre directo (Sprint 21 · A).
  function volverAlTicket() {
    setStep("carrito");
    requestAnimationFrame(() => inputRef.current?.focus());
  }

  function nuevaVenta() {
    setCarrito([]);
    setTicket(null);
    setPagoForma(null);
    setRecibidoStr("");
    setFilasMixtas(null);
    setClienteSel(null);
    setClienteQuery("");
    setAbonoAhoraStr("");
    setConfirmarSobregiro(false);
    setClienteResaltado(0);
    setClienteListaCerrada(false);
    setTelefono("");
    setTicketActivoId(null);
    setTicketActivoNombre(undefined);
    setTicketActivoNumero(null);
    setTicketActivoCreadoEn(null);
    setError(null);
    setConfirmarCancelar(false);
    setResaltado(0);
    setSugerenciasCerradas(false);
    setStep("carrito");
    inputRef.current?.focus();
  }

  // ---- teclado global -------------------------------------------------------
  // Corrección 9-jul (bugs reales de Abraham en la PWA): Enter YA NO se maneja
  // aquí — un handler global de Enter siempre choca con el Enter local del
  // elemento que tiene el foco (dos dueños para la misma tecla). Encontrado
  // en dos formas: (1) en "pago", con un botón de forma enfocado, Enter no
  // lo seleccionaba porque este listener se comía el keydown con
  // preventDefault() antes de que el <button> aplicara su activación nativa;
  // (2) en el dropdown de sugerencias, un solo Enter agregaba el producto Y
  // además disparaba Cobrar. Regla nueva: **un solo dueño de Enter por
  // contexto**, todos locales:
  //   Buscador (paso "carrito") → todo el Enter vive en handleScanKeyDown:
  //     con texto agrega el resaltado (respeta n*código); con el buscador
  //     vacío + carrito.length > 0, cobra (pasa al paso de pago).
  //   Pago → el botón de forma enfocado se activa con Enter/Espacio
  //     NATIVO (comportamiento estándar de <button>, sin interceptar nada
  //     aquí); el campo de monto ("recibido"/"paga ahora") cobra e imprime
  //     vía su prop `onEnter` (ver el MoneyInput más abajo en el JSX).
  //   Dropdown de cliente / carrito (renglones) → sin cambios, cada uno ya
  //     maneja su propio Enter en su onKeyDown (handleClienteKeyDown,
  //     handleCarritoKeyDown).
  // Lo único que sigue aquí es "?" (ayuda) y Esc en el paso "pago" — ninguna
  // de las dos es Enter, así que ninguna choca con el foco de un widget.
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      // Todo modal real (ayuda, diálogo de aparcar, lista de tickets en
      // espera) atrapa su propio teclado — mientras alguno está abierto,
      // ningún atajo de aquí actúa (mismo patrón que AyudaAtajos).
      if (ayudaAbierta || dialogoNombreAbierto || modalEsperaAbierto || productoLibreAbierto || verificadorAbierto || movCajaAbierto) return;

      if (
        !estaEnCampoDeTexto(e.target) &&
        (e.key === ATAJOS_COBRO.ayuda.tecla || (e.shiftKey && e.key === "/"))
      ) {
        e.preventDefault();
        setAyudaAbierta(true);
        return;
      }

      if (step === "pago" && e.key === ATAJOS_COBRO.cancelarPago.tecla) {
        e.preventDefault();
        volverAlTicket();
        return;
      }

      // Venta siguiente sin tocar "Nueva venta" (revisión de diseño, 9-dic-2026):
      // en el comprobante, escanear o teclear fuera de un campo empieza la
      // venta siguiente con ese carácter, y Enter (fuera de un botón o enlace,
      // que tienen su propio Enter) también. Antes el primer escaneo del
      // siguiente cliente se perdía en silencio. flushSync monta el buscador
      // en este mismo evento para enfocarlo ya; el carácter se siembra igual
      // que en el escáner sin foco de abajo (el foco va antes del render del
      // valor, así el caret queda al final y lo que sigue llega en orden).
      if (
        step === "ticket" &&
        !e.defaultPrevented &&
        !estaEnCampoDeTexto(e.target) &&
        !hayTecladoPropio(e.target)
      ) {
        const enControl = e.target instanceof Element && e.target.closest("button, a, [role='button']") !== null;
        if (esTeclaDeTexto(e) || (e.key === "Enter" && !enControl)) {
          e.preventDefault();
          flushSync(() => nuevaVenta());
          if (e.key !== "Enter") {
            setQuery(e.key);
            setResaltado(0);
            setSugerenciasCerradas(false);
          }
          inputRef.current?.focus();
          return;
        }
      }

      // Escáner sin foco (Sprint 21 · A): en el paso "carrito", un carácter
      // que no cayó en ningún campo de texto se manda al buscador. Hay que
      // sembrar ESTE carácter (ya se disparó: enfocar no lo recupera) y
      // enfocar en el mismo evento; los siguientes ya llegan al buscador
      // solos, Enter incluido. El carácter reemplaza lo que hubiera: si el
      // foco no estaba en el buscador, ese texto era una búsqueda vieja.
      // No actúa si un renglón ya usó la tecla (+/− con defaultPrevented), ni
      // con +/=/− sobre un renglón a granel (ahí no significan nada), ni con
      // el alta rápida abierta (es un formulario propio), ni en menús/modales.
      if (
        step === "carrito" &&
        !altaBarcode &&
        !e.defaultPrevented &&
        esTeclaDeTexto(e) &&
        !estaEnCampoDeTexto(e.target) &&
        !hayTecladoPropio(e.target) &&
        !(e.target instanceof Element && e.target.closest("[data-renglon-carrito]") && "+=-".includes(e.key))
      ) {
        e.preventDefault();
        setQuery(e.key);
        setResaltado(0);
        setSugerenciasCerradas(false);
        inputRef.current?.focus();
      }
    }

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [step, altaBarcode, ayudaAbierta, dialogoNombreAbierto, modalEsperaAbierto, productoLibreAbierto, verificadorAbierto, movCajaAbierto]);

  return (
    <>
      <style>{`
        @media (min-width: 1024px) {
          /* Sin align-items: la rejilla usa el default (stretch) para que el
             ticket y la columna del total ocupen el mismo alto — el que dé
             el contenedor flex-1 de abajo, nunca menos que su min-h propio
             (Sprint 18 · A1: min-h como piso, no como techo). */
          .cobro-grid { display: grid; grid-template-columns: 1fr 22rem; gap: 1rem; }
        }
        /* Celular (revisión de diseño, 9-dic-2026): los controles de cantidad,
           importe y quitar ocupaban casi todo el renglón y el nombre quedaba
           en una letra ("G."). Abajo de 640px el nombre va en su propia línea
           y los controles debajo, alineados a la derecha. */
        @media (max-width: 639px) {
          .renglon-carrito { flex-wrap: wrap; row-gap: 0.25rem; justify-content: flex-end; }
          .renglon-carrito-nombre { flex-basis: 100%; }
        }
        /* Barra fija con el total y Cobrar: abajo de 1024px la columna del
           total queda debajo del ticket, fuera de la vista con 2 o 3
           productos. El relleno inferior evita que la barra tape lo último. */
        .cobro-barra-movil { display: none; }
        @media (max-width: 1023px) {
          .cobro-barra-movil { display: flex; }
          .cobro-con-barra { padding-bottom: 5.5rem; }
        }
        /* Las pistas de teclado no sirven en pantallas táctiles sin teclado. */
        @media (hover: none) and (pointer: coarse) {
          .pistas-teclado { display: none; }
        }
      `}</style>

      <ReciboTermico ticket={reciboActual} />
      <AyudaAtajos abierto={ayudaAbierta} onClose={() => setAyudaAbierta(false)} />
      <DialogoAparcar
        abierto={dialogoNombreAbierto}
        onCancelar={() => setDialogoNombreAbierto(false)}
        onConfirmar={(nombre) => void guardarAparcado(nombre)}
      />
      <ProductoLibre
        abierto={productoLibreAbierto}
        onCancelar={() => setProductoLibreAbierto(false)}
        onConfirmar={agregarProductoLibre}
      />
      <MovimientoCajaDialogo
        abierto={movCajaAbierto}
        onCerrar={() => setMovCajaAbierto(false)}
        usuarioId={usuarioId}
        esDueno={esDueno}
      />
      <VerificadorPrecios
        abierto={verificadorAbierto}
        productos={productos}
        onCerrar={() => setVerificadorAbierto(false)}
        onAgregar={(p) => agregarProducto(p)}
      />
      <TicketsEnEspera
        abierto={modalEsperaAbierto}
        tickets={enEspera}
        onClose={() => setModalEsperaAbierto(false)}
        onElegir={(t) => void recuperarTicket(t)}
      />

      <div className={cn("cobro-grid flex min-h-0 flex-1 flex-col gap-4", step === "carrito" && carrito.length > 0 && "cobro-con-barra")}>
        {/* ---- Ticket / carrito ---- */}
        <section className="superficie flex min-h-[26rem] flex-col rounded-xl bg-card">
          {/* flex-wrap + nowrap en cada pieza: en celular el encabezado se
              acomoda en dos líneas en vez de partir "2 artículos" y el estado
              de impresión palabra por palabra. */}
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-b border-border px-4 py-2.5">
            <span className="etiqueta whitespace-nowrap text-xs text-muted-foreground">
              {ticketActivoNumero != null
                ? `Ticket ${ticketActivoNumero}${ticketActivoNombre ? ` · ${ticketActivoNombre}` : ""}`
                : "Ticket"}
            </span>
            <div className="flex flex-wrap items-center justify-end gap-x-3 gap-y-1">
              <span className="etiqueta whitespace-nowrap text-xs text-muted-foreground">
                {totalArticulos} artículo{totalArticulos !== 1 ? "s" : ""}
              </span>
              <AgenteImpresionIndicador
                conectado={agenteConectado}
                necesitaActualizar={agenteDesactualizado}
                onProbar={() => probarConexionAgente()}
              />
              {/* Hint discreto de la ayuda de atajos (auditoría 8-jul) —
                  también clicable, "aditivo no sustituto" aplica igual al
                  propio hint: el mouse/táctil abre lo mismo que "?". */}
              <button
                type="button"
                onClick={() => setAyudaAbierta(true)}
                title="Atajos de teclado"
                className="pistas-teclado etiqueta flex h-11 items-center gap-1.5 rounded-md px-2 text-xs text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
              >
                <KeyHint>{ATAJOS_COBRO.ayuda.label}</KeyHint>Ayuda
              </button>
            </div>
          </div>

          {step === "carrito" && (
            <div className="relative border-b border-border p-3">
              <div className="flex gap-2">
                {/* min-w-0: sin esto el buscador (un contenteditable, no un
                    <input>) ensancha este flex-item hasta el largo del texto
                    — un <input> no crece con su contenido, un <div> sí. Con
                    min-w-0 el wrapper se encoge al espacio disponible y el
                    texto largo se desplaza DENTRO del campo. */}
                <div className="relative min-w-0 flex-1">
                  <ScanLine className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                  {/* contenteditable, NO <input>: los gestores de contraseñas
                      (iCloud/Apple Passwords entre ellos) se enganchan a
                      cualquier control de formulario de texto y no respetan
                      `autocomplete="off"` ni los `data-*ignore`. Ver el
                      comentario de cabecera de campo-busqueda.tsx. */}
                  <CampoBusqueda
                    ref={inputRef}
                    autoFocus
                    placeholder="Escanea o busca por nombre, marca o código…"
                    value={query}
                    onValueChange={(v) => {
                      setQuery(v);
                      setResaltado(0);
                      setSugerenciasCerradas(false);
                    }}
                    onKeyDown={handleScanKeyDown}
                    className={cn("h-11", error && "border-destructive focus-visible:border-destructive")}
                  />
                </div>
                <Button
                  type="button"
                  size="icon"
                  variant="outline"
                  className="size-11 shrink-0"
                  onClick={handleSubmitScan}
                  disabled={!query.trim() || buscandoCodigo}
                  aria-label="Agregar producto"
                  title="Agregar al ticket"
                >
                  <Search className="size-4" />
                </Button>
              </div>

              {buscandoCodigo && (
                <p className="etiqueta mt-1.5 text-xs text-muted-foreground">Buscando…</p>
              )}

              {/* Feedback de búsqueda (Sprint 17 · A3): pegado al campo que lo
                  causó — antes vivía en el panel del total, a ~700px de
                  distancia del buscador. Los demás errores del cobro (RPC,
                  límite de crédito) siguen en el panel lateral.
                  Bloque visible, no texto suelto (Sprint 18 · C2): el caso
                  "no encontrado" además suena (reportarNoEncontrado) — el
                  resto de los guardrails de escaneo comparten este mismo
                  cajón de feedback, pero solo ese caso dispara audio. */}
              {error && (
                <div className="mt-1.5 flex items-center gap-2 rounded-md border border-destructive/40 bg-destructive/3 px-3 py-2 text-xs text-destructive">
                  <CircleAlert className="size-4 shrink-0" />
                  {error}
                </div>
              )}

              {dropdownVisible && (
                <div
                  role="listbox"
                  aria-label="Sugerencias de producto"
                  className="absolute inset-x-3 top-[3.25rem] z-10 max-h-64 overflow-y-auto rounded-lg border border-border bg-popover shadow-md"
                >
                  {resultados.map((p, i) => (
                    <button
                      key={p.id}
                      ref={(el) => { sugerenciaRefs.current[i] = el; }}
                      type="button"
                      role="option"
                      aria-selected={i === resaltado}
                      onMouseEnter={() => setResaltado(i)}
                      onClick={() => intentarAgregarConCantidad(p, cantidadTecleada, conMultiplicador)}
                      className={cn(
                        "flex w-full items-center justify-between gap-3 px-3 py-2.5 text-left text-sm transition-colors focus-visible:ring-2 focus-visible:ring-ring",
                        i === resaltado ? "bg-accent" : "hover:bg-accent",
                      )}
                    >
                      <span className="flex min-w-0 flex-1 flex-col">
                        <span className="truncate font-medium">{p.nombre}</span>
                        <span className="etiqueta truncate text-xs text-muted-foreground">
                          {p.marca ? `${p.marca} · ` : ""}
                          {p.codigo_barras ?? "sin código"}
                        </span>
                      </span>
                      <span className="etiqueta shrink-0 text-sm tabular-nums">
                        {p.precio != null ? formatPeso(p.precio) : "Sin precio"}
                      </span>
                    </button>
                  ))}
                  <div className="pistas-teclado flex items-center gap-3 border-t border-border px-3 py-1.5 etiqueta text-xs text-muted-foreground">
                    <span className="flex items-center gap-1"><KeyHint>{ATAJOS_COBRO.sugerenciaMover.label}</KeyHint>mover</span>
                    <span className="flex items-center gap-1"><KeyHint>{ATAJOS_COBRO.sugerenciaElegir.label}</KeyHint>agregar</span>
                    <span className="flex items-center gap-1"><KeyHint>{ATAJOS_COBRO.sugerenciaCerrar.label}</KeyHint>cerrar</span>
                  </div>
                </div>
              )}
            </div>
          )}

          {altaBarcode && step === "carrito" && (
            <div className="p-3">
              <AgregarForm
                barcodeInicial={altaBarcode}
                onClose={() => {
                  setAltaBarcode(null);
                  // El "disparador" real es el buscador (el alta se abre solo
                  // tras un código no encontrado, no por un botón) — foco
                  // vuelve ahí al cerrar, mismo criterio de accesibilidad que
                  // el resto de paneles de esta sesión (huecos de teclado).
                  requestAnimationFrame(() => inputRef.current?.focus());
                }}
                onCreado={(producto) => {
                  setProductos((prev) => [...prev, producto]);
                  setAltaBarcode(null);
                  agregarProducto(producto);
                }}
              />
            </div>
          )}

          {/* Líneas del carrito */}
          {carrito.length === 0 ? (
            <div className="flex flex-1 flex-col items-center justify-center p-8">
              <EstadoVacio icono={ScanLine} mensaje="Escanea un producto para empezar la venta." />
            </div>
          ) : (
            /* Spec §4 (densidad del ticket): renglón discreto — solo sombra
               externa, sin insets — el panel ya lleva el relieve completo. */
            <ul className="flex min-h-0 flex-1 flex-col overflow-y-auto p-2">
              {carrito.map((l, i) => {
                const nivel = nivelDeLinea(l);       // PrecioNivel resuelto, null = Normal
                const precioU = precioUnitAplicado(l);
                const esAuto = l.nivelManual === undefined;
                // Botón de nivel: texto principal (Auto/Normal/nombre) + sufijo
                // (auto|manual) solo cuando hay un nivel de mayoreo aplicado.
                const textoNivel = nivel ? nivel.nombre : esAuto ? "Auto" : "Normal";
                const sufijoNivel = nivel ? (esAuto ? "auto" : "manual") : null;
                return (
                <li
                  key={l.producto.id}
                  data-renglon-carrito
                  ref={(el) => { carritoRowRefs.current[i] = el; }}
                  tabIndex={step === "carrito" ? 0 : -1}
                  onKeyDown={step === "carrito" ? (e) => handleCarritoKeyDown(e, i, l) : undefined}
                  className={cn(
                    "renglon-carrito renglon-lista flex items-center gap-3 rounded-lg px-4 py-1.5 outline-none focus-visible:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset",
                    l.producto.id === renglonNuevoId && "renglon-resaltado",
                    // Renglón a nivel de mayoreo resaltado (guiño a Eleventa) —
                    // token --color-warning, contraste AA en claro/oscuro.
                    l.producto.id === renglonNuevoId ? "bg-success/5" : nivel ? "bg-warning/5" : "bg-card",
                  )}
                >
                  <div className="renglon-carrito-nombre min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">
                      {l.producto.nombre}
                      {l.producto.vendido_por === "peso" && (
                        <span className="ml-2 etiqueta text-xs text-muted-foreground font-medium">Granel</span>
                      )}
                      {/* En el paso de pago el renglón es de solo lectura: la
                          etiqueta del nivel se muestra junto al nombre. */}
                      {step !== "carrito" && nivel && (
                        <span className="ml-2 etiqueta text-xs text-warning font-medium">{nivel.nombre.charAt(0).toUpperCase() + nivel.nombre.slice(1)}</span>
                      )}
                    </p>
                    <p className="etiqueta text-xs text-muted-foreground">
                      {formatPeso(precioU)} {l.producto.vendido_por === "peso" ? "x kg" : "c/u"}
                    </p>
                  </div>

                  {step === "carrito" ? (
                    <>
                      {/* Botón de nivel por renglón (Sprint 9A · ciclo 9B, decisión
                          Abraham 9-jul: NO F-keys). <button> real → alcanzable por Tab
                          y activable con Enter/Espacio nativo, ≥44px para tablet.
                          Cicla Auto → niveles → Normal → Auto. Muestra si el nivel
                          vino solo (auto) o forzado (manual). Solo aparece si el
                          producto tiene niveles. */}
                      {l.producto.niveles.length > 0 && (
                        <button
                          type="button"
                          onClick={() => ciclarNivelLinea(l.producto.id)}
                          // Enter/Espacio activan el botón NATIVO; se corta la
                          // burbuja para que el onKeyDown del renglón (que en
                          // "peso" salta al input de kg con Enter) no actúe también.
                          onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") e.stopPropagation(); }}
                          aria-label={`Nivel de precio de ${l.producto.nombre}: ${textoNivel}${sufijoNivel ? ` (${sufijoNivel})` : ""}. Toca para cambiar.`}
                          title="Cambiar nivel de precio (mayoreo). Auto lo elige por la cantidad."
                          className={cn(
                            "flex h-11 shrink-0 items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium transition-colors",
                            nivel
                              ? "border-warning/50 bg-warning/5 text-warning"
                              : "border-border text-muted-foreground hover:bg-accent",
                          )}
                        >
                          <Tags className="size-3.5 shrink-0" />
                          <span className="max-w-28 truncate">{textoNivel}</span>
                          {sufijoNivel && (
                            <span className="text-xs font-normal opacity-70">· {sufijoNivel}</span>
                          )}
                        </button>
                      )}
                      <div className="flex shrink-0 items-center gap-1">
                        {l.producto.vendido_por !== "peso" ? (
                          <>
                            <button
                              type="button"
                              onClick={() => cambiarCantidad(l.producto.id, -1)}
                              aria-label="Quitar una pieza"
                              className="flex size-11 items-center justify-center rounded-md border border-border text-muted-foreground transition-colors hover:bg-accent"
                            >
                              <Minus className="size-4" />
                            </button>
                            <span className="etiqueta w-7 text-center text-sm tabular-nums">
                              {l.cantidad}
                            </span>
                            <button
                              type="button"
                              onClick={() => cambiarCantidad(l.producto.id, 1)}
                              aria-label="Agregar una pieza"
                              className="flex size-11 items-center justify-center rounded-md border border-border text-muted-foreground transition-colors hover:bg-accent"
                            >
                              <Plus className="size-4" />
                            </button>
                          </>
                        ) : (
                          // Decisión consciente (fix del buscador, 18-jul): se
                          // deja como <input> — el heurístico de Apple
                          // Passwords apunta a campos de identidad/contacto
                          // (usuario, contraseña, teléfono, correo), no a un
                          // monto de cantidad genérico, y no hay evidencia de
                          // que este campo dispare el popover. Si Abraham lo ve
                          // aparecer aquí, se convierte con el mismo patrón de
                          // CampoBusqueda (ref ya listo: pesoInputRefs).
                          <div className="flex items-center gap-1">
                            <Input
                              ref={(el) => { pesoInputRefs.current[i] = el; }}
                              type="text"
                              inputMode="decimal"
                              value={l.cantidadStr}
                              onChange={(e) => fijarCantidadManual(l.producto.id, e.target.value)}
                              onBlur={limpiarLineaVacia}
                              className="h-11 w-20 text-center font-mono text-sm"
                              placeholder="kg"
                              autoFocus
                            />
                            <span className="etiqueta text-xs text-muted-foreground">kg</span>
                          </div>
                        )}
                      </div>
                      <span className="etiqueta w-20 shrink-0 text-right text-sm font-medium tabular-nums">
                        {formatPeso(Math.round(precioU * l.cantidad))}
                      </span>
                      <button
                        type="button"
                        onClick={() => eliminarLinea(l.producto.id)}
                        aria-label={`Quitar ${l.producto.nombre} del ticket`}
                        className="flex size-11 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-destructive/3 hover:text-destructive"
                      >
                        <X className="size-4" />
                      </button>
                    </>
                  ) : (
                    <>
                      <span className="etiqueta w-16 shrink-0 text-right text-sm tabular-nums text-muted-foreground">
                        {l.producto.vendido_por === "peso" ? `${l.cantidad} kg` : `× ${l.cantidad}`}
                      </span>
                      <span className="etiqueta w-20 shrink-0 text-right text-sm font-medium tabular-nums">
                        {formatPeso(Math.round(precioU * l.cantidad))}
                      </span>
                    </>
                  )}
                </li>
                );
              })}
            </ul>
          )}

          {step === "carrito" && carrito.length > 0 && (
            <div className="pistas-teclado flex flex-wrap items-center gap-3 border-t border-border px-4 py-2 etiqueta text-xs text-muted-foreground">
              <span className="flex items-center gap-1"><KeyHint>{ATAJOS_COBRO.carritoMover.label}</KeyHint>renglón</span>
              <span className="flex items-center gap-1"><KeyHint>{ATAJOS_COBRO.carritoCantidad.label}</KeyHint>cantidad</span>
              <span className="flex items-center gap-1"><KeyHint>{ATAJOS_COBRO.carritoBorrar.label}</KeyHint>borrar</span>
            </div>
          )}
        </section>

        {/* ---- Panel lateral: totales / pago / ticket confirmado ---- */}
        {/* gap-3 (no 4): con el paso de pago completo (efectivo, billetes,
            cambio y los dos botones de cobrar) el panel cabe en 1366×768. */}
        <aside className="superficie flex flex-col gap-3 rounded-xl bg-card p-4">
          {step === "carrito" && (
            <>
              <div className="superficie-bloque flex items-baseline justify-between rounded-lg bg-accent px-3 py-2.5">
                <span className="etiqueta text-xs text-muted-foreground">Total</span>
                <span className="font-heading text-3xl font-semibold tabular-nums">
                  {formatPeso(totalCentavos)}
                </span>
              </div>
              <p className="text-xs text-muted-foreground">IVA incluido</p>

              <Button
                onClick={irACobrar}
                disabled={carrito.length === 0}
                className="h-12 w-full gap-2 text-base"
              >
                Cobrar
              </Button>

              {/* Sprint 14: producto libre (agrega una línea sin catálogo) y
                  consultar precio (solo lectura) — paridad Eleventa
                  ("Art. común" / "Verificador"), sin F-keys ni combos, botón
                  como el resto de las funciones de esta pantalla. */}
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setProductoLibreAbierto(true)}
                  className="flex h-11 min-w-0 items-center justify-center gap-2 rounded-md border border-border px-2 text-sm text-muted-foreground transition-colors hover:bg-accent"
                >
                  <NotebookPen className="size-4 shrink-0" />
                  <span className="truncate">Producto libre</span>
                </button>
                <button
                  type="button"
                  onClick={() => setVerificadorAbierto(true)}
                  className="flex h-11 min-w-0 items-center justify-center gap-2 rounded-md border border-border px-2 text-sm text-muted-foreground transition-colors hover:bg-accent"
                >
                  <Tags className="size-4 shrink-0" />
                  <span className="truncate">Consultar precio</span>
                </button>
                {/* Sprint 21 · B: este panel solo existe con turno abierto
                    (CobroGate), así que el botón no necesita otra condición;
                    el modal confirma el turno vigente al abrirse. */}
                <button
                  type="button"
                  onClick={() => setMovCajaAbierto(true)}
                  className="col-span-2 flex h-11 min-w-0 items-center justify-center gap-2 rounded-md border border-border px-2 text-sm text-muted-foreground transition-colors hover:bg-accent"
                >
                  <ArrowDownUp className="size-4 shrink-0" />
                  <span className="truncate">Entrada / salida de efectivo</span>
                </button>
              </div>

              {/* Ventas en espera (Sprint 12, paridad Eleventa/Loyverse):
                  aparcar es puro estado de cliente en IndexedDB — nunca toca
                  crear_venta ni ningún store de dinero (ver en-espera.ts).
                  "Tickets en espera" siempre disponible (incluso con el
                  carrito vacío: así se recupera uno recién llegado). */}
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={iniciarAparcar}
                  disabled={carrito.length === 0}
                  className="flex h-11 min-w-0 items-center justify-center gap-2 rounded-md border border-border px-2 text-sm text-muted-foreground transition-colors hover:bg-accent disabled:pointer-events-none disabled:opacity-50"
                >
                  <Clock className="size-4 shrink-0" />
                  <span className="truncate">Poner en espera</span>
                </button>
                <button
                  type="button"
                  onClick={() => setModalEsperaAbierto(true)}
                  aria-label={`Ver tickets en espera (${enEspera.length})`}
                  title="Ver tickets en espera"
                  className="flex h-11 min-w-0 items-center justify-center gap-2 rounded-md border border-border px-2 text-sm text-muted-foreground transition-colors hover:bg-accent"
                >
                  <Layers className="size-4 shrink-0" />
                  <span className="truncate">En espera</span>
                  <span className="shrink-0 rounded-sm bg-accent px-1.5 text-xs font-medium text-foreground tabular-nums">{enEspera.length}</span>
                </button>
              </div>

              {carrito.length > 0 && (
                // Sin tecla dedicada a propósito (corrección 8-jul: Eleventa
                // cancela con el botón "Eliminar", sin atajo) — botón nativo,
                // enfocable por Tab, Enter/Espacio ya lo activan solos. La
                // confirmación de dos toques (mouse/táctil/teclado) sigue igual.
                <button
                  type="button"
                  onClick={cancelarVenta}
                  className={cn(
                    "flex h-11 items-center justify-center gap-2 rounded-md border text-sm transition-colors",
                    confirmarCancelar
                      ? "border-destructive/40 bg-destructive/3 text-destructive"
                      : "border-border text-muted-foreground hover:bg-accent",
                  )}
                >
                  {confirmarCancelar ? "¿Seguro? Toca de nuevo para cancelar" : "Cancelar venta"}
                </button>
              )}

              {ultimoTicket && (
                <button
                  type="button"
                  onClick={() => dispararImpresion(ultimoTicket)}
                  className="flex h-11 items-center justify-center gap-2 rounded-md border border-border text-sm text-muted-foreground transition-colors hover:bg-accent"
                >
                  <Printer className="size-4" />
                  Reimprimir último ticket ({ultimoTicket.folio})
                </button>
              )}
            </>
          )}

          {step === "pago" && (
            <>
              <button
                type="button"
                onClick={volverAlTicket}
                className="flex items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground"
              >
                <ArrowLeft className="size-4" />
                Volver al ticket <KeyHint>{ATAJOS_COBRO.cancelarPago.label}</KeyHint>
              </button>

              <div className="superficie-bloque flex items-baseline justify-between rounded-lg bg-accent px-3 py-2.5">
                <span className="etiqueta text-xs text-muted-foreground">Total a cobrar</span>
                <span className="font-heading text-3xl font-semibold tabular-nums">
                  {formatPeso(totalCentavos)}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2">
                {FORMAS.map(({ value, label, icon: Icon }, i) => (
                  <button
                    key={value}
                    ref={(el) => { formaBtnRefs.current[i] = el; }}
                    type="button"
                    onClick={() => {
                      // Accesibilidad: el recibido arranca en el exacto (sin
                      // seleccionarlo ni teclearlo) — cobrar con cambio $0 es
                      // el caso más común, y con select-on-focus del
                      // MoneyInput basta un clic/Tab + escribir para
                      // cambiarlo si el cliente paga con otro billete. Solo
                      // se fija al ENTRAR a "efectivo" (no pisa un monto ya
                      // tecleado si el cajero re-selecciona la misma forma).
                      if (value === "efectivo" && (pagoForma !== "efectivo" || filasMixtas)) {
                        setRecibidoStr((totalCentavos / 100).toFixed(2));
                      }
                      // Elegir una forma regresa al cobro de una sola forma.
                      setFilasMixtas(null);
                      setPagoForma(value);
                    }}
                    onKeyDown={(e) => handleFormaKeyDown(e, i)}
                    className={cn(
                      "flex h-14 flex-col items-center justify-center gap-1 rounded-lg border text-xs font-medium transition-colors",
                      "focus-visible:outline-none focus-visible:border-ring focus-visible:ring-1 focus-visible:ring-ring",
                      pagoForma === value && !filasMixtas
                        ? "border-primary bg-accent text-foreground"
                        : "border-border text-muted-foreground hover:bg-accent",
                    )}
                  >
                    <Icon className="size-5" />
                    {label}
                  </button>
                ))}
              </div>

              {filasMixtas && pagoMixto && (
                <PagoMixtoEditor
                  filas={filasMixtas}
                  resultado={pagoMixto}
                  onCambiar={setFilasMixtas}
                  onEnter={() => { if (puedeConfirmar && !pending) confirmarCobro(true); }}
                  onSalir={() => {
                    setFilasMixtas(null);
                    requestAnimationFrame(() => formaBtnRefs.current[0]?.focus());
                  }}
                />
              )}

              {!filasMixtas && pagoForma != null && pagoForma !== "credito" && (
                <button
                  type="button"
                  onClick={() => {
                    const primera = pagoForma as FormaReal;
                    const base: FilaPagoMixto[] = [{ forma: primera, montoStr: "" }];
                    const segunda = siguienteFormaLibre(base, primera === "efectivo" ? "tarjeta" : "efectivo")!;
                    setFilasMixtas([...base, { forma: segunda, montoStr: "" }]);
                  }}
                  className="flex h-11 items-center justify-center gap-2 rounded-md border border-dashed border-border text-sm text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
                >
                  <Layers className="size-4" />
                  Dividir el pago en dos formas
                </button>
              )}

              {!filasMixtas && pagoForma === "efectivo" && (
                <div className="flex flex-col gap-2">
                  <label htmlFor="recibido" className="text-xs text-muted-foreground">
                    Recibido
                  </label>
                  <MoneyInput
                    id="recibido"
                    value={recibidoStr}
                    onChange={setRecibidoStr}
                    onEnter={() => { if (puedeConfirmar && !pending) confirmarCobro(true); }}
                  />
                  {/* Una sola fila (billetes + Exacto) para que el panel de pago
                      quepa en una pantalla de 1366×768 sin desplazar. */}
                  <div className="grid grid-cols-5 gap-1.5">
                    {BILLETES.map((b) => (
                      <button
                        key={b}
                        type="button"
                        onClick={() => setRecibidoStr((b / 100).toFixed(2))}
                        aria-label={`Recibido ${formatPeso(b)}`}
                        className="h-11 min-w-0 rounded-md border border-border px-1 text-xs tabular-nums text-muted-foreground transition-colors hover:bg-accent"
                      >
                        ${b / 100}
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() => setRecibidoStr((totalCentavos / 100).toFixed(2))}
                      className="h-11 min-w-0 rounded-md border border-border px-1 text-xs text-muted-foreground transition-colors hover:bg-accent"
                    >
                      Exacto
                    </button>
                  </div>
                  <div className="flex items-baseline justify-between rounded-md bg-muted/50 px-3 py-2">
                    <span className="text-sm text-muted-foreground">Cambio</span>
                    <span
                      className={cn(
                        "font-heading text-2xl font-semibold tabular-nums",
                        cambio != null && cambio < 0 && "text-destructive",
                      )}
                    >
                      {cambio != null ? formatPeso(Math.max(cambio, 0)) : "—"}
                    </span>
                  </div>
                </div>
              )}

              {pagoForma === "credito" && (
                <div className="flex flex-col gap-3">
                  {clientes.length === 0 ? (
                    <div className="rounded-md border border-border bg-muted/40 px-3 py-3 text-sm text-muted-foreground">
                      No hay clientes registrados.{" "}
                      <Link href="/clientes" className="text-primary underline">Agrega uno en Clientes</Link>.
                    </div>
                  ) : clienteSel ? (
                    <div className="flex flex-col gap-2 rounded-md border border-border bg-muted/30 p-3">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium">{clienteSel.nombre}</p>
                          {clienteSel.telefono && (
                            <p className="etiqueta text-xs text-muted-foreground">{clienteSel.telefono}</p>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setClienteSel(null);
                            setConfirmarSobregiro(false);
                            setClienteResaltado(0);
                            setClienteListaCerrada(false);
                          }}
                          className="etiqueta shrink-0 text-xs text-primary hover:underline"
                        >
                          Cambiar
                        </button>
                      </div>
                      <div className="flex items-baseline justify-between text-sm">
                        <span className="text-muted-foreground">Saldo actual</span>
                        <span className="etiqueta tabular-nums">{formatPeso(clienteSel.saldo)}</span>
                      </div>
                      <div className="flex items-baseline justify-between text-sm">
                        <span className="text-muted-foreground">Límite</span>
                        <span className="etiqueta tabular-nums">
                          {limiteCliente != null ? formatPeso(limiteCliente) : "Sin límite"}
                        </span>
                      </div>
                    </div>
                  ) : (
                    <div className="relative">
                      <UserRound className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                      <CampoBusqueda
                        aria-label="Buscar cliente por nombre o teléfono"
                        placeholder="Buscar cliente por nombre o teléfono…"
                        value={clienteQuery}
                        onValueChange={(v) => {
                          setClienteQuery(v);
                          setClienteResaltado(0);
                          setClienteListaCerrada(false);
                        }}
                        onKeyDown={handleClienteKeyDown}
                        className="h-11"
                        autoFocus
                      />
                      {!clienteListaCerrada && (
                        <div role="listbox" aria-label="Sugerencias de cliente" className="mt-1 max-h-52 overflow-y-auto rounded-lg border border-border bg-popover">
                          {clientesFiltrados.length === 0 ? (
                            <p className="px-3 py-2.5 text-xs text-muted-foreground">Sin coincidencias.</p>
                          ) : (
                            <>
                              {clientesFiltrados.map((c, i) => (
                                <button
                                  key={c.cliente_id}
                                  ref={(el) => { clienteRefs.current[i] = el; }}
                                  type="button"
                                  role="option"
                                  aria-selected={i === clienteResaltado}
                                  onMouseEnter={() => setClienteResaltado(i)}
                                  onClick={() => { setClienteSel(c); setClienteQuery(""); setConfirmarSobregiro(false); }}
                                  className={cn(
                                    "flex w-full items-center justify-between gap-3 px-3 py-2.5 text-left text-sm transition-colors focus-visible:ring-2 focus-visible:ring-ring",
                                    i === clienteResaltado ? "bg-accent" : "hover:bg-accent",
                                  )}
                                >
                                  <span className="flex min-w-0 flex-col">
                                    <span className="truncate font-medium">{c.nombre}</span>
                                    <span className="etiqueta text-xs text-muted-foreground">
                                      Saldo {formatPeso(c.saldo)}
                                      {c.limite_credito != null ? ` · límite ${formatPeso(c.limite_credito)}` : ""}
                                    </span>
                                  </span>
                                </button>
                              ))}
                              <div className="pistas-teclado flex items-center gap-3 border-t border-border px-3 py-1.5 etiqueta text-xs text-muted-foreground">
                                <span className="flex items-center gap-1"><KeyHint>{ATAJOS_COBRO.sugerenciaMover.label}</KeyHint>mover</span>
                                <span className="flex items-center gap-1"><KeyHint>{ATAJOS_COBRO.sugerenciaElegir.label}</KeyHint>elegir</span>
                                <span className="flex items-center gap-1"><KeyHint>{ATAJOS_COBRO.sugerenciaCerrar.label}</KeyHint>cerrar</span>
                              </div>
                            </>
                          )}
                        </div>
                      )}
                    </div>
                  )}

                  {clienteSel && (
                    <>
                      <div className="flex flex-col gap-1.5">
                        <label htmlFor="abono-ahora" className="text-xs text-muted-foreground">
                          Paga ahora en efectivo (opcional)
                        </label>
                        <MoneyInput
                          id="abono-ahora"
                          value={abonoAhoraStr}
                          onChange={setAbonoAhoraStr}
                          onEnter={() => { if (puedeConfirmar && !pending) confirmarCobro(true); }}
                        />
                        {!abonoAhoraValido && (
                          <p className="text-xs text-destructive">
                            El pago en efectivo no puede ser mayor al total.
                          </p>
                        )}
                      </div>

                      <div className="flex flex-col gap-1 rounded-md bg-muted/50 px-3 py-2 text-sm">
                        <div className="flex items-baseline justify-between">
                          <span className="text-muted-foreground">A crédito</span>
                          <span className="etiqueta tabular-nums">{formatPeso(Math.max(creditoMonto, 0))}</span>
                        </div>
                        <div className="flex items-baseline justify-between">
                          <span className="text-muted-foreground">Nuevo saldo</span>
                          <span className={cn("etiqueta tabular-nums", excedeLimite && "text-destructive")}>
                            {formatPeso(saldoNuevoCliente)}
                          </span>
                        </div>
                      </div>

                      {excedeLimite && (
                        <label className="flex cursor-pointer items-start gap-2 rounded-md border border-destructive/40 bg-destructive/3 px-3 py-2 text-xs text-destructive select-none">
                          <input
                            type="checkbox"
                            checked={confirmarSobregiro}
                            onChange={(e) => setConfirmarSobregiro(e.target.checked)}
                            className="mt-0.5 size-4 accent-primary"
                          />
                          <span>
                            Esta venta rebasa el límite de crédito. Autorizo el sobregiro.
                          </span>
                        </label>
                      )}
                    </>
                  )}
                </div>
              )}

              {error && <ErrorBanner>{error}</ErrorBanner>}

              <Button
                onClick={() => confirmarCobro(true)}
                disabled={!puedeConfirmar || pending}
                className="h-12 w-full gap-2 text-base"
              >
                {pending ? "Cobrando…" : (
                  <>Cobrar e imprimir <KeyHint>{ATAJOS_COBRO.cobrarEImprimir.label}</KeyHint></>
                )}
              </Button>

              <button
                type="button"
                onClick={() => confirmarCobro(false)}
                disabled={!puedeConfirmar || pending}
                className="flex h-11 w-full items-center justify-center gap-2 rounded-md text-sm text-muted-foreground transition-colors hover:bg-accent disabled:pointer-events-none disabled:opacity-50"
              >
                Cobrar sin imprimir
              </button>
            </>
          )}

          {step === "ticket" && ticket && (
            <div className="flex flex-col items-center gap-3 text-center">
              <div className="flex size-12 items-center justify-center rounded-full border border-primary/30 bg-primary/10 text-primary">
                <Check className="size-6" />
              </div>

              {ticket.pendienteSync && (
                <span className="etiqueta rounded-full border border-primary/30 bg-primary/10 px-2.5 py-1 text-xs text-primary">
                  Pendiente de sincronizar
                </span>
              )}

              {ticket.aCredito && (
                <span className="etiqueta rounded-full border border-warning/40 bg-warning/5 px-2.5 py-1 text-xs text-warning">
                  A crédito
                </span>
              )}

              {/* El cambio es lo que la cajera necesita ver al terminar (está
                  contando billetes con el cliente enfrente): va primero y en
                  grande, no como "$200.00 / $96.50" en letra chica (revisión
                  de diseño, 9-dic-2026). Solo existe en un pago de una sola
                  forma en efectivo con monto recibido. */}
              {cambioTicket != null && (
                <div className="superficie-bloque flex w-full items-baseline justify-between rounded-lg bg-accent px-3 py-3">
                  <span className="text-sm font-medium">Cambio</span>
                  <span className="font-heading text-4xl font-semibold tabular-nums">
                    {formatPeso(cambioTicket)}
                  </span>
                </div>
              )}

              <div className="flex w-full items-baseline justify-between border-t border-border pt-3">
                <span className="text-sm text-muted-foreground">Total</span>
                <span className="font-heading text-2xl font-semibold tabular-nums">
                  {formatPeso(ticket.total)}
                </span>
              </div>

              {ticket.pagos.map((p, i) => (
                <div key={i} className="flex w-full justify-between text-sm text-muted-foreground">
                  <span>
                    {p.forma === "efectivo" && p.recibido != null && p.cambio != null
                      ? "Efectivo recibido"
                      : FORMA_LABEL[p.forma]}
                  </span>
                  <span className="etiqueta tabular-nums">
                    {formatPeso(p.forma === "efectivo" && p.recibido != null ? p.recibido : p.monto)}
                  </span>
                </div>
              ))}

              <div className="flex w-full justify-between text-sm text-muted-foreground">
                <span>Folio</span>
                <span className="etiqueta">{ticket.folio}</span>
              </div>

              {ticket.aCredito && ticket.clienteNombre && (
                <div className="flex w-full flex-col gap-1 border-t border-border pt-3 text-sm">
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Cliente</span>
                    <span className="font-medium">{ticket.clienteNombre}</span>
                  </div>
                  {ticket.saldoNuevo != null && (
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Nuevo saldo</span>
                      <span className="etiqueta tabular-nums">{formatPeso(ticket.saldoNuevo)}</span>
                    </div>
                  )}
                </div>
              )}

              <p className="text-xs text-muted-foreground">IVA incluido</p>

              {ultimoTicket && (
                <button
                  type="button"
                  onClick={() => dispararImpresion(ultimoTicket)}
                  className="flex h-11 w-full items-center justify-center gap-2 rounded-md border border-border text-sm transition-colors hover:bg-accent"
                >
                  <Printer className="size-4" />
                  Imprimir ticket
                </button>
              )}

              <hr className="w-full border-border my-1" />

              <div className="flex w-full flex-col gap-2">
                {/* htmlFor no asocia un <label> con un contenteditable (solo
                    funciona con elementos "labelable" de HTML — input,
                    textarea, etc.), así que el clic en la etiqueta se enfoca
                    a mano vía telefonoRef para no perder ese atajo de UX. */}
                <label
                  onClick={() => telefonoRef.current?.focus()}
                  className="etiqueta text-left text-xs text-muted-foreground"
                >
                  Mandar el ticket por WhatsApp
                </label>
                {/* min-w-0 flex-1: el campo (contenteditable con min-width
                    100%) empujaba el botón "Enviar" fuera de la tarjeta. Mismo
                    envoltorio que el buscador de productos. */}
                <div className="flex gap-2">
                  <div className="min-w-0 flex-1">
                  <CampoBusqueda
                    ref={telefonoRef}
                    id="whatsapp-tel"
                    role="textbox"
                    inputMode="numeric"
                    aria-label="Celular a 10 dígitos"
                    placeholder="Celular (10 dígitos)"
                    value={telefono}
                    onValueChange={setTelefono}
                    soloNumeros
                    maxLongitud={10}
                    placeholderLeft="0.75rem"
                    className="h-11 pl-3 text-sm tabular-nums"
                  />
                  </div>
                  <Button
                    type="button"
                    onClick={enviarWhatsApp}
                    disabled={telefono.length !== 10}
                    variant="outline"
                    className="h-11 gap-2 px-3 shrink-0"
                    title="Enviar por WhatsApp"
                  >
                    <MessageSquare className="size-4" />
                    Enviar
                  </Button>
                </div>
              </div>

              <Button onClick={nuevaVenta} className="h-12 w-full text-base mt-2">
                Nueva venta <KeyHint>{ATAJOS_COBRO.nuevaVenta.label}</KeyHint>
              </Button>
              <p className="text-xs text-muted-foreground">
                O escanea el primer producto del siguiente cliente.
              </p>
            </div>
          )}
        </aside>
      </div>

      {step === "carrito" && carrito.length > 0 && (
        <div className="cobro-barra-movil fixed inset-x-0 bottom-0 z-30 items-center gap-3 border-t border-border bg-card px-4 py-3">
          <div className="min-w-0 flex-1">
            <p className="etiqueta text-xs text-muted-foreground">
              Total · {totalArticulos} artículo{totalArticulos !== 1 ? "s" : ""}
            </p>
            <p className="font-heading text-2xl font-semibold tabular-nums">{formatPeso(totalCentavos)}</p>
          </div>
          <Button onClick={irACobrar} className="h-12 shrink-0 px-6 text-base">
            Cobrar
          </Button>
        </div>
      )}
    </>
  );
}

// ---- Pago mixto (Sprint 21 · C) ------------------------------------------------
// Filas de forma + monto. Una fila vacía vale "lo que falta" (se ve como pista
// en el campo). El primer monto pide el foco; Enter en cualquier monto cobra
// si ya cuadra (mismo contrato que "Recibido").
const NOMBRE_FORMA_REAL: Record<FormaReal, string> = {
  efectivo: "Efectivo",
  tarjeta: "Tarjeta",
  transferencia: "Transf.",
};

function PagoMixtoEditor({
  filas,
  resultado,
  onCambiar,
  onEnter,
  onSalir,
}: {
  filas: FilaPagoMixto[];
  resultado: ResultadoPagoMixto;
  onCambiar: (filas: FilaPagoMixto[]) => void;
  onEnter: () => void;
  onSalir: () => void;
}) {
  const algoCapturado = filas.some((f) => f.montoStr.trim() !== "");
  const libre = siguienteFormaLibre(filas);

  function cambiarFila(i: number, cambio: Partial<FilaPagoMixto>) {
    onCambiar(filas.map((f, j) => (j === i ? { ...f, ...cambio } : f)));
  }

  return (
    <div className="flex flex-col gap-3 rounded-md border border-border p-3">
      <div className="flex items-center justify-between">
        <span className="text-xs text-muted-foreground">Pago dividido</span>
        <button
          type="button"
          onClick={onSalir}
          className="etiqueta h-11 px-1 text-xs text-primary hover:underline"
        >
          Una sola forma
        </button>
      </div>

      {filas.map((fila, i) => {
        const montoMostrado = resultado.montos[i];
        return (
          <div key={i} className="flex flex-col gap-1.5">
            <div role="radiogroup" aria-label={`Forma de pago ${i + 1}`} className="flex gap-1.5">
              {FORMAS_REALES.map((forma) => {
                const usadaEnOtra = filas.some((f, j) => j !== i && f.forma === forma);
                const elegida = fila.forma === forma;
                return (
                  <button
                    key={forma}
                    type="button"
                    role="radio"
                    aria-checked={elegida}
                    disabled={usadaEnOtra}
                    onClick={() => cambiarFila(i, { forma })}
                    className={cn(
                      "h-11 flex-1 rounded-md border text-xs font-medium transition-colors disabled:opacity-40",
                      elegida ? "border-primary bg-accent text-foreground" : "border-border text-muted-foreground hover:bg-accent",
                    )}
                  >
                    {NOMBRE_FORMA_REAL[forma]}
                  </button>
                );
              })}
              {filas.length > 2 && (
                <button
                  type="button"
                  onClick={() => onCambiar(filas.filter((_, j) => j !== i))}
                  aria-label={`Quitar ${NOMBRE_FORMA_REAL[fila.forma]}`}
                  className="flex size-11 shrink-0 items-center justify-center rounded-md border border-border text-muted-foreground hover:bg-accent"
                >
                  <X className="size-4" />
                </button>
              )}
            </div>
            <MoneyInput
              id={`pago-mixto-${i}`}
              aria-label={`Monto en ${NOMBRE_FORMA_REAL[fila.forma]}`}
              value={fila.montoStr}
              onChange={(v) => cambiarFila(i, { montoStr: v })}
              onEnter={onEnter}
              autoFocus={i === 0}
              placeholder={
                fila.montoStr.trim() === "" && resultado.restante > 0
                  ? `${(resultado.restante / 100).toFixed(2)} (lo que falta)`
                  : "0.00"
              }
            />
            {fila.montoStr.trim() === "" && montoMostrado != null && montoMostrado > 0 && resultado.ok && (
              <p className="text-xs text-muted-foreground">Toma lo que falta: {formatPeso(montoMostrado)}</p>
            )}
          </div>
        );
      })}

      {libre && (
        <button
          type="button"
          onClick={() => onCambiar([...filas, { forma: libre, montoStr: "" }])}
          className="flex h-11 items-center justify-center gap-1.5 rounded-md border border-dashed border-border text-sm text-muted-foreground hover:bg-accent hover:text-foreground"
        >
          <Plus className="size-4" />
          Agregar otra forma
        </button>
      )}

      <div className="flex items-baseline justify-between rounded-md bg-muted/50 px-3 py-2">
        <span className="text-sm text-muted-foreground">
          {resultado.ok ? "Cambio" : "Falta"}
        </span>
        <span
          className={cn(
            "font-heading text-xl font-semibold tabular-nums",
            !resultado.ok && resultado.restante > 0 && algoCapturado && "text-destructive",
          )}
        >
          {formatPeso(resultado.ok ? resultado.cambio : resultado.restante)}
        </span>
      </div>
      {!resultado.ok && algoCapturado && (
        <p role="status" className="text-xs text-destructive">{resultado.error}</p>
      )}
    </div>
  );
}

function formatearTicketWhatsApp(ticket: TicketVenta): string {
  const lineas = ticket.lineas.map(
    (l) => `${l.vendidoPor === "peso" ? `${l.cantidad}kg` : l.cantidad} x ${l.nombre}${l.nivel ? ` (${l.nivel})` : ""} - ${formatPeso(l.importe)}`
  ).join("\n");

  const fechaObj = new Date(ticket.fecha);
  const fechaStr = isNaN(fechaObj.getTime())
    ? ticket.fecha
    : new Intl.DateTimeFormat("es-MX", {
        dateStyle: "short",
        timeStyle: "short",
        timeZone: "America/Mazatlan",
      }).format(fechaObj);

  const formasPago = ticket.pagos.length > 0
    ? ticket.pagos.map((p) => p.forma.charAt(0).toUpperCase() + p.forma.slice(1)).join(", ")
    : "";

  return [
    `*${ticket.negocio}*`,
    "--------------------------------",
    `Folio: ${ticket.folio}`,
    `Fecha: ${fechaStr}`,
    ticket.cajero ? `Cajero: ${ticket.cajero}` : "",
    "--------------------------------",
    lineas,
    "--------------------------------",
    `*TOTAL: ${formatPeso(ticket.total)}*`,
    formasPago ? `Forma de pago: ${formasPago}` : "",
    ticket.aCredito ? "*A CRÉDITO*" : "",
    ticket.aCredito && ticket.clienteNombre ? `Cliente: ${ticket.clienteNombre}` : "",
    ticket.aCredito && ticket.saldoNuevo != null ? `Nuevo saldo: ${formatPeso(ticket.saldoNuevo)}` : "",
    "--------------------------------",
    "¡Gracias por su compra!"
  ].filter(Boolean).join("\n");
}
