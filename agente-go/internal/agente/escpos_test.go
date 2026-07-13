// Prueba del renderizador ESC-POS: un TicketVenta produce los bytes correctos,
// SIN impresora física. Réplica de agente/test/escpos.test.ts, MÁS una prueba
// de "byte a byte" contra el hex REAL capturado de node-thermal-printer (con la
// zona Mazatlán UTC-7 para que la fecha sea determinista) — la prueba más fuerte
// de paridad exacta con el agente Node.
package agente

import (
	"bytes"
	"encoding/hex"
	"testing"
	"unicode/utf8"
)

// Hex EXACTO producido por el agente Node (agente/src/escpos.ts +
// node-thermal-printer EPSON) para el fixture, con TZ=America/Mazatlan. Cualquier
// diferencia de un solo byte hace fallar la prueba.
const goldenEfectivo = "1b74101b61011b45015449454e44412050494c4f544f2028434f4d455243494f290a1b45002d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d0a1b6100466f6c696f3a2043312d30303030323520202020202020202020202020202030342f30372c2031313a333020612e6d2e0a43616a65726f3a2043616a65726f2050696c6f746f0a2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d0a312020436f636120636f6c612020202020202020202020202020202020202020202020202020202020202431382e35300a3220205361627269746173202020202020202020202020202020202020202020202020202020202020202433322e30300a2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d0a537562746f74616c202020202020202020202020202020202020202020202020202020202020202020202435302e35300a1b4501544f54414c202020202020202020202020202020202020202020202020202020202020202020202020202435302e35300a1b4500456665637469766f202020202020202020202020202020202020202020202020202020202020202020243130302e30300a43616d62696f2020202020202020202020202020202020202020202020202020202020202020202020202434392e35300a2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d0a1b6101a14772616369617320706f7220737520636f6d707261210a0a1b70001b70011b64041b64041d56001b40"

const goldenTarjeta = "1b74101b61011b45015449454e44412050494c4f544f2028434f4d455243494f290a1b45002d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d0a1b6100466f6c696f3a2043312d30303030323620202020202020202020202020202030342f30372c2031313a333520612e6d2e0a43616a65726f3a2043616a65726f2050696c6f746f0a2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d0a3120204c65636865202020202020202020202020202020202020202020202020202020202020202020202432362e30300a2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d0a537562746f74616c202020202020202020202020202020202020202020202020202020202020202020202432362e30300a1b4501544f54414c202020202020202020202020202020202020202020202020202020202020202020202020202432362e30300a1b45005461726a65746120202020202020202020202020202020202020202020202020202020202020202020202432362e30300a2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d2d0a1b6101a14772616369617320706f7220737520636f6d707261210a0a1b64041b64041d56001b40"

var (
	corte = []byte{0x1d, 0x56} // GS V — corte de papel
	cajon = []byte{0x1b, 0x70} // ESC p — pulso de cajón
)

func TestGoldenEfectivo(t *testing.T) {
	got := hex.EncodeToString(renderTicket(mustTicket(t, jsonEfectivo), zonaFija(), 80))
	if got != goldenEfectivo {
		t.Fatalf("ESC-POS efectivo no coincide byte a byte con el agente Node\n got=%s\nwant=%s", got, goldenEfectivo)
	}
}

func TestGoldenTarjeta(t *testing.T) {
	got := hex.EncodeToString(renderTicket(mustTicket(t, jsonTarjeta), zonaFija(), 80))
	if got != goldenTarjeta {
		t.Fatalf("ESC-POS tarjeta no coincide byte a byte con el agente Node\n got=%s\nwant=%s", got, goldenTarjeta)
	}
}

func TestContenidoTicket(t *testing.T) {
	b := RenderizarTicket(mustTicket(t, jsonEfectivo), 80)
	debe := []string{
		"TIENDA PILOTO (COMERCIO)", "C1-000025", "Cajero Piloto",
		"Coca cola", "Sabritas", "Subtotal", "TOTAL", "50.50",
		"Efectivo", "Cambio", "49.50", "Gracias",
	}
	for _, s := range debe {
		if !bytes.Contains(b, []byte(s)) {
			t.Errorf("el ticket no contiene %q", s)
		}
	}
}

