// Ayudantes de arranque compartidos por el modo consola (dev/portable) y el modo
// servicio de Windows: resuelven la ruta del config, lo cargan, abren el listener
// en loopback y arman el http.Server. Quien llama decide cuándo Serve()/Close().
package agente

import (
	"net"
	"net/http"
	"strconv"
)

// EscucharLoopback abre el listener SOLO en 127.0.0.1:<puerto> (nunca en la IP de
// la LAN — clave de seguridad, §3.5).
func EscucharLoopback(puerto int) (net.Listener, error) {
	return net.Listen("tcp", net.JoinHostPort("127.0.0.1", strconv.Itoa(puerto)))
}

// Arranque agrupa lo necesario para servir: el server, su listener y la config
// resuelta (para el banner de consola / logs del servicio).
type Arranque struct {
	Servidor   *http.Server
	Listener   net.Listener
	Config     ConfigAgente
	RutaConfig string
}

// Preparar resuelve la ruta del config, lo carga, abre el listener y arma el
// http.Server con la impresora real. NO llama Serve (el llamador lo hace).
func Preparar() (*Arranque, error) {
	ruta, err := RutaConfig()
	if err != nil {
		return nil, err
	}
	cfg, err := CargarConfig(ruta)
	if err != nil {
		return nil, err
	}
	ln, err := EscucharLoopback(cfg.Puerto)
	if err != nil {
		return nil, err
	}
	srv := &http.Server{Handler: NuevoServidor(cfg, nil, ruta)}
	return &Arranque{Servidor: srv, Listener: ln, Config: cfg, RutaConfig: ruta}, nil
}
