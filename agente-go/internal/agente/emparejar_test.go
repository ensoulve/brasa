// Pruebas de los endpoints nuevos (/emparejar, /configurar) y del candado de
// token vacío (agente sin emparejar no autoriza a nadie). SIN hardware.
package agente

import (
	"bytes"
	"net/http"
	"testing"
)

// configSinEmparejar: como configBase pero con token vacío (estado recién
// instalado, antes de emparejar).
func configSinEmparejar(transporte Transporte) ConfigAgente {
	c := configBase(transporte, "")
	c.Token = ""
	return c
}

func TestTokenVacioNoAutoriza(t *testing.T) {
	_, imp := armarEspia([]string{"EPSON TM-T20III"})
	base, _, cerrar := levantarConRuta(t, configSinEmparejar(TransporteRed), imp)
	defer cerrar()

	// /impresoras sin emparejar -> 401 (aunque el header vaya vacío y el config
	// también: un token vacío NUNCA autoriza).
	for _, h := range []map[string]string{
		{"origin": origenOK},
		{"origin": origenOK, "x-agente-token": ""},
	} {
		if codigo, _ := pedir(t, http.MethodGet, base+"/impresoras", h, ""); codigo != 401 {
			t.Fatalf("/impresoras sin emparejar debe dar 401, dio %d", codigo)
		}
	}
	// /imprimir sin emparejar -> 401 y no imprime.
	codigo, _ := pedir(t, http.MethodPost, base+"/imprimir", map[string]string{"content-type": "application/json", "origin": origenOK}, jsonEfectivo)
	if codigo != 401 {
		t.Fatalf("/imprimir sin emparejar debe dar 401, dio %d", codigo)
	}
}

func TestEmparejarFijaToken(t *testing.T) {
	_, imp := armarEspia([]string{"EPSON TM-T20III"})
	base, ruta, cerrar := levantarConRuta(t, configSinEmparejar(TransporteRed), imp)
	defer cerrar()

	nuevo := "token-de-emparejamiento-abc123"
	h := map[string]string{"content-type": "application/json", "origin": origenOK}
	codigo, cuerpo := pedir(t, http.MethodPost, base+"/emparejar", h, `{"token":"`+nuevo+`"}`)
	if codigo != 200 {
		t.Fatalf("/emparejar debe dar 200, dio %d (%s)", codigo, cuerpo)
	}

	// Persistió a disco (atómico) el token nuevo, conservando el resto.
	cfgDisco, err := CargarConfig(ruta)
	if err != nil {
		t.Fatalf("no se pudo releer el config: %v", err)
	}
	if cfgDisco.Token != nuevo {
		t.Fatalf("el token no se persistió: %q", cfgDisco.Token)
	}
	if len(cfgDisco.OrigenesPermitidos) == 0 || cfgDisco.Transporte != TransporteRed {
		t.Fatalf("el emparejamiento no conservó el resto del config: %+v", cfgDisco)
	}

	// Ahora el token nuevo SÍ autoriza /impresoras.
	ok := map[string]string{"x-agente-token": nuevo, "origin": origenOK}
	if codigo, _ := pedir(t, http.MethodGet, base+"/impresoras", ok, ""); codigo != 200 {
		t.Fatalf("/impresoras con el token emparejado debe dar 200, dio %d", codigo)
	}
	// El token viejo (vacío) ya no.
	if codigo, _ := pedir(t, http.MethodGet, base+"/impresoras", map[string]string{"origin": origenOK}, ""); codigo != 401 {
		t.Fatalf("/impresoras sin token debe seguir dando 401, dio %d", codigo)
	}
}

func TestEmparejarSinOrigenEs403(t *testing.T) {
	_, imp := armarEspia([]string{"EPSON TM-T20III"})
	base, _, cerrar := levantarConRuta(t, configSinEmparejar(TransporteRed), imp)
	defer cerrar()

	// Sin cabecera Origin (curl/script local) -> 403.
	codigo, _ := pedir(t, http.MethodPost, base+"/emparejar", map[string]string{"content-type": "application/json"}, `{"token":"x"}`)
	if codigo != 403 {
		t.Fatalf("/emparejar sin Origin debe dar 403, dio %d", codigo)
	}
}

