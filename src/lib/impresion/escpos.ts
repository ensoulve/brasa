// Renderizador ESC-POS del ticket — AHORA EN LA APP (Sprint 11A · agente tonto).
//
// ⭐ FUENTE CANÓNICA del papel térmico. Antes el render vivía DENTRO del agente
// Go (agente-go/internal/agente/escpos.go), lo que obligaba a recompilar y
// REINSTALAR el .exe cada vez que cambiaba el ticket (mayoreo 9A, "A CRÉDITO" 7,
// "REIMPRESIÓN" 10C). Ahora se arma aquí, se despliega con la web (fricción
// cero) y se manda al agente como BYTES CRUDOS (POST /imprimir-crudo); el agente
// solo los empuja a la impresora. Ver docs/06-entrega/Sprint_11_Agente_Sin_Friccion.md.
//
// Es un PORT 1:1 del renderizador Go, que a su vez replica byte a byte la salida
// de node-thermal-printer (EPSON, code page WPC1252). El test de paridad
// (escpos.test.ts) confirma bytes IDÉNTICOS contra los golden hex del agente Go
// — si un byte cambia, el test truena. `escpos.go` queda CONGELADO como
// referencia (los cambios de ticket van SOLO aquí, ver AGENTS.md).
//
// Módulo puro (sin "use client"/"use server"): solo produce bytes a partir del
// TicketVenta, no toca red ni DOM.

import type { TicketVenta, PagoTicket } from "./ticket";
import type { FormaPago } from "@/lib/types";

// --- Comandos ESC-POS EPSON (idénticos a epson-config de node-thermal-printer) ---
const CODE_PAGE_WPC1252 = [0x1b, 0x74, 0x10]; // ESC t 16 — activa Windows-1252
const TXT_ALIGN_CT = [0x1b, 0x61, 0x01];      // ESC a 1 — centrar
const TXT_ALIGN_LT = [0x1b, 0x61, 0x00];      // ESC a 0 — izquierda
const TXT_BOLD_ON = [0x1b, 0x45, 0x01];       // ESC E 1 — negrita on
const TXT_BOLD_OFF = [0x1b, 0x45, 0x00];      // ESC E 0 — negrita off
const CD_KICK_2 = [0x1b, 0x70, 0x00];         // ESC p 0 — pulso cajón pin 2
const CD_KICK_5 = [0x1b, 0x70, 0x01];         // ESC p 1 — pulso cajón pin 5
const CTL_VT = [0x1b, 0x64, 0x04];            // ESC d 4 — tab vertical (cut usa 2)
const PAPER_FULL_CUT = [0x1d, 0x56, 0x00];    // GS V 0 — corte total
const HW_INIT = [0x1b, 0x40];                 // ESC @ — reset

const ETIQUETA_FORMA: Record<FormaPago, string> = {
  efectivo: "Efectivo",
  tarjeta: "Tarjeta",
  transferencia: "Transferencia",
};

// AnchoCaracteres: ancho físico del rollo (mm) -> caracteres por línea en fuente
// A. 80mm ≈ 48, 58mm ≈ 32. Cualquier otro cae a 48 (el default histórico).
export function anchoCaracteres(anchoPapelMM: number): number {
  return anchoPapelMM === 58 ? 32 : 48;
}

// ---------------------------------------------------------------------------
// CP1252: port de cp1252.go. ASCII y U+00A0..U+00FF = mismo byte (Latin-1, que
// CP1252 hereda: ahí caen á é í ó ú ñ ü ¡ ¿…). 0x80..0x9F = especiales de
// CP1252. Cualquier otro (CJK/emoji) -> '?'.
// ---------------------------------------------------------------------------
const ESPECIALES_CP1252: Record<number, number> = {
  0x20ac: 0x80, 0x201a: 0x82, 0x0192: 0x83, 0x201e: 0x84, 0x2026: 0x85,
  0x2020: 0x86, 0x2021: 0x87, 0x02c6: 0x88, 0x2030: 0x89, 0x0160: 0x8a,
  0x2039: 0x8b, 0x0152: 0x8c, 0x017d: 0x8e, 0x2018: 0x91, 0x2019: 0x92,
  0x201c: 0x93, 0x201d: 0x94, 0x2022: 0x95, 0x2013: 0x96, 0x2014: 0x97,
  0x02dc: 0x98, 0x2122: 0x99, 0x0161: 0x9a, 0x203a: 0x9b, 0x0153: 0x9c,
  0x017e: 0x9e, 0x0178: 0x9f,
};

