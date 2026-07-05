// Pruebas del transporte USB y del RUTEO red-vs-usb, SIN impresora física ni
// winspool: se inyecta una Impresora armada con CrearImpresora() y transportes-
// espía, así se ejerce la lógica de ruteo REAL (no un doble), capturando a qué
// transporte fue el trabajo y con qué bytes/nombre. Réplica de agente/test/usb.test.ts.
package agente

import (
	"bytes"
	"encoding/json"
	"net/http"
	"reflect"
	"testing"
)

func TestRuteoUsbMandaEscposCorrecto(t *testing.T) {
	e, imp := armarEspia([]string{"EPSON TM-T20III", "Microsoft Print to PDF"})
	base, cerrar := levantar(t, configBase(TransporteUsb, "EPSON TM-T20III"), imp)
	defer cerrar()

	codigo, cuerpo := pedir(t, http.MethodPost, base+"/imprimir", encabezadosImprimir(), jsonEfectivo)
	if codigo != 200 {
		t.Fatalf("código %d (%s)", codigo, cuerpo)
	}
	var r struct {
		Ok         bool   `json:"ok"`
		Transporte string `json:"transporte"`
	}
	_ = json.Unmarshal(cuerpo, &r)
	if !r.Ok || r.Transporte != "usb" {
		t.Fatalf("cuerpo inesperado %s", cuerpo)
	}
	if len(e.red) != 0 {
		t.Fatalf("no debió mandar por red")
	}
	if len(e.usb) != 1 {
		t.Fatalf("debió mandar un trabajo por USB, mandó %d", len(e.usb))
	}
	trabajo := e.usb[0]
	if trabajo.nombre != "EPSON TM-T20III" {
		t.Errorf("debe ir a la impresora seleccionada, fue a %q", trabajo.nombre)
	}
	if !bytes.Contains(trabajo.datos, []byte("C1-000025")) {
		t.Error("el ESC-POS debe traer el folio")
	}
	if !bytes.Contains(trabajo.datos, []byte("TIENDA PILOTO (COMERCIO)")) {
		t.Error("el ESC-POS debe traer el negocio")
	}
	if !bytes.Contains(trabajo.datos, corte) {
		t.Error("debe traer el corte (GS V)")
	}
	if !bytes.Contains(trabajo.datos, cajon) {
		t.Error("debe traer el pulso de cajón (ESC p)")
	}
}

func TestRuteoUsbTarjetaSinCajon(t *testing.T) {
	e, imp := armarEspia([]string{"EPSON TM-T20III"})
	base, cerrar := levantar(t, configBase(TransporteUsb, "EPSON TM-T20III"), imp)
	defer cerrar()

	codigo, _ := pedir(t, http.MethodPost, base+"/imprimir", encabezadosImprimir(), jsonTarjeta)
	if codigo != 200 {
		t.Fatalf("código %d", codigo)
	}
	if len(e.usb) != 1 {
		t.Fatalf("debió mandar por USB, mandó %d", len(e.usb))
	}
	if bytes.Contains(e.usb[0].datos, cajon) {
		t.Error("tarjeta no abre cajón")
	}
	if !bytes.Contains(e.usb[0].datos, corte) {
		t.Error("tarjeta sí corta el papel")
	}
}

func TestRuteoRed(t *testing.T) {
	e, imp := armarEspia([]string{"EPSON TM-T20III"})
	base, cerrar := levantar(t, configBase(TransporteRed, ""), imp)
	defer cerrar()

	codigo, cuerpo := pedir(t, http.MethodPost, base+"/imprimir", encabezadosImprimir(), jsonEfectivo)
	if codigo != 200 {
		t.Fatalf("código %d", codigo)
	}
	var r struct {
		Transporte string `json:"transporte"`
	}
	_ = json.Unmarshal(cuerpo, &r)
	if r.Transporte != "red" {
		t.Fatalf("transporte = %q", r.Transporte)
	}
	if len(e.usb) != 0 {
		t.Fatalf("no debió mandar por USB")
	}
	if len(e.red) != 1 {
		t.Fatalf("debió mandar por red, mandó %d", len(e.red))
	}
	if !reflect.DeepEqual(e.red[0].destino, ConfigImpresora{IP: "10.0.0.9", Puerto: 9100}) {
		t.Errorf("destino = %+v", e.red[0].destino)
	}
}

func TestUsbSinNombreEs502(t *testing.T) {
	e, imp := armarEspia([]string{"EPSON TM-T20III"})
	base, cerrar := levantar(t, configBase(TransporteUsb, ""), imp)
	defer cerrar()

	codigo, _ := pedir(t, http.MethodPost, base+"/imprimir", encabezadosImprimir(), jsonEfectivo)
	if codigo != 502 {
		t.Fatalf("usb sin nombre: código %d (se esperaba 502)", codigo)
	}
	if len(e.usb) != 0 || len(e.red) != 0 {
		t.Fatalf("no debió mandar nada")
	}
}

func TestImpresorasConToken(t *testing.T) {
	_, imp := armarEspia([]string{"EPSON TM-T20III", "HP LaserJet", "Microsoft Print to PDF"})
	base, cerrar := levantar(t, configBase(TransporteUsb, "EPSON TM-T20III"), imp)
	defer cerrar()

	h := map[string]string{"x-agente-token": tokenPrueba, "origin": origenOK}
	codigo, cuerpo := pedir(t, http.MethodGet, base+"/impresoras", h, "")
	if codigo != 200 {
		t.Fatalf("código %d", codigo)
	}
	var r struct {
		Ok         bool     `json:"ok"`
		Impresoras []string `json:"impresoras"`
	}
	_ = json.Unmarshal(cuerpo, &r)
	if !r.Ok || !reflect.DeepEqual(r.Impresoras, []string{"EPSON TM-T20III", "HP LaserJet", "Microsoft Print to PDF"}) {
		t.Fatalf("impresoras = %s", cuerpo)
	}
}

func TestImpresorasSinTokenEs401(t *testing.T) {
	_, imp := armarEspia([]string{"EPSON TM-T20III"})
	base, cerrar := levantar(t, configBase(TransporteUsb, "EPSON TM-T20III"), imp)
	defer cerrar()

	h := map[string]string{"origin": origenOK}
	codigo, _ := pedir(t, http.MethodGet, base+"/impresoras", h, "")
	if codigo != 401 {
		t.Fatalf("sin token: código %d", codigo)
	}
}

func TestCrearImpresoraUsbSinNombreError(t *testing.T) {
	_, imp := armarEspia([]string{"EPSON TM-T20III"})
	err := imp.Enviar([]byte{1, 2, 3}, configBase(TransporteUsb, ""))
	if err == nil || !bytes.Contains([]byte(err.Error()), []byte("impresora configurada")) {
		t.Fatalf("se esperaba error claro de impresora sin configurar, fue: %v", err)
	}
}