func TestEfectivoPulsaCajonYCorta(t *testing.T) {
	b := RenderizarTicket(mustTicket(t, jsonEfectivo), 80)
	if !bytes.Contains(b, cajon) {
		t.Error("debe incluir el pulso de cajón (ESC p)")
	}
	if !bytes.Contains(b, corte) {
		t.Error("debe incluir el corte de papel (GS V)")
	}
}

func TestTarjetaCortaPeroNoAbreCajon(t *testing.T) {
	b := RenderizarTicket(mustTicket(t, jsonTarjeta), 80)
	if bytes.Contains(b, cajon) {
		t.Error("no debe abrir el cajón en pago con tarjeta")
	}
	if !bytes.Contains(b, corte) {
		t.Error("sí debe cortar el papel")
	}
}

func TestTarjetaSinLineaCambio(t *testing.T) {
	b := RenderizarTicket(mustTicket(t, jsonTarjeta), 80)
	if bytes.Contains(b, []byte("Cambio")) {
		t.Error("un pago con tarjeta no lleva cambio")
	}
}

// ---- Crédito (Sprint 7) ----

// Una venta a crédito imprime el marcador "A CRÉDITO" + cliente + saldo, y como
// no lleva efectivo no debe abrir el cajón. Se arma el ticket a mano (sin JSON)
// para no depender de un fixture nuevo.
func TestCreditoImprimeMarcador(t *testing.T) {
	cliente := "Juan Fiado"
	var saldo int64 = 12345
	tk := TicketVenta{
		Area:          AreaTicket,
		Negocio:       "TIENDA",
		Folio:         "C1-000030",
		Fecha:         "2026-07-04T18:30:00.000Z",
		Lineas:        []LineaTicket{{Nombre: "Frijol", Cantidad: 1, PrecioUnitario: 3000, Importe: 3000}},
		Subtotal:      3000,
		Total:         3000,
		Pagos:         []PagoTicket{}, // 100% crédito: sin pagos reales
		ACredito:      true,
		ClienteNombre: &cliente,
		SaldoNuevo:    &saldo,
	}
	b := renderTicket(tk, zonaFija(), 80)
	// "A CR" (prefijo ASCII de "A CRÉDITO"; la É es un byte CP1252, no UTF-8).
	for _, s := range []string{"A CR", "Cliente", "Juan Fiado", "Saldo", "$123.45"} {
		if !bytes.Contains(b, []byte(s)) {
			t.Errorf("el ticket a crédito no contiene %q", s)
		}
	}
	if bytes.Contains(b, cajon) {
		t.Error("una venta a crédito sin efectivo no debe abrir el cajón")
	}
	if !bytes.Contains(b, corte) {
		t.Error("sí debe cortar el papel")
	}
}

// Espejo: una venta normal NO debe imprimir el marcador de crédito (garantiza
// que el bloque es realmente opcional y no se cuela en tickets normales).
func TestVentaNormalSinMarcadorCredito(t *testing.T) {
	b := RenderizarTicket(mustTicket(t, jsonEfectivo), 80)
	if bytes.Contains(b, []byte("A CR")) {
		t.Error("una venta normal no debe imprimir el marcador de crédito")
	}
}

// ---- Niveles de precio (Sprint 9A) ----