function codificarCP1252(s: string, out: number[]): void {
  for (const ch of s) {
    const r = ch.codePointAt(0)!;
    if (r <= 0x7f) out.push(r);
    else if (r >= 0xa0 && r <= 0xff) out.push(r);
    else out.push(ESPECIALES_CP1252[r] ?? 0x3f); // '?'
  }
}

// ---------------------------------------------------------------------------
// Formato de dinero y fecha: port de formato.go (manual, para no depender de
// Intl y quedar byte-idéntico). dinero: 5050 -> "$50.50"; -300 -> "-$3.00".
// ---------------------------------------------------------------------------
export function formatearPeso(centavos: number): string {
  const negativo = centavos < 0;
  const abs = Math.abs(centavos);
  const entero = Math.floor(abs / 100);
  const cents = abs % 100;
  return (
    (negativo ? "-" : "") +
    "$" +
    agruparMiles(entero) +
    "." +
    (cents < 10 ? "0" : "") +
    cents
  );
}

function agruparMiles(n: number): string {
  const s = String(n);
  if (s.length <= 3) return s;
  let primero = s.length % 3;
  if (primero === 0) primero = 3;
  let out = s.slice(0, primero);
  for (let i = primero; i < s.length; i += 3) out += "," + s.slice(i, i + 3);
  return out;
}

// formatearFechaHora: "DD/MM, HH:MM a.m./p.m." (12h). Por defecto usa la zona
// LOCAL del navegador (la PC del mostrador) — igual que el agente Go usaba
// time.Local. Se puede inyectar otra (el test usa un offset fijo de -7 para
// reproducir el golden capturado con America/Mazatlan). Si el ISO no parsea,
// devuelve el texto tal cual.
export function formatearFechaHora(
  iso: string,
  componentes: (iso: string) => FechaComp | null = componentesLocal,
): string {
  const c = componentes(iso);
  if (!c) return iso;
  const ampm = c.h24 >= 12 ? "p.m." : "a.m.";
  let h12 = c.h24 % 12;
  if (h12 === 0) h12 = 12;
  return `${dos(c.dia)}/${dos(c.mes)}, ${dos(h12)}:${dos(c.min)} ${ampm}`;
}

export interface FechaComp {
  dia: number;
  mes: number; // 1-12
  h24: number;
  min: number;
}

function componentesLocal(iso: string): FechaComp | null {
  const d = new Date(iso);
  if (isNaN(d.getTime())) return null;
  return { dia: d.getDate(), mes: d.getMonth() + 1, h24: d.getHours(), min: d.getMinutes() };
}

// Componentes en un offset FIJO de horas respecto a UTC (para pruebas
// deterministas, sin depender de la base de zonas horarias de la plataforma).
export function componentesOffset(iso: string, offsetHoras: number): FechaComp | null {
  const d = new Date(iso);
  if (isNaN(d.getTime())) return null;
  const shifted = new Date(d.getTime() + offsetHoras * 3600 * 1000);
  return {
    dia: shifted.getUTCDate(),
    mes: shifted.getUTCMonth() + 1,
    h24: shifted.getUTCHours(),
    min: shifted.getUTCMinutes(),
  };
}

function dos(n: number): string {
  return n < 10 ? "0" + n : String(n);
}

// jsNumero: replica `${n}` de JS para la cantidad de una línea (entero sin
// decimales, fracción con punto).
function jsNumero(f: number): string {
  return Number.isInteger(f) && Math.abs(f) < 1e15 ? String(Math.trunc(f)) : String(f);
}

