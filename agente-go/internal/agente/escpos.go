// ⚠️ CONGELADO desde Sprint 11A (agente tonto). El render canónico del ticket
// AHORA vive en la app: src/lib/impresion/escpos.ts (se despliega con git push,
// sin reinstalar el .exe). Este archivo se conserva SOLO para /imprimir (JSON,
// camino legado de agentes v1 en transición); una vez que toda instalación sea
// v>=2 se puede borrar junto con /imprimir y validar.go. NO agregar aquí
// cambios de layout del ticket (etiquetas, sellos, bloques nuevos) — van SOLO
// en escpos.ts. La prueba de paridad (escpos.test.ts) confirma que la app
// produce bytes idénticos a lo que este archivo producía. Ver AGENTS.md y
// docs/06-entrega/Sprint_11_Agente_Sin_Friccion.md.
//
// Renderiza un TicketVenta a bytes ESC-POS. Réplica 1:1 de agente/src/escpos.ts,
// que usa node-thermal-printer (tipo EPSON, code page WPC1252). La secuencia de
// bytes se verificó IDÉNTICA a la salida real de node-thermal-printer (ver el hex
// de referencia en escpos_test.go, capturado con ancho 48 = 80mm): mismo orden,
// mismos comandos de control, mismo relleno de espacios en leftRight, mismos
// guiones de drawLine, mismo pulso de cajón y corte.
//
// El ANCHO DE PAPEL es un ajuste por instalación (config.AnchoPapel, 58 u 80mm),
// NO un valor fijo: esto es una plataforma para cualquier tienda con cualquier
// impresora, no solo la del piloto (80mm). Una impresora de 58mm con un render
// pensado para 48 caracteres saca líneas envueltas a la mitad.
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

// AnchoCaracteres traduce el ancho FÍSICO del rollo de papel (mm) al conteo de
// caracteres por línea en fuente A (Epson): 80mm ≈ 48 caracteres, 58mm ≈ 32 —
// mismos valores que usan node-thermal-printer y el resto del software de POS
// térmico para esos dos anchos estándar. Cualquier valor no reconocido cae a 48
// (el comportamiento fijo que tenía el agente antes de este ajuste).
//
// No hace falta ningún comando ESC/POS adicional para pasar de 80 a 58mm: el
// ancho físico del rollo ya determina cuántos caracteres de fuente A cabe por
// línea (12 puntos cada uno a 180dpi); no se cambia fuente ni tamaño de texto
// entre los dos anchos, así que basta con el conteo de caracteres.
func AnchoCaracteres(anchoPapelMM int) int {
	if anchoPapelMM == 58 {
		return 32
	}
	return 48
}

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
// espacios, que la librería mete como Buffer sin codificar). `ancho` es el
// conteo de caracteres por línea para ESTA impresión (resuelto una sola vez por
// AnchoCaracteres al construir el builder) — todo lo que pliega texto, dibuja
// líneas o rellena columnas lo usa, nunca un número fijo.
type escposBuilder struct {
	buf   bytes.Buffer
	ancho int
}

func (b *escposBuilder) raw(p []byte)     { b.buf.Write(p) }
func (b *escposBuilder) texto(s string)   { b.buf.Write(codificarCP1252(s)) }
func (b *escposBuilder) newLine()         { b.buf.Write(ctlLF) }

// println = print(text) + append('\n'). print() pliega el texto a b.ancho
// (modo WORD) y une con "\n"; luego añade un '\n' final. Ambos '\n' son 0x0a.
func (b *escposBuilder) println(texto string) {
	for i, linea := range plegarPalabra(texto, b.ancho) {
		if i > 0 {
			b.buf.WriteByte('\n')
		}
		b.texto(linea)
	}
	b.buf.WriteByte('\n')
}

// drawLine = b.ancho guiones + newLine. Los guiones se escriben como bytes
// crudos (0x2d), igual que node-thermal-printer.
func (b *escposBuilder) drawLine() {
	for i := 0; i < b.ancho; i++ {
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
	relleno := b.ancho - utf8.RuneCountInString(izq) - utf8.RuneCountInString(der)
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
// igual que new Date(iso).toLocaleString en la app / agente Node). anchoPapelMM
// es el ancho FÍSICO del rollo (58 u 80, ver config.AnchoPapel) — se traduce a
// caracteres por línea con AnchoCaracteres.
func RenderizarTicket(t TicketVenta, anchoPapelMM int) []byte {
	return renderTicket(t, time.Local, anchoPapelMM)
}

// renderTicket es la implementación con zona horaria inyectable, para que las
// pruebas produzcan bytes deterministas (la fecha depende de la zona, como en
// Node). Sigue paso a paso el orden de renderizarTicket() de escpos.ts.
func renderTicket(t TicketVenta, loc *time.Location, anchoPapelMM int) []byte {
	b := &escposBuilder{ancho: AnchoCaracteres(anchoPapelMM)}

	// Constructor de ThermalPrinter con characterSet WPC1252 -> activa la página.
	b.raw(codePageWPC1252)

	// --- Encabezado ---
	b.raw(txtAlignCT)
	b.raw(txtBoldOn)
	b.println(t.Negocio)
	b.raw(txtBoldOff)

	// Reimpresión (Sprint 10C): bloque OPCIONAL. Si t.Reimpresion es false (toda
	// venta recién cobrada), NO se emite ni un byte aquí → el ESC-POS queda
	// idéntico al golden. Al reimprimir una copia desde /ventas se marca centrado
	// y en negrita "REIMPRESIÓN", para no confundir la copia con el original.
	if t.Reimpresion {
		b.raw(txtBoldOn)
		b.println("REIMPRESIÓN")
		b.raw(txtBoldOff)
	}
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
		cantStr := jsNumero(l.Cantidad)
		if l.VendidoPor == "peso" {
			cantStr += "kg"
		}
		// Nivel de mayoreo (Sprint 9A): se marca SOLO en las líneas no normales
		// (Nivel != nil y != "normal") con el nombre del nivel entre paréntesis.
		// Una línea normal sale idéntica al golden (mismo criterio que el bloque
		// de crédito). El precio impreso ya era correcto (sale del importe).
		nombre := l.Nombre
		if l.Nivel != nil && *l.Nivel != "" && *l.Nivel != "normal" {
			nombre += " (" + *l.Nivel + ")"
		}
		b.leftRight(cantStr+"  "+nombre, formatearPeso(l.Importe))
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

	// --- Crédito (Sprint 7) --- Bloque OPCIONAL: si t.ACredito es false (el
	// caso de toda venta normal), NO se emite ni un byte aquí, así que el ESC-POS
	// de una venta normal queda idéntico al golden. Centrado y en negrita "A
	// CRÉDITO", luego cliente y saldo alineados como el resto.
	if t.ACredito {
		b.raw(txtAlignCT)
		b.raw(txtBoldOn)
		b.println("A CRÉDITO")
		b.raw(txtBoldOff)
		b.raw(txtAlignLT)
		if t.ClienteNombre != nil && *t.ClienteNombre != "" {
			b.leftRight("Cliente", *t.ClienteNombre)
		}
		if t.SaldoNuevo != nil {
			b.leftRight("Saldo", formatearPeso(*t.SaldoNuevo))
		}
		b.drawLine()
	}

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
