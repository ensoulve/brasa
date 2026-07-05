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
	got := hex.EncodeToString(renderTicket(mustTicket(t, jsonEfectivo), zonaFija()))
	if got != goldenEfectivo {
		t.Fatalf("ESC-POS efectivo no coincide byte a byte con el agente Node\n got=%s\nwant=%s", got, goldenEfectivo)
	}
}

func TestGoldenTarjeta(t *testing.T) {
	got := hex.EncodeToString(renderTicket(mustTicket(t, jsonTarjeta), zonaFija()))
	if got != goldenTarjeta {
		t.Fatalf("ESC-POS tarjeta no coincide byte a byte con el agente Node\n got=%s\nwant=%s", got, goldenTarjeta)
	}
}

func TestContenidoTicket(t *testing.T) {
	b := RenderizarTicket(mustTicket(t, jsonEfectivo))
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
	b := RenderizarTicket(mustTicket(t, jsonEfectivo))
	if !bytes.Contains(b, cajon) {
		t.Error("debe incluir el pulso de cajón (ESC p)")
	}
	if !bytes.Contains(b, corte) {
		t.Error("debe incluir el corte de papel (GS V)")
	}
}

func TestTarjetaCortaPeroNoAbreCajon(t *testing.T) {
	b := RenderizarTicket(mustTicket(t, jsonTarjeta))
	if bytes.Contains(b, cajon) {
		t.Error("no debe abrir el cajón en pago con tarjeta")
	}
	if !bytes.Contains(b, corte) {
		t.Error("sí debe cortar el papel")
	}
}

func TestTarjetaSinLineaCambio(t *testing.T) {
	b := RenderizarTicket(mustTicket(t, jsonTarjeta))
	if bytes.Contains(b, []byte("Cambio")) {
		t.Error("un pago con tarjeta no lleva cambio")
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
