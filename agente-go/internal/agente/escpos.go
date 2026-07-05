// Renderiza un TicketVenta a bytes ESC-POS. Réplica 1:1 de agente/src/escpos.ts,
// que usa node-thermal-printer (tipo EPSON, code page WPC1252, ancho 48). La
// secuencia de bytes se verificó IDÉNTICA a la salida real de node-thermal-printer
// (ver el hex de referencia en escpos_test.go): mismo orden, mismos comandos de
// control, mismo relleno de espacios en leftRight, mismos 48 guiones de drawLine,
// mismo pulso de cajón y corte.
//
// Esta función SOLO arma los bytes; NO abre la impresora. El envío (red o USB)
// vive en impresora-red.go / impresora-usb-*.go, para poder probar el ESC-POS
// sin hardware.
package agente

import (
	"bytes"
	"math"
	"strconv"
	"time"
	"unicode/utf8"
)

// 80mm en fuente A ≈ 48 caracteres. node-thermal-printer trunca/rellena leftRight
// a este ancho; si el rollo real es de 58mm el driver reajusta.
const anchoTicket = 48

// Comandos ESC-POS EPSON (idénticos a lib/types/epson-config.js de
// node-thermal-printer).
var (
	codePageWPC1252 = []byte{0x1b, 0x74, 0x10} // ESC t 16 — activa Windows-1252
	txtAlignCT      = []byte{0x1b, 0x61, 0x01} // ESC a 1 — centrar
	txtAlignLT      = []byte{0x1b, 0x61, 0x00} // ESC a 0 — izquierda
	txtBoldOn       = []byte{0x1b, 0x45, 0x01} // ESC E 1 — negrita on
	txtBoldOff      = []byte{0x1b, 0x45, 0x00} // ESC E 0 — negrita off
	ctlLF           = []byte{0x0a}             // LF — avance de línea
	cdKick2         = []byte{0x1b, 0x70, 0x00} // ESC p 0 — pulso cajón pin 2
	cdKick5         = []byte{0x1b, 0x70, 0x01} // ESC p 1 — pulso cajón pin 5
	ctlVT           = []byte{0x1b, 0x64, 0x04} // ESC d 4 — tab vertical (cut usa 2)
	paperFullCut    = []byte{0x1d, 0x56, 0x00} // GS V 0 — corte total
	hwInit          = []byte{0x1b, 0x40}       // ESC @ — reset (cut lo emite al final)
)

// escposBuilder acumula bytes imitando los métodos de node-thermal-printer que
// usa escpos.ts. `texto` codifica a CP1252 (como append() de la librería con la
// página WPC1252 activa); `raw` escribe bytes tal cual (comandos y los guiones/
// espacios, que la librería mete como Buffer sin codificar).
type escposBuilder struct {
	buf bytes.Buffer
}

func (b *escposBuilder) raw(p []byte)     { b.buf.Write(p) }
func (b *escposBuilder) texto(s string)   { b.buf.Write(codificarCP1252(s)) }
func (b *escposBuilder) newLine()         { b.buf.Write(ctlLF) }

// println = print(text) + append('\n'). print() pliega el texto a `ancho`
// (modo WORD) y une con "\n"; luego añade un '\n' final. Ambos '\n' son 0x0a.
func (b *escposBuilder) println(texto string) {
	for i, linea := range plegarPalabra(texto, anchoTicket) {
		if i > 0 {
			b.buf.WriteByte('\n')
		}
		b.texto(linea)
	}
	b.buf.WriteByte('\n')
}

// drawLine = `ancho` guiones + newLine. Los guiones se escriben como bytes
// crudos (0x2d), igual que node-thermal-printer.
func (b *escposBuilder) drawLine() {
	for i := 0; i < anchoTicket; i++ {
		b.buf.WriteByte('-')
	}
	b.newLine()
}

// leftRight = texto izq + relleno de espacios + texto der + newLine. El relleno
// se calcula con la LONGITUD EN CARACTERES (runas) de los strings originales,
// no en bytes — igual que `.length` (unidades UTF-16) de JS para el subconjunto
// CP1252, donde cada carácter imprimible es una sola runa. Si no cabe (relleno
// negativo), no se meten espacios (el loop no corre).
func (b *escposBuilder) leftRight(izq, der string) {
	b.texto(izq)
	relleno := anchoTicket - utf8.RuneCountInString(izq) - utf8.RuneCountInString(der)
	for i := 0; i < relleno; i++ {
		b.buf.WriteByte(' ')
	}
	b.texto(der)
	b.newLine()
}

// etiquetaForma es el ETIQUETA_FORMA de escpos.ts.
func etiquetaForma(f FormaPago) string {
	switch f {
	case FormaEfectivo:
		return "Efectivo"
	case FormaTarjeta:
		return "Tarjeta"
	case FormaTransferencia:
		return "Transferencia"
	default:
		return string(f)
	}
}