// ---------------------------------------------------------------------------
// Builder ESC-POS: port de escposBuilder (escpos.go). Acumula bytes; `texto`
// codifica a CP1252, `raw` escribe comandos/guiones/espacios tal cual. `ancho`
// = caracteres por línea (resuelto una vez por anchoCaracteres).
// ---------------------------------------------------------------------------
class EscPosBuilder {
  readonly buf: number[] = [];
  // `ancho` se declara como campo explícito (no como "parameter property"
  // `constructor(readonly ancho)`): el modo type-stripping de `node --test`
  // no soporta parameter properties (requieren emitir código), y el test de
  // paridad corre justo con ese modo.
  readonly ancho: number;
  constructor(ancho: number) {
    this.ancho = ancho;
  }

  raw(bytes: number[]): void {
    for (const b of bytes) this.buf.push(b);
  }
  texto(s: string): void {
    codificarCP1252(s, this.buf);
  }
  newLine(): void {
    this.buf.push(0x0a);
  }
  // println = print(text plegado en modo WORD, unido por '\n') + '\n' final.
  println(t: string): void {
    const lineas = plegarPalabra(t, this.ancho);
    for (let i = 0; i < lineas.length; i++) {
      if (i > 0) this.buf.push(0x0a);
      this.texto(lineas[i]);
    }
    this.buf.push(0x0a);
  }
  // drawLine = ancho guiones (0x2d) + newLine.
  drawLine(): void {
    for (let i = 0; i < this.ancho; i++) this.buf.push(0x2d);
    this.newLine();
  }
  // leftRight = izq + relleno de espacios + der + newLine. El relleno se mide en
  // PUNTOS DE CÓDIGO (como RuneCountInString de Go), no bytes ni unidades UTF-16.
  leftRight(izq: string, der: string): void {
    this.texto(izq);
    const relleno = this.ancho - cuentaRunas(izq) - cuentaRunas(der);
    for (let i = 0; i < relleno; i++) this.buf.push(0x20);
    this.texto(der);
    this.newLine();
  }
}

// Cuenta puntos de código (como RuneCountInString de Go): el spread itera por
// code points, no por unidades UTF-16.
function cuentaRunas(s: string): number {
  return [...s].length;
}

function etiquetaForma(f: FormaPago): string {
  return ETIQUETA_FORMA[f] ?? f;
}

