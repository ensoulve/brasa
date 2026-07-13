// Pruebas del endpoint /imprimir-crudo (Sprint 11A · agente tonto): el agente
// empuja los bytes ESC-POS TAL CUAL al transporte, sin renderizar ni validar el
// ticket, con el mismo candado de auth que /imprimir. Reusa los helpers de
// comun_test.go (armarEspia captura lo que se manda al transporte, sin hardware).
package agente

import (
	"bytes"
	"encoding/json"
	"net/http"
	"testing"
)

func TestImprimirCrudoEmpujaBytesTalCual(t *testing.T) {
	e, imp := armarEspia([]string{"Mi Impresora"})
	cfg := configBase(TransporteUsb, "Mi Impresora")
	base, cerrar := levantar(t, cfg, imp)
	defer cerrar()

	crudo := []byte{0x1b, 0x40, 0x48, 0x6f, 0x6c, 0x61, 0x0a} // ESC @ + "Hola\n"
	code, _ := pedir(t, http.MethodPost, base+"/imprimir-crudo", encabezadosImprimir(), string(crudo))
	if code != http.StatusOK {
		t.Fatalf("esperaba 200, fue %d", code)
	}

	e.mu.Lock()
	defer e.mu.Unlock()
	if len(e.usb) != 1 {
		t.Fatalf("esperaba 1 trabajo USB, hubo %d", len(e.usb))
	}
	if !bytes.Equal(e.usb[0].datos, crudo) {
		t.Errorf("el agente debe empujar los bytes TAL CUAL\n got=%v\nwant=%v", e.usb[0].datos, crudo)
	}
}

func TestImprimirCrudoCuerpoVacioEs400(t *testing.T) {
	_, imp := armarEspia(nil)
	base, cerrar := levantar(t, configBase(TransporteUsb, "P"), imp)
	defer cerrar()
	code, _ := pedir(t, http.MethodPost, base+"/imprimir-crudo", encabezadosImprimir(), "")
	if code != http.StatusBadRequest {
		t.Fatalf("cuerpo vacío esperaba 400, fue %d", code)
	}
}

func TestImprimirCrudoSinTokenEs401(t *testing.T) {
	_, imp := armarEspia(nil)
	base, cerrar := levantar(t, configBase(TransporteUsb, "P"), imp)
	defer cerrar()
	h := map[string]string{"origin": origenOK} // sin x-agente-token
	code, _ := pedir(t, http.MethodPost, base+"/imprimir-crudo", h, "xx")
	if code != http.StatusUnauthorized {
		t.Fatalf("sin token esperaba 401, fue %d", code)
	}
}

func TestImprimirCrudoOrigenAjenoEs403(t *testing.T) {
	_, imp := armarEspia(nil)
	base, cerrar := levantar(t, configBase(TransporteUsb, "P"), imp)
	defer cerrar()
	h := map[string]string{"x-agente-token": tokenPrueba, "origin": "https://evil.example.com"}
	code, _ := pedir(t, http.MethodPost, base+"/imprimir-crudo", h, "xx")
	if code != http.StatusForbidden {
		t.Fatalf("origen ajeno esperaba 403, fue %d", code)
	}
}

func TestSaludReportaVersion2(t *testing.T) {
	_, imp := armarEspia(nil)
	base, cerrar := levantar(t, configBase(TransporteUsb, "P"), imp)
	defer cerrar()
	code, body := pedir(t, http.MethodGet, base+"/salud", nil, "")
	if code != http.StatusOK {
		t.Fatalf("salud esperaba 200, fue %d", code)
	}
	var r respSalud
	if err := json.Unmarshal(body, &r); err != nil {
		t.Fatalf("salud no parseó: %v", err)
	}
	if r.Version != VersionAgente || r.Version < 2 {
		t.Errorf("salud debe reportar version %d (>=2), fue %d", VersionAgente, r.Version)
	}
}
