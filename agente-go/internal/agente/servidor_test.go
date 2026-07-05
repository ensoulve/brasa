// Prueba de integración del servidor del agente contra el MOCK de impresora, SIN
// hardware: levanta el mock TCP y el servidor del agente en loopback, y ejerce
// POST /imprimir de punta a punta (render -> envío por RED real -> el mock recibe
// los bytes), más los candados de seguridad (token, CORS) y validación. Réplica
// de agente/test/servidor.test.ts.
package agente

import (
	"bytes"
	"encoding/json"
	"net/http"
	"testing"
	"time"
)

// conAgente arma un servidor con transporte RED apuntando a un mock TCP local, y
// la impresora REAL (enviarPorRed de verdad conecta al mock).
func conAgente(t *testing.T, fn func(base string, mock *mockImpresora)) {
	t.Helper()
	mock := nuevoMock(t)
	defer mock.cerrar()
	cfg := ConfigAgente{
		Puerto:             0,
		Transporte:         TransporteRed,
		Impresora:          ConfigImpresora{IP: "127.0.0.1", Puerto: mock.puerto()},
		OrigenesPermitidos: []string{origenOK},
		Token:              tokenPrueba,
	}
	base, cerrar := levantar(t, cfg, nil) // impresora real
	defer cerrar()
	fn(base, mock)
}

func TestSaludOk(t *testing.T) {
	conAgente(t, func(base string, _ *mockImpresora) {
		codigo, cuerpo := pedir(t, http.MethodGet, base+"/salud", nil, "")
		if codigo != 200 {
			t.Fatalf("salud: código %d", codigo)
		}
		var r struct {
			Ok       bool   `json:"ok"`
			Servicio string `json:"servicio"`
		}
		if err := json.Unmarshal(cuerpo, &r); err != nil {
			t.Fatalf("salud: json: %v", err)
		}
		if !r.Ok || r.Servicio != "agente-impresion-ensoulve" {
			t.Fatalf("salud: cuerpo inesperado %s", cuerpo)
		}
	})
}

func TestImprimirValidoMockRecibeBytes(t *testing.T) {
	conAgente(t, func(base string, mock *mockImpresora) {
		codigo, cuerpo := pedir(t, http.MethodPost, base+"/imprimir", encabezadosImprimir(), jsonEfectivo)
		if codigo != 200 {
			t.Fatalf("imprimir: código %d (%s)", codigo, cuerpo)
		}
		var r struct {
			Ok    bool   `json:"ok"`
			Folio string `json:"folio"`
			Bytes int    `json:"bytes"`
		}
		if err := json.Unmarshal(cuerpo, &r); err != nil {
			t.Fatalf("imprimir: json: %v", err)
		}
		if !r.Ok || r.Folio != "C1-000025" || r.Bytes <= 0 {
			t.Fatalf("imprimir: cuerpo inesperado %s", cuerpo)
		}

		got := mock.esperar(1, time.Second)
		if len(got) != 1 {
			t.Fatalf("el mock debía recibir un trabajo, recibió %d", len(got))
		}
		recibido := got[0]
		if !bytes.Contains(recibido, []byte("C1-000025")) {
			t.Error("el mock debe recibir el folio")
		}
		if !bytes.Contains(recibido, []byte("TIENDA PILOTO (COMERCIO)")) {
			t.Error("el mock debe recibir el negocio")
		}
		if !bytes.Contains(recibido, corte) {
			t.Error("el mock debe recibir el corte")
		}
		if !bytes.Contains(recibido, cajon) {
			t.Error("el mock debe recibir el pulso de cajón")
		}
	})
}

func TestImprimirSinTokenEs401(t *testing.T) {
	conAgente(t, func(base string, mock *mockImpresora) {
		h := map[string]string{"content-type": "application/json", "origin": origenOK}
		codigo, _ := pedir(t, http.MethodPost, base+"/imprimir", h, jsonEfectivo)
		if codigo != 401 {
			t.Fatalf("sin token: código %d", codigo)
		}
		if got := mock.esperar(1, 100*time.Millisecond); len(got) != 0 {
			t.Fatalf("no debe imprimir sin token")
		}
	})
}

func TestImprimirTokenEquivocadoEs401(t *testing.T) {
	conAgente(t, func(base string, mock *mockImpresora) {
		h := map[string]string{"content-type": "application/json", "x-agente-token": "otro", "origin": origenOK}
		codigo, _ := pedir(t, http.MethodPost, base+"/imprimir", h, jsonEfectivo)
		if codigo != 401 {
			t.Fatalf("token equivocado: código %d", codigo)
		}
		if got := mock.esperar(1, 100*time.Millisecond); len(got) != 0 {
			t.Fatalf("no debe imprimir con token equivocado")
		}
	})
}

func TestOrigenNoPermitidoEs403(t *testing.T) {
	conAgente(t, func(base string, mock *mockImpresora) {
		h := map[string]string{
			"content-type":   "application/json",
			"x-agente-token": tokenPrueba,
			"origin":         "https://sitio-malicioso.example",
		}
		codigo, _ := pedir(t, http.MethodPost, base+"/imprimir", h, jsonEfectivo)
		if codigo != 403 {
			t.Fatalf("origen no permitido: código %d (se esperaba 403 aun con token válido)", codigo)
		}
		if got := mock.esperar(1, 100*time.Millisecond); len(got) != 0 {
			t.Fatalf("no debe imprimir con origen no permitido")
		}
	})
}

func TestOrigenPermitidoRecibeCorsEco(t *testing.T) {
	conAgente(t, func(base string, _ *mockImpresora) {
		req, _ := http.NewRequest(http.MethodGet, base+"/salud", nil)
		req.Header.Set("origin", origenOK)
		resp, err := http.DefaultClient.Do(req)
		if err != nil {
			t.Fatalf("petición falló: %v", err)
		}
		defer resp.Body.Close()
		if got := resp.Header.Get("Access-Control-Allow-Origin"); got != origenOK {
			t.Fatalf("CORS eco = %q, se esperaba %q", got, origenOK)
		}
	})
}

func TestCuerpoMalformadoEs400(t *testing.T) {
	conAgente(t, func(base string, _ *mockImpresora) {
		codigo, _ := pedir(t, http.MethodPost, base+"/imprimir", encabezadosImprimir(), "{ esto no es json")
		if codigo != 400 {
			t.Fatalf("JSON malo: código %d", codigo)
		}
	})
}

func TestTicketSinLineasEs400(t *testing.T) {
	conAgente(t, func(base string, _ *mockImpresora) {
		sinLineas := `{"area":"ticket","negocio":"X","folio":"F1","fecha":"2026-07-04T18:30:00.000Z","cajero":"C","lineas":[],"subtotal":0,"total":0,"pagos":[{"forma":"efectivo","monto":0,"recibido":0,"cambio":0}],"abrirCajon":true}`
		codigo, _ := pedir(t, http.MethodPost, base+"/imprimir", encabezadosImprimir(), sinLineas)
		if codigo != 400 {
			t.Fatalf("ticket sin líneas: código %d", codigo)
		}
	})
}