// ---------------------------------------------------------------------------
// renderizarEscPos: arma los bytes ESC-POS de un TicketVenta. Sigue paso a paso
// el orden de renderTicket() de escpos.go. `anchoPapelMM` = ancho físico (58/80).
// `formatFecha` se inyecta para pruebas deterministas (default = zona local).
// ---------------------------------------------------------------------------
export function renderizarEscPos(
  ticket: TicketVenta,
  anchoPapelMM: number,
  formatFecha: (iso: string) => string = (iso) => formatearFechaHora(iso),
): Uint8Array {
  const b = new EscPosBuilder(anchoCaracteres(anchoPapelMM));

  // Constructor con characterSet WPC1252 -> activa la página.
  b.raw(CODE_PAGE_WPC1252);

  // --- Encabezado ---
  b.raw(TXT_ALIGN_CT);
  b.raw(TXT_BOLD_ON);
  b.println(ticket.negocio);
  b.raw(TXT_BOLD_OFF);

  // Reimpresión (Sprint 10C): bloque OPCIONAL. Ausente/false (toda venta recién
  // cobrada) => no se emite ni un byte aquí => idéntico al golden. Al reimprimir
  // una copia desde /ventas se marca "REIMPRESIÓN".
  if (ticket.reimpresion) {
    b.raw(TXT_BOLD_ON);
    b.println("REIMPRESIÓN");
    b.raw(TXT_BOLD_OFF);
  }
  b.drawLine();

  // --- Folio / fecha / cajero ---
  b.raw(TXT_ALIGN_LT);
  b.leftRight("Folio: " + ticket.folio, formatFecha(ticket.fecha));
  if (ticket.cajero && ticket.cajero !== "") b.println("Cajero: " + ticket.cajero);
  b.drawLine();

  // --- Líneas ---
  for (const l of ticket.lineas) {
    let cantStr = jsNumero(l.cantidad);
    if (l.vendidoPor === "peso") cantStr += "kg";
    // Nivel de mayoreo (9A): solo en líneas NO normales (nivel presente y != "normal").
    let nombre = l.nombre;
    if (l.nivel && l.nivel !== "" && l.nivel !== "normal") nombre += " (" + l.nivel + ")";
    b.leftRight(cantStr + "  " + nombre, formatearPeso(l.importe));
  }
  b.drawLine();

  // --- Totales ---
  b.leftRight("Subtotal", formatearPeso(ticket.subtotal));
  b.raw(TXT_BOLD_ON);
  b.leftRight("TOTAL", formatearPeso(ticket.total));
  b.raw(TXT_BOLD_OFF);

  // --- Pagos ---
  for (const p of ticket.pagos as PagoTicket[]) {
    const monto = p.recibido ?? p.monto; // recibido ?? monto (nullish: 0 es válido)
    b.leftRight(etiquetaForma(p.forma), formatearPeso(monto));
    if (p.forma === "efectivo" && p.cambio != null) {
      b.leftRight("Cambio", formatearPeso(p.cambio));
    }
  }
  b.drawLine();

  // --- Crédito (Sprint 7): bloque OPCIONAL, byte-idéntico si aCredito es false. ---
  if (ticket.aCredito) {
    b.raw(TXT_ALIGN_CT);
    b.raw(TXT_BOLD_ON);
    b.println("A CRÉDITO");
    b.raw(TXT_BOLD_OFF);
    b.raw(TXT_ALIGN_LT);
    if (ticket.clienteNombre && ticket.clienteNombre !== "") {
      b.leftRight("Cliente", ticket.clienteNombre);
    }
    if (ticket.saldoNuevo != null) {
      b.leftRight("Saldo", formatearPeso(ticket.saldoNuevo));
    }
    b.drawLine();
  }

  // --- Pie ---
  b.raw(TXT_ALIGN_CT);
  b.println("¡Gracias por su compra!");
  b.newLine();

  // Pulso de cajón ANTES del corte: SOLO si abrirCajon (ya decidido por la app).
  if (ticket.abrirCajon) {
    b.raw(CD_KICK_2);
    b.raw(CD_KICK_5);
  }

  // cut(): 2 tabs verticales + corte total + reset de hardware.
  b.raw(CTL_VT);
  b.raw(CTL_VT);
  b.raw(PAPER_FULL_CUT);
  b.raw(HW_INIT);

  return Uint8Array.from(b.buf);
}

// ---------------------------------------------------------------------------
// plegarPalabra: port de plegarPalabra (escpos.go) — modo WORD de core.js.
// Parte en '\n'; las líneas más largas que lineSize se cortan en el ÚLTIMO
// espacio dentro de los primeros lineSize caracteres (o a lineSize si no hay).
// Mide en puntos de código.
// ---------------------------------------------------------------------------
function plegarPalabra(texto: string, lineSize: number): string[] {
  const out: string[] = [];
  for (const linea of splitLineas(texto)) {
    let cur = [...linea];
    while (cur.length > lineSize) {
      let seg = cur.slice(0, lineSize);
      const idx = ultimoEspacio(seg); // -1 si no hay
      let next = lineSize;
      if (idx > 0) {
        seg = seg.slice(0, idx);
        next = idx + 1; // se salta el espacio
      }
      out.push(seg.join(""));
      cur = cur.slice(next);
    }
    if (cur.length > 0) out.push(cur.join(""));
  }
  return out;
}

// splitLineas: parte por '\n' conservando segmentos vacíos (como String.split).
function splitLineas(s: string): string[] {
  return s.split("\n");
}

function ultimoEspacio(seg: string[]): number {
  for (let i = seg.length - 1; i >= 0; i--) {
    if (esEspacio(seg[i])) return i;
  }
  return -1;
}

// Mismo conjunto que esEspacio() de escpos.go (equivale a /\s(?!.*\s)/ de JS):
// espacio, tab, LF, VT, FF, CR, NBSP (U+00A0), U+2028, U+2029, BOM (U+FEFF).
const ESPACIOS = new Set([0x20, 0x09, 0x0a, 0x0b, 0x0c, 0x0d, 0x00a0, 0x2028, 0x2029, 0xfeff]);

function esEspacio(r: string): boolean {
  const cp = r.codePointAt(0);
  return cp != null && ESPACIOS.has(cp);
}