// Una línea a nivel de mayoreo imprime "(nombre del nivel)" junto al producto;
// una línea normal (Nivel nil) sale sin paréntesis. Se arma a mano para no
// depender de un fixture nuevo.
func TestNivelMayoreoImprimeEtiqueta(t *testing.T) {
	mayoreo := "Mayoreo"
	tk := TicketVenta{
		Area:    AreaTicket,
		Negocio: "TIENDA",
		Folio:   "C1-000031",
		Fecha:   "2026-07-04T18:30:00.000Z",
		Lineas: []LineaTicket{
			{Nombre: "Refresco 2L", Cantidad: 3, PrecioUnitario: 2500, Importe: 7500, Nivel: &mayoreo},
			{Nombre: "Pan", Cantidad: 1, PrecioUnitario: 1500, Importe: 1500}, // normal
		},
		Subtotal: 9000,
		Total:    9000,
		Pagos:    []PagoTicket{{Forma: FormaEfectivo, Monto: 9000, Recibido: ptrInt64(9000), Cambio: ptrInt64(0)}},
	}
	b := renderTicket(tk, zonaFija(), 80)
	if !bytes.Contains(b, []byte("Refresco 2L (Mayoreo)")) {
		t.Error("la línea de mayoreo debe imprimir el nombre del nivel entre paréntesis")
	}
	// La línea normal no debe llevar paréntesis de nivel.
	if bytes.Contains(b, []byte("Pan (")) {
		t.Error("una línea normal (Nivel nil) no debe imprimir etiqueta de nivel")
	}
}

// Un Nivel == "normal" (defensa: la app no lo manda, pero si llegara) NO debe
// ensuciar la línea — se trata igual que nil.
func TestNivelNormalNoEnsucia(t *testing.T) {
	normal := "normal"
	tk := TicketVenta{
		Area:     AreaTicket,
		Negocio:  "TIENDA",
		Folio:    "C1-000032",
		Fecha:    "2026-07-04T18:30:00.000Z",
		Lineas:   []LineaTicket{{Nombre: "Pan", Cantidad: 1, PrecioUnitario: 1500, Importe: 1500, Nivel: &normal}},
		Subtotal: 1500,
		Total:    1500,
		Pagos:    []PagoTicket{{Forma: FormaTarjeta, Monto: 1500}},
	}
	b := renderTicket(tk, zonaFija(), 80)
	if bytes.Contains(b, []byte("Pan (")) {
		t.Error(`un Nivel == "normal" no debe imprimir etiqueta`)
	}
}

// ---- Reimpresión (Sprint 10C) ----

// Un ticket marcado Reimpresion imprime "REIMPRESIÓN" en el encabezado; una
// venta normal (Reimpresion false, el caso de todo ticket recién cobrado) NO,
// así el golden no cambia. Se arma a mano para no depender de un fixture nuevo.
func TestReimpresionImprimeEtiqueta(t *testing.T) {
	tk := TicketVenta{
		Area:        AreaTicket,
		Negocio:     "TIENDA",
		Folio:       "C1-000047",
		Fecha:       "2026-07-12T18:30:00.000Z",
		Lineas:      []LineaTicket{{Nombre: "Pan", Cantidad: 1, PrecioUnitario: 1500, Importe: 1500}},
		Subtotal:    1500,
		Total:       1500,
		Pagos:       []PagoTicket{{Forma: FormaEfectivo, Monto: 1500, Recibido: ptrInt64(1500), Cambio: ptrInt64(0)}},
		Reimpresion: true,
	}
	b := renderTicket(tk, zonaFija(), 80)
	if !bytes.Contains(b, codificarCP1252("REIMPRESIÓN")) {
		t.Error("una reimpresión debe marcar el encabezado con REIMPRESIÓN")
	}
}

// Una venta normal (Reimpresion ausente = false) no debe llevar la marca — el
// ticket recién cobrado sale idéntico al golden.
func TestVentaNormalSinMarcadorReimpresion(t *testing.T) {
	b := RenderizarTicket(mustTicket(t, jsonEfectivo), 80)
	if bytes.Contains(b, codificarCP1252("REIMPRESIÓN")) {
		t.Error("una venta normal no debe imprimir el marcador de reimpresión")
	}
}

func ptrInt64(v int64) *int64 { return &v }

// ---- Ancho de papel configurable (58 / 80mm) ----

