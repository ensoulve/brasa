// Servidor HTTP del agente. El bind a loopback (127.0.0.1) lo hace main.go /
// las pruebas al crear el net.Listener — NUNCA la IP de la LAN: así una máquina
// cualquiera de la red no lo alcanza (Arquitectura_de_Impresion.md §3.5).
// Loopback además está exento del Local Network Access de Chrome (§3.2), así que
// la app HTTPS puede llamarlo sin prompt ni mixed-content.
//
// Endpoints (contrato IDÉNTICO al agente Node, agente/src/servidor.ts, para que
// la app no cambie):
//   GET  /salud       -> health-check. Sin token.
//   GET  /impresoras  -> lista las impresoras instaladas del SO. Exige token.
//   POST /imprimir    -> body = TicketVenta. Exige token. Manda el ESC-POS al
//                        transporte configurado (red o USB).
//
// Defensa: CORS restringido a los orígenes de config + token en /imprimir e
// /impresoras (§3.5).
package agente

import (
	"encoding/json"
	"io"
	"log"
	"net/http"
)

const limiteCuerpo = 256 * 1024 // 256 KiB — un ticket es de KB; corta cuerpos absurdos.

// Servidor implementa http.Handler. `imp` se puede inyectar (pruebas sin
// hardware); por defecto usa la real (red por TCP + USB por spooler RAW).
type Servidor struct {
	cfg ConfigAgente
	imp Impresora
}

// NuevoServidor crea el handler. Si imp es nil, usa ImpresoraReal().
func NuevoServidor(cfg ConfigAgente, imp Impresora) *Servidor {
	if imp == nil {
		imp = ImpresoraReal()
	}
	return &Servidor{cfg: cfg, imp: imp}
}

type respError struct {
	Error string `json:"error"`
}

type respSalud struct {
	Ok       bool   `json:"ok"`
	Servicio string `json:"servicio"`
	Version  int    `json:"version"`
}

type respImpresoras struct {
	Ok         bool     `json:"ok"`
	Impresoras []string `json:"impresoras"`
}

type respImprimir struct {
	Ok         bool   `json:"ok"`
	Folio      string `json:"folio"`
	Bytes      int    `json:"bytes"`
	Transporte string `json:"transporte"`
}

func responder(w http.ResponseWriter, codigo int, cuerpo interface{}) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(codigo)
	_ = json.NewEncoder(w).Encode(cuerpo)
}

func (s *Servidor) tokenValido(r *http.Request) bool {
	return r.Header.Get("x-agente-token") == s.cfg.Token
}

func (s *Servidor) origenPermitido(origen string) bool {
	for _, o := range s.cfg.OrigenesPermitidos {
		if o == origen {
			return true
		}
	}
	return false
}

func (s *Servidor) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	// Red de seguridad: cualquier panic no previsto -> 500, sin filtrar el stack.
	defer func() {
		if rec := recover(); rec != nil {
			log.Printf("agente: error no controlado: %v", rec)
			responder(w, http.StatusInternalServerError, respError{Error: "Error interno del agente."})
		}
	}()

	// --- CORS ---
	origen := r.Header.Get("Origin")
	// Sin cabecera Origin = no es una petición de navegador (curl, el instalador,
	// pruebas server-to-server) -> no aplica el candado CORS, pero /imprimir sigue
	// exigiendo token.
	permitido := origen == "" || s.origenPermitido(origen)

	if origen != "" && permitido {
		w.Header().Set("Access-Control-Allow-Origin", origen)
		w.Header().Set("Vary", "Origin")
		w.Header().Set("Access-Control-Allow-Headers", "content-type, x-agente-token")
		w.Header().Set("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
	}

	if origen != "" && !permitido {
		responder(w, http.StatusForbidden, respError{Error: "Origen no permitido."})
		return
	}

	if r.Method == http.MethodOptions {
		w.WriteHeader(http.StatusNoContent)
		return
	}

	// --- Rutas ---
	switch {
	case r.Method == http.MethodGet && r.URL.Path == "/salud":
		responder(w, http.StatusOK, respSalud{Ok: true, Servicio: "agente-impresion-ensoulve", Version: 1})

	case r.Method == http.MethodGet && r.URL.Path == "/impresoras":
		s.manejarImpresoras(w, r)

	case r.Method == http.MethodPost && r.URL.Path == "/imprimir":
		s.manejarImprimir(w, r)

	default:
		responder(w, http.StatusNotFound, respError{Error: "No encontrado."})
	}
}

func (s *Servidor) manejarImpresoras(w http.ResponseWriter, r *http.Request) {
	if !s.tokenValido(r) {
		responder(w, http.StatusUnauthorized, respError{Error: "Token inválido o ausente."})
		return
	}
	impresoras, err := s.imp.ListarInstaladas()
	if err != nil {
		responder(w, http.StatusBadGateway, respError{Error: "No se pudieron listar las impresoras: " + err.Error()})
		return
	}
	responder(w, http.StatusOK, respImpresoras{Ok: true, Impresoras: impresoras})
}

func (s *Servidor) manejarImprimir(w http.ResponseWriter, r *http.Request) {
	if !s.tokenValido(r) {
		responder(w, http.StatusUnauthorized, respError{Error: "Token inválido o ausente."})
		return
	}

	crudo, err := leerCuerpo(r)
	if err != nil {
		responder(w, http.StatusBadRequest, respError{Error: err.Error()})
		return
	}

	ticket, err := parsearYValidar(crudo)
	if err != nil {
		responder(w, http.StatusBadRequest, respError{Error: "Ticket inválido: " + err.Error()})
		return
	}

	// El render (escpos.go) es común a los dos transportes; la impresora rutea a
	// red o USB según cfg.Transporte.
	bytesTicket := RenderizarTicket(ticket)
	if err := s.imp.Enviar(bytesTicket, s.cfg); err != nil {
		responder(w, http.StatusBadGateway, respError{Error: "No se pudo imprimir: " + err.Error()})
		return
	}
	responder(w, http.StatusOK, respImprimir{
		Ok:         true,
		Folio:      ticket.Folio,
		Bytes:      len(bytesTicket),
		Transporte: string(s.cfg.Transporte),
	})
}

// leerCuerpo lee el cuerpo con tope de tamaño (256 KiB). Si se excede, error
// "Cuerpo demasiado grande." (-> 400), como el agente Node.
func leerCuerpo(r *http.Request) ([]byte, error) {
	datos, err := io.ReadAll(io.LimitReader(r.Body, limiteCuerpo+1))
	if err != nil {
		return nil, err
	}
	if len(datos) > limiteCuerpo {
		return nil, errCuerpoGrande
	}
	return datos, nil
}

var errCuerpoGrande = &erroresTexto{"Cuerpo demasiado grande."}

type erroresTexto struct{ msg string }

func (e *erroresTexto) Error() string { return e.msg }
