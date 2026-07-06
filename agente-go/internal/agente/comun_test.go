package agente

import (
	"io"
	"net"
	"net/http"
	"path/filepath"
	"strings"
	"sync"
	"testing"
	"time"
)

// TicketVenta de ejemplo (JSON tal cual lo manda la app) — refleja fixtures.ts
// del agente Node: la venta real usada al verificar el paso 1 (folio C1-000025,
// Coca cola $18.50, recibido $100.00, cambio $49.50).
const jsonEfectivo = `{"area":"ticket","negocio":"TIENDA PILOTO (COMERCIO)","folio":"C1-000025","fecha":"2026-07-04T18:30:00.000Z","cajero":"Cajero Piloto","lineas":[{"nombre":"Coca cola","cantidad":1,"precioUnitario":1850,"importe":1850},{"nombre":"Sabritas","cantidad":2,"precioUnitario":1600,"importe":3200}],"subtotal":5050,"total":5050,"pagos":[{"forma":"efectivo","monto":5050,"recibido":10000,"cambio":4950}],"abrirCajon":true}`

const jsonTarjeta = `{"area":"ticket","negocio":"TIENDA PILOTO (COMERCIO)","folio":"C1-000026","fecha":"2026-07-04T18:35:00.000Z","cajero":"Cajero Piloto","lineas":[{"nombre":"Leche","cantidad":1,"precioUnitario":2600,"importe":2600}],"subtotal":2600,"total":2600,"pagos":[{"forma":"tarjeta","monto":2600,"recibido":null,"cambio":null}],"abrirCajon":false}`

const (
	origenOK    = "http://localhost:3000"
	tokenPrueba = "token-de-prueba"
)

// mustTicket parsea+valida un JSON de fixture y falla la prueba si no cuadra
// (también ejerce el validador en el camino feliz).
func mustTicket(t *testing.T, jsonStr string) TicketVenta {
	t.Helper()
	tk, err := parsearYValidar([]byte(jsonStr))
	if err != nil {
		t.Fatalf("fixture inválido: %v", err)
	}
	return tk
}

// zonaFija reproduce Mazatlán (UTC-7, sin horario de verano) para que la fecha
// del ticket sea determinista en las pruebas — igual que la salida capturada
// del agente Node con TZ=America/Mazatlan.
func zonaFija() *time.Location { return time.FixedZone("MST", -7*3600) }

// ---- Servidor de prueba en loopback ----

// levantar arranca el servidor del agente en 127.0.0.1:0 (puerto efímero) con la
// impresora dada (nil = la real). Devuelve la base URL y una función de cierre.
func levantar(t *testing.T, cfg ConfigAgente, imp Impresora) (string, func()) {
	t.Helper()
	base, _, cerrar := levantarConRuta(t, cfg, imp)
	return base, cerrar
}

// levantarConRuta es como levantar pero además siembra un config.json temporal y
// devuelve su ruta, para las pruebas de /emparejar y /configurar (que persisten).
func levantarConRuta(t *testing.T, cfg ConfigAgente, imp Impresora) (base, ruta string, cerrar func()) {
	t.Helper()
	ruta = filepath.Join(t.TempDir(), "config.json")
	if err := GuardarConfig(ruta, cfg); err != nil {
		t.Fatalf("no se pudo sembrar el config: %v", err)
	}
	srv := NuevoServidor(cfg, imp, ruta)
	ln, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatalf("no se pudo escuchar: %v", err)
	}
	httpSrv := &http.Server{Handler: srv}
	go func() { _ = httpSrv.Serve(ln) }()
	base = "http://" + ln.Addr().String()
	return base, ruta, func() { _ = httpSrv.Close() }
}