func TestAnchoCaracteres(t *testing.T) {
	casos := []struct {
		mm       int
		esperado int
	}{
		{80, 48}, {58, 32},
		{0, 48}, {70, 48}, {100, 48}, {-1, 48}, // valores no reconocidos -> default 80mm
	}
	for _, c := range casos {
		if got := AnchoCaracteres(c.mm); got != c.esperado {
			t.Errorf("AnchoCaracteres(%d) = %d, se esperaba %d", c.mm, got, c.esperado)
		}
	}
}

// TestRenderRespetaAnchoPapel confirma que drawLine() dibuja EXACTAMENTE el
// conteo de guiones del ancho elegido — ni más (se pasaría del rollo) ni menos
// (dejaría la línea divisoria corta). Es la prueba end-to-end de que
// config.AnchoPapel de verdad cambia el ESC-POS que sale, no solo un valor que
// se guarda y no se usa.
func TestRenderRespetaAnchoPapel(t *testing.T) {
	guiones := func(n int) []byte { return bytes.Repeat([]byte{'-'}, n) }
	for _, c := range []struct{ mm, ancho int }{{80, 48}, {58, 32}} {
		b := renderTicket(mustTicket(t, jsonEfectivo), zonaFija(), c.mm)
		if !bytes.Contains(b, guiones(c.ancho)) {
			t.Errorf("ancho %dmm: no se encontró una racha de %d guiones (drawLine)", c.mm, c.ancho)
		}
		if bytes.Contains(b, guiones(c.ancho+1)) {
			t.Errorf("ancho %dmm: se encontró una racha de %d guiones — drawLine se pasó del ancho", c.mm, c.ancho+1)
		}
	}
}

// TestPlegarPalabraRespetaAncho confirma que el plegado de texto (negocio/pie,
// vía println) nunca produce una línea más larga que el ancho configurado —
// ejercitado directamente en 58 y 80 para no depender de qué tan largo sea el
// nombre del negocio de un fixture en particular.
func TestPlegarPalabraRespetaAncho(t *testing.T) {
	texto := "Tienda Piloto de Abarrotes y Forrajes Don Lalo Sucursal Centro"
	for _, ancho := range []int{AnchoCaracteres(58), AnchoCaracteres(80)} {
		for _, linea := range plegarPalabra(texto, ancho) {
			if n := utf8.RuneCountInString(linea); n > ancho {
				t.Errorf("ancho=%d: línea %q tiene %d caracteres (excede el ancho)", ancho, linea, n)
			}
		}
	}
}

func TestFormatearPeso(t *testing.T) {
	casos := []struct {
		centavos int64
		esperado string
	}{
		{0, "$0.00"}, {1, "$0.01"}, {50, "$0.50"}, {100, "$1.00"},
		{1850, "$18.50"}, {5050, "$50.50"}, {4950, "$49.50"},
		{123456, "$1,234.56"}, {100000, "$1,000.00"}, {999, "$9.99"},
		{10000, "$100.00"}, {-150, "-$1.50"},
	}
	for _, c := range casos {
		if got := formatearPeso(c.centavos); got != c.esperado {
			t.Errorf("formatearPeso(%d) = %q, se esperaba %q", c.centavos, got, c.esperado)
		}
	}
}

func TestFormatearFechaHora(t *testing.T) {
	loc := zonaFija()
	casos := []struct {
		iso      string
		esperado string
	}{
		{"2026-07-04T18:30:00.000Z", "04/07, 11:30 a.m."},
		{"2026-07-04T18:35:00.000Z", "04/07, 11:35 a.m."},
		{"2026-01-02T05:07:00.000Z", "01/01, 10:07 p.m."},
	}
	for _, c := range casos {
		if got := formatearFechaHora(c.iso, loc); got != c.esperado {
			t.Errorf("formatearFechaHora(%q) = %q, se esperaba %q", c.iso, got, c.esperado)
		}
	}
}