// jsNumero replica `${n}` de JavaScript para la cantidad de una línea (un
// number): entero sin decimales ("1", "2"), fracción con punto ("0.5", "1.5").
func jsNumero(f float64) string {
	if f == math.Trunc(f) && math.Abs(f) < 1e15 {
		return strconv.FormatInt(int64(f), 10)
	}
	return strconv.FormatFloat(f, 'g', -1, 64)
}

// RenderizarTicket arma los bytes ESC-POS para producción (zona horaria local,
// igual que new Date(iso).toLocaleString en la app / agente Node).
func RenderizarTicket(t TicketVenta) []byte {
	return renderTicket(t, time.Local)
}

// renderTicket es la implementación con zona horaria inyectable, para que las
// pruebas produzcan bytes deterministas (la fecha depende de la zona, como en
// Node). Sigue paso a paso el orden de renderizarTicket() de escpos.ts.
func renderTicket(t TicketVenta, loc *time.Location) []byte {
	b := &escposBuilder{}

	// Constructor de ThermalPrinter con characterSet WPC1252 -> activa la página.
	b.raw(codePageWPC1252)

	// --- Encabezado ---
	b.raw(txtAlignCT)
	b.raw(txtBoldOn)
	b.println(t.Negocio)
	b.raw(txtBoldOff)
	b.drawLine()

	// --- Folio / fecha / cajero ---
	b.raw(txtAlignLT)
	b.leftRight("Folio: "+t.Folio, formatearFechaHora(t.Fecha, loc))
	if t.Cajero != nil && *t.Cajero != "" {
		b.println("Cajero: " + *t.Cajero)
	}
	b.drawLine()

	// --- Líneas ---
	for _, l := range t.Lineas {
		b.leftRight(jsNumero(l.Cantidad)+"  "+l.Nombre, formatearPeso(l.Importe))
	}
	b.drawLine()

	// --- Totales ---
	b.leftRight("Subtotal", formatearPeso(t.Subtotal))
	b.raw(txtBoldOn)
	b.leftRight("TOTAL", formatearPeso(t.Total))
	b.raw(txtBoldOff)

	// --- Pagos ---
	for _, p := range t.Pagos {
		monto := p.Monto
		if p.Recibido != nil { // recibido ?? monto (nullish: 0 es válido)
			monto = *p.Recibido
		}
		b.leftRight(etiquetaForma(p.Forma), formatearPeso(monto))
		if p.Forma == FormaEfectivo && p.Cambio != nil {
			b.leftRight("Cambio", formatearPeso(*p.Cambio))
		}
	}
	b.drawLine()

	// --- Pie ---
	b.raw(txtAlignCT)
	b.println("¡Gracias por su compra!")
	b.newLine()

	// Pulso de cajón ANTES del corte: SOLO si abrirCajon (ya decidido por la app,
	// el agente no lo recalcula). openCashDrawer() = CD_KICK_2 + CD_KICK_5.
	if t.AbrirCajon {
		b.raw(cdKick2)
		b.raw(cdKick5)
	}

	// cut(): 2 tabs verticales + corte total + reset de hardware.
	b.raw(ctlVT)
	b.raw(ctlVT)
	b.raw(paperFullCut)
	b.raw(hwInit)

	return b.buf.Bytes()
}

// plegarPalabra replica _fold(text, lineSize, breakWord=true) de core.js (modo
// WORD): parte en '\n', y las líneas más largas que lineSize se cortan en el
// ÚLTIMO espacio dentro de los primeros lineSize caracteres (o a lineSize si no
// hay espacio). Mide en runas (= unidades UTF-16 para el rango CP1252).
func plegarPalabra(texto string, lineSize int) []string {
	var out []string
	for _, linea := range splitLineas(texto) {
		cur := []rune(linea)
		for len(cur) > lineSize {
			seg := cur[:lineSize]
			idx := ultimoEspacio(seg) // -1 si no hay
			next := lineSize
			if idx > 0 {
				seg = seg[:idx]
				next = idx + 1 // se salta el espacio
			}
			out = append(out, string(seg))
			cur = cur[next:]
		}
		if len(cur) > 0 {
			out = append(out, string(cur))
		}
	}
	return out
}

// splitLineas parte por '\n' conservando segmentos vacíos, como String.split.
func splitLineas(s string) []string {
	var res []string
	inicio := 0
	for i := 0; i < len(s); i++ {
		if s[i] == '\n' {
			res = append(res, s[inicio:i])
			inicio = i + 1
		}
	}
	res = append(res, s[inicio:])
	return res
}

// ultimoEspacio devuelve el índice (en runas) del último carácter de espacio en
// blanco de seg, o -1 si no hay. Equivale a /\s(?!.*\s)/ en JS.
func ultimoEspacio(seg []rune) int {
	for i := len(seg) - 1; i >= 0; i-- {
		if esEspacio(seg[i]) {
			return i
		}
	}
	return -1
}

func esEspacio(r rune) bool {
	switch r {
	case ' ', '\t', '\n', '\v', '\f', '\r', 0x00A0, 0x2028, 0x2029, 0xFEFF:
		return true
	}
	return false
}