// pedir hace una petición HTTP y devuelve el código y el cuerpo.
func pedir(t *testing.T, metodo, url string, headers map[string]string, body string) (int, []byte) {
	t.Helper()
	var r io.Reader
	if body != "" {
		r = strings.NewReader(body)
	}
	req, err := http.NewRequest(metodo, url, r)
	if err != nil {
		t.Fatalf("no se pudo armar la petición: %v", err)
	}
	for k, v := range headers {
		req.Header.Set(k, v)
	}
	resp, err := http.DefaultClient.Do(req)
	if err != nil {
		t.Fatalf("petición falló: %v", err)
	}
	defer resp.Body.Close()
	datos, _ := io.ReadAll(resp.Body)
	return resp.StatusCode, datos
}

func encabezadosImprimir() map[string]string {
	return map[string]string{
		"content-type":   "application/json",
		"x-agente-token": tokenPrueba,
		"origin":         origenOK,
	}
}

// ---- Mock de impresora TCP (transporte RED, sin hardware) ----

type mockImpresora struct {
	ln            net.Listener
	mu            sync.Mutex
	transmisiones [][]byte
}

func nuevoMock(t *testing.T) *mockImpresora {
	t.Helper()
	ln, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatalf("mock: no se pudo escuchar: %v", err)
	}
	m := &mockImpresora{ln: ln}
	go m.aceptar()
	return m
}

func (m *mockImpresora) aceptar() {
	for {
		conn, err := m.ln.Accept()
		if err != nil {
			return
		}
		go func(c net.Conn) {
			defer c.Close()
			datos, _ := io.ReadAll(c)
			m.mu.Lock()
			m.transmisiones = append(m.transmisiones, datos)
			m.mu.Unlock()
		}(conn)
	}
}

func (m *mockImpresora) puerto() int { return m.ln.Addr().(*net.TCPAddr).Port }
func (m *mockImpresora) cerrar()     { _ = m.ln.Close() }

func (m *mockImpresora) recibidas() [][]byte {
	m.mu.Lock()
	defer m.mu.Unlock()
	return append([][]byte{}, m.transmisiones...)
}

// esperar espera hasta n transmisiones o hasta que venza el tiempo (evita la
// carrera entre el 200 del agente y el ReadAll del mock en loopback).
func (m *mockImpresora) esperar(n int, d time.Duration) [][]byte {
	deadline := time.Now().Add(d)
	for time.Now().Before(deadline) {
		if got := m.recibidas(); len(got) >= n {
			return got
		}
		time.Sleep(2 * time.Millisecond)
	}
	return m.recibidas()
}

// ---- Espía de transportes (ruteo red vs USB, sin hardware) ----

type trabajoUsb struct {
	nombre string
	datos  []byte
}
type trabajoRed struct {
	destino ConfigImpresora
	datos   []byte
}

type espia struct {
	mu  sync.Mutex
	usb []trabajoUsb
	red []trabajoRed
}

func armarEspia(instaladas []string) (*espia, Impresora) {
	e := &espia{}
	imp := CrearImpresora(TransportesImpresion{
		EnviarUsb: func(datos []byte, nombre string) error {
			e.mu.Lock()
			e.usb = append(e.usb, trabajoUsb{nombre: nombre, datos: append([]byte{}, datos...)})
			e.mu.Unlock()
			return nil
		},
		EnviarRed: func(datos []byte, destino ConfigImpresora) error {
			e.mu.Lock()
			e.red = append(e.red, trabajoRed{destino: destino, datos: append([]byte{}, datos...)})
			e.mu.Unlock()
			return nil
		},
		ListarInstaladas: func() ([]string, error) { return instaladas, nil },
	})
	return e, imp
}

func configBase(transporte Transporte, impresoraUsb string) ConfigAgente {
	return ConfigAgente{
		Puerto:             0,
		Transporte:         transporte,
		Impresora:          ConfigImpresora{IP: "10.0.0.9", Puerto: 9100},
		ImpresoraUsb:       impresoraUsb,
		OrigenesPermitidos: []string{origenOK},
		Token:              tokenPrueba,
	}
}