func TestEmparejarOrigenNoPermitidoEs403(t *testing.T) {
	_, imp := armarEspia([]string{"EPSON TM-T20III"})
	base, _, cerrar := levantarConRuta(t, configSinEmparejar(TransporteRed), imp)
	defer cerrar()

	h := map[string]string{"content-type": "application/json", "origin": "https://malicioso.example"}
	codigo, _ := pedir(t, http.MethodPost, base+"/emparejar", h, `{"token":"x"}`)
	if codigo != 403 {
		t.Fatalf("/emparejar con origen no permitido debe dar 403, dio %d", codigo)
	}
}

func TestEmparejarTokenVacioEs400(t *testing.T) {
	_, imp := armarEspia([]string{"EPSON TM-T20III"})
	base, _, cerrar := levantarConRuta(t, configSinEmparejar(TransporteRed), imp)
	defer cerrar()

	h := map[string]string{"content-type": "application/json", "origin": origenOK}
	codigo, _ := pedir(t, http.MethodPost, base+"/emparejar", h, `{"token":"   "}`)
	if codigo != 400 {
		t.Fatalf("/emparejar con token vacío debe dar 400, dio %d", codigo)
	}
}

func TestConfigurarUsbAplicaYPersiste(t *testing.T) {
	espia, imp := armarEspia([]string{"EPSON TM-T20III"})
	// Empieza emparejado (token válido) y en transporte red.
	base, ruta, cerrar := levantarConRuta(t, configBase(TransporteRed, ""), imp)
	defer cerrar()

	// Configura a USB con impresora.
	h := map[string]string{"content-type": "application/json", "x-agente-token": tokenPrueba, "origin": origenOK}
	codigo, cuerpo := pedir(t, http.MethodPost, base+"/configurar", h, `{"transporte":"usb","impresoraUsb":"EPSON TM-T20III"}`)
	if codigo != 200 {
		t.Fatalf("/configurar debe dar 200, dio %d (%s)", codigo, cuerpo)
	}

	// Persistió a disco.
	cfgDisco, err := CargarConfig(ruta)
	if err != nil {
		t.Fatalf("no se pudo releer el config: %v", err)
	}
	if cfgDisco.Transporte != TransporteUsb || cfgDisco.ImpresoraUsb != "EPSON TM-T20III" {
		t.Fatalf("configurar no persistió: %+v", cfgDisco)
	}

	// Y aplica EN CALIENTE: una impresión ahora sale por USB (no por red).
	codigo, cuerpo = pedir(t, http.MethodPost, base+"/imprimir", h, jsonEfectivo)
	if codigo != 200 {
		t.Fatalf("/imprimir tras configurar debe dar 200, dio %d (%s)", codigo, cuerpo)
	}
	if len(espia.usb) != 1 || len(espia.red) != 0 {
		t.Fatalf("tras configurar a USB, la impresión debió ir por USB: usb=%d red=%d", len(espia.usb), len(espia.red))
	}
	if espia.usb[0].nombre != "EPSON TM-T20III" {
		t.Fatalf("fue a la impresora equivocada: %q", espia.usb[0].nombre)
	}
}

func TestConfigurarSinTokenEs401(t *testing.T) {
	_, imp := armarEspia([]string{"EPSON TM-T20III"})
	base, _, cerrar := levantarConRuta(t, configBase(TransporteRed, ""), imp)
	defer cerrar()

	h := map[string]string{"content-type": "application/json", "origin": origenOK}
	codigo, _ := pedir(t, http.MethodPost, base+"/configurar", h, `{"transporte":"usb","impresoraUsb":"X"}`)
	if codigo != 401 {
		t.Fatalf("/configurar sin token debe dar 401, dio %d", codigo)
	}
}

func TestConfigurarTransporteInvalidoEs400(t *testing.T) {
	_, imp := armarEspia([]string{"EPSON TM-T20III"})
	base, _, cerrar := levantarConRuta(t, configBase(TransporteRed, ""), imp)
	defer cerrar()

	h := map[string]string{"content-type": "application/json", "x-agente-token": tokenPrueba, "origin": origenOK}
	codigo, _ := pedir(t, http.MethodPost, base+"/configurar", h, `{"transporte":"bluetooth"}`)
	if codigo != 400 {
		t.Fatalf("/configurar con transporte inválido debe dar 400, dio %d", codigo)
	}
}

// ---- /configurar: anchoPapel (58 / 80mm) ----

func TestConfigurarAnchoPapel58AplicaYPersiste(t *testing.T) {
	espia, imp := armarEspia([]string{"EPSON TM-T20III"})
	base, ruta, cerrar := levantarConRuta(t, configBase(TransporteRed, ""), imp)
	defer cerrar()

	h := map[string]string{"content-type": "application/json", "x-agente-token": tokenPrueba, "origin": origenOK}
	codigo, cuerpo := pedir(t, http.MethodPost, base+"/configurar", h, `{"transporte":"red","anchoPapel":58}`)
	if codigo != 200 {
		t.Fatalf("/configurar debe dar 200, dio %d (%s)", codigo, cuerpo)
	}

	cfgDisco, err := CargarConfig(ruta)
	if err != nil {
		t.Fatalf("no se pudo releer el config: %v", err)
	}
	if cfgDisco.AnchoPapel != 58 {
		t.Fatalf("anchoPapel no se persistió: %+v", cfgDisco)
	}

	// Aplica EN CALIENTE: una impresión ahora sale a 32 caracteres (58mm), no 48.
	codigo, cuerpo = pedir(t, http.MethodPost, base+"/imprimir", h, jsonEfectivo)
	if codigo != 200 {
		t.Fatalf("/imprimir tras configurar debe dar 200, dio %d (%s)", codigo, cuerpo)
	}
	if len(espia.red) != 1 {
		t.Fatalf("se esperaba un trabajo por red, hubo %d", len(espia.red))
	}
	guiones32 := bytes.Repeat([]byte{'-'}, 32)
	guiones48 := bytes.Repeat([]byte{'-'}, 48)
	if !bytes.Contains(espia.red[0].datos, guiones32) {
		t.Error("el ESC-POS impreso debía traer 32 guiones (58mm)")
	}
	if bytes.Contains(espia.red[0].datos, guiones48) {
		t.Error("el ESC-POS impreso NO debía traer 48 guiones (seguiría en 80mm)")
	}
}

func TestConfigurarAnchoPapelInvalidoEs400(t *testing.T) {
	_, imp := armarEspia([]string{"EPSON TM-T20III"})
	base, _, cerrar := levantarConRuta(t, configBase(TransporteRed, ""), imp)
	defer cerrar()

	h := map[string]string{"content-type": "application/json", "x-agente-token": tokenPrueba, "origin": origenOK}
	codigo, _ := pedir(t, http.MethodPost, base+"/configurar", h, `{"transporte":"red","anchoPapel":70}`)
	if codigo != 400 {
		t.Fatalf("/configurar con anchoPapel inválido debe dar 400, dio %d", codigo)
	}
}

// Omitir anchoPapel en el body (solo cambiar transporte/impresora) NO debe
// resetear el ancho ya elegido — cada campo del PATCH es independiente.
func TestConfigurarSinAnchoPapelConservaElYaElegido(t *testing.T) {
	_, imp := armarEspia([]string{"EPSON TM-T20III"})
	cfg := configBase(TransporteRed, "")
	cfg.AnchoPapel = 58
	base, ruta, cerrar := levantarConRuta(t, cfg, imp)
	defer cerrar()

	h := map[string]string{"content-type": "application/json", "x-agente-token": tokenPrueba, "origin": origenOK}
	codigo, cuerpo := pedir(t, http.MethodPost, base+"/configurar", h, `{"transporte":"usb","impresoraUsb":"EPSON TM-T20III"}`)
	if codigo != 200 {
		t.Fatalf("/configurar debe dar 200, dio %d (%s)", codigo, cuerpo)
	}
	cfgDisco, err := CargarConfig(ruta)
	if err != nil {
		t.Fatalf("no se pudo releer el config: %v", err)
	}
	if cfgDisco.AnchoPapel != 58 {
		t.Fatalf("anchoPapel debía conservarse en 58, quedó en %d", cfgDisco.AnchoPapel)
	}
}
