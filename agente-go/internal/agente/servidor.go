// Servidor HTTP del agente. El bind a loopback (127.0.0.1) lo hace main.go /
// las pruebas al crear el net.Listener — NUNCA la IP de la LAN: así una máquina
// cualquiera de la red no lo alcanza (Arquitectura_de_Impresion.md §3.5).
// Loopback además está exento del Local Network Access de Chrome (§3.2), así que
// la app HTTPS puede llamarlo sin prompt ni mixed-content.
//
// Endpoints:
//   GET  /salud       -> health-check. Sin token.
//   GET  /impresoras  -> lista las impresoras instaladas del SO. Exige token.
//   POST /imprimir    -> body = TicketVenta (JSON). Exige token. El agente
//                        renderiza el ESC-POS y lo manda al transporte. LEGADO
//                        (Sprint 11A): se conserva para apps viejas; el render
//                        canónico ahora vive en la app. No agregar features aquí.
//   POST /imprimir-crudo -> body = bytes ESC-POS YA renderizados por la app.
//                        Exige token. El agente SOLO los empuja al transporte
//                        (agente tonto, Sprint 11A) — no renderiza ni valida el
//                        ticket. Un cambio de layout ya no toca este binario.
//   POST /emparejar   -> body {"token"}. Fija el token compartido. Exige un Origin
//                        de navegador permitido y, si el agente ya está emparejado,
//                        el token vigente en x-agente-token (rotación); sin él, 409.
//                        Así la app empareja sola la primera vez.
//   POST /configurar  -> body {"transporte","impresoraUsb"?,"impresora"?,"anchoPapel"?}.
//                        Exige token. Elige transporte/impresora/ancho de papel
//                        (58|80mm). Así la app configura sola.
//
// Defensa: CORS restringido a los orígenes de config + token en /imprimir,
// /impresoras y /configurar (§3.5). Un token vacío (agente recién instalado, sin
// emparejar) NO autoriza a nadie: /impresoras e /imprimir responden 401 hasta que
// la app empareje. El emparejamiento y la configuración reescriben config.json de
// forma atómica (GuardarConfig), conservando el resto de campos.
package agente

import (
	"encoding/json"
	"io"
	"log"
	"net/http"
	"strings"
	"sync"
)

const limiteCuerpo = 256 * 1024 // 256 KiB — un ticket es de KB; corta cuerpos absurdos.

// VersionAgente: versión de las CAPACIDADES del agente, expuesta en /salud. La
// app la lee para elegir el camino de impresión: v>=2 soporta /imprimir-crudo
// (recibe los bytes ESC-POS ya renderizados por la app — Sprint 11A, agente
// tonto); v1 solo tenía /imprimir (JSON, el agente renderizaba). Subir SOLO
// cuando cambie el contrato HTTP o las capacidades del agente, NO en cada
// release ni cuando cambie el layout del ticket (eso ya no toca el agente).
// v3 (9-dic-2026, auditoría M8): /emparejar ya no reemplaza un token vigente
// sin presentarlo (409), solo acepta el origen de producción exacto y el
// token de ejemplo no autoriza. La app sigue eligiendo "crudo" con v>=2.
const VersionAgente = 3

// Servidor implementa http.Handler. La config es mutable (emparejar/configurar la
// cambian en caliente) y se protege con un RWMutex. `imp` se puede inyectar
// (pruebas sin hardware); por defecto usa la real (red por TCP + USB por spooler
// RAW). `rutaConfig` es dónde se persisten los cambios de token/impresora.
type Servidor struct {
	mu         sync.RWMutex
	cfg        ConfigAgente
	imp        Impresora
	rutaConfig string
}

// NuevoServidor crea el handler. Si imp es nil, usa ImpresoraReal(). rutaConfig
// es el archivo donde /emparejar y /configurar persisten (vacío => esos dos
// endpoints responden 500, pero el resto funciona).
func NuevoServidor(cfg ConfigAgente, imp Impresora, rutaConfig string) *Servidor {
	if imp == nil {
		imp = ImpresoraReal()
	}
	return &Servidor{cfg: cfg, imp: imp, rutaConfig: rutaConfig}
}

// config devuelve una copia consistente de la config actual (bajo RLock).
func (s *Servidor) config() ConfigAgente {
	s.mu.RLock()
	defer s.mu.RUnlock()
	return s.cfg
}

// aplicarYGuardar muta una COPIA de la config, la persiste de forma atómica y
// solo entonces la adopta en memoria — así disco y memoria nunca divergen (si
// falla el guardado, la config en curso no cambia).
func (s *Servidor) aplicarYGuardar(mut func(*ConfigAgente)) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	nueva := s.cfg
	mut(&nueva)
	if err := GuardarConfig(s.rutaConfig, nueva); err != nil {
		return err
	}
	s.cfg = nueva
	return nil
}

type respError struct {
	Error string `json:"error"`
}

type respOk struct {
	Ok bool `json:"ok"`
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

// tokenValido: un agente sin emparejar (token vacío o el de ejemplo, que es
// público) NUNCA autoriza.
func tokenValido(r *http.Request, cfg ConfigAgente) bool {
	return !SinEmparejar(cfg.Token) && r.Header.Get("x-agente-token") == cfg.Token
}

func origenPermitido(cfg ConfigAgente, origen string) bool {
	// 1. Coincidencia exacta en la lista configurada (config.json / defaults).
	for _, o := range cfg.OrigenesPermitidos {
		if o == origen {
			return true
		}
	}

	// 2. Localhost SOLO en los puertos de dev reales (3000 y 3001) — NO cualquier
	//    puerto. Antes se permitía todo http://localhost:<lo-que-sea>, lo que dejaba
	//    a cualquier servicio local (en otro puerto) emparejar/configurar/imprimir.
	switch origen {
	case "http://localhost:3000", "http://localhost:3001",
		"http://127.0.0.1:3000", "http://127.0.0.1:3001":
		return true
	}

	// 3. Producción, exacto. Antes se aceptaba cualquier *.ensoulve.com y
	//    *.ensoulve-brasa.pages.dev (las previews de cualquier rama): una página
	//    en cualquiera de esos subdominios podía emparejar e imprimir, incluido el
	//    comando que abre el cajón (auditoría 9-dic-2026, M8). Otro origen
	//    legítimo va en origenesPermitidos de config.json.
	return origen == OrigenProduccion
}

func (s *Servidor) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	// Red de seguridad: cualquier panic no previsto -> 500, sin filtrar el stack.
	defer func() {
		if rec := recover(); rec != nil {
			log.Printf("agente: error no controlado: %v", rec)
			responder(w, http.StatusInternalServerError, respError{Error: "Error interno del agente."})
		}
	}()

	cfg := s.config()

	// --- CORS ---
	origen := r.Header.Get("Origin")
	// Sin cabecera Origin = no es una petición de navegador (curl, el instalador,
	// pruebas server-to-server) -> no aplica el candado CORS, pero /imprimir y
	// /configurar siguen exigiendo token, y /emparejar exige un Origin permitido.
	permitido := origen == "" || origenPermitido(cfg, origen)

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
		responder(w, http.StatusOK, respSalud{Ok: true, Servicio: "agente-impresion-ensoulve", Version: VersionAgente})

	case r.Method == http.MethodGet && r.URL.Path == "/impresoras":
		s.manejarImpresoras(w, r, cfg)

	case r.Method == http.MethodPost && r.URL.Path == "/imprimir":
		s.manejarImprimir(w, r, cfg)

	case r.Method == http.MethodPost && r.URL.Path == "/imprimir-crudo":
		s.manejarImprimirCrudo(w, r, cfg)

	case r.Method == http.MethodPost && r.URL.Path == "/emparejar":
		s.manejarEmparejar(w, r, origen, cfg)

	case r.Method == http.MethodPost && r.URL.Path == "/configurar":
		s.manejarConfigurar(w, r, cfg)

	default:
		responder(w, http.StatusNotFound, respError{Error: "No encontrado."})
	}
}

func (s *Servidor) manejarImpresoras(w http.ResponseWriter, r *http.Request, cfg ConfigAgente) {
	if !tokenValido(r, cfg) {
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

func (s *Servidor) manejarImprimir(w http.ResponseWriter, r *http.Request, cfg ConfigAgente) {
	if !tokenValido(r, cfg) {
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
	// red o USB según la config (snapshot tomado al inicio de la petición). El
	// ancho de papel (58/80mm) es el que quedó configurado para esta instalación.
	bytesTicket := RenderizarTicket(ticket, cfg.AnchoPapel)
	if err := s.imp.Enviar(bytesTicket, cfg); err != nil {
		responder(w, http.StatusBadGateway, respError{Error: "No se pudo imprimir: " + err.Error()})
		return
	}
	responder(w, http.StatusOK, respImprimir{
		Ok:         true,
		Folio:      ticket.Folio,
		Bytes:      len(bytesTicket),
		Transporte: string(cfg.Transporte),
	})
}

// manejarImprimirCrudo (Sprint 11A · agente tonto): recibe BYTES ESC-POS YA
// renderizados por la app y los empuja al transporte configurado (red/USB), sin
// renderizar ni validar la semántica del ticket. La app es la fuente de verdad
// del layout; el agente es solo el puente al hardware — por eso un cambio de
// ticket ya no obliga a reinstalar este binario. Mismo candado que /imprimir
// (token + Origin/loopback, ya aplicados arriba) y el mismo tope de cuerpo.
func (s *Servidor) manejarImprimirCrudo(w http.ResponseWriter, r *http.Request, cfg ConfigAgente) {
	if !tokenValido(r, cfg) {
		responder(w, http.StatusUnauthorized, respError{Error: "Token inválido o ausente."})
		return
	}

	bytesTicket, err := leerCuerpo(r)
	if err != nil {
		responder(w, http.StatusBadRequest, respError{Error: err.Error()})
		return
	}
	if len(bytesTicket) == 0 {
		responder(w, http.StatusBadRequest, respError{Error: "Cuerpo vacío: se esperan bytes ESC-POS."})
		return
	}

	if err := s.imp.Enviar(bytesTicket, cfg); err != nil {
		responder(w, http.StatusBadGateway, respError{Error: "No se pudo imprimir: " + err.Error()})
		return
	}
	responder(w, http.StatusOK, respImprimir{
		Ok:         true,
		Bytes:      len(bytesTicket),
		Transporte: string(cfg.Transporte),
	})
}

type cuerpoEmparejar struct {
	Token string `json:"token"`
}

// manejarEmparejar fija el token compartido. Exige un Origin de navegador
// PERMITIDO: sin Origin (curl, script local) -> 403. Un sitio web ajeno mandaría
// SU Origin, que no está en la lista, y ya fue rechazado con 403 por el candado
// CORS general. Así solo una página de la app puede emparejar.
//
// Si el agente YA está emparejado, solo se cambia el token presentando el
// vigente en x-agente-token (la app rota el suyo). Sin él -> 409: antes
// cualquier página permitida podía reemplazar el token en silencio y quedarse
// con la impresora y el cajón (auditoría 9-dic-2026, M8). Si el navegador
// perdió su token, se desempareja frente a la computadora del agente
// (agente.exe desemparejar) y se vuelve a conectar desde la app.
func (s *Servidor) manejarEmparejar(w http.ResponseWriter, r *http.Request, origen string, cfg ConfigAgente) {
	if origen == "" {
		responder(w, http.StatusForbidden, respError{Error: "Emparejar requiere un origen de navegador permitido."})
		return
	}
	if !SinEmparejar(cfg.Token) && !tokenValido(r, cfg) {
		responder(w, http.StatusConflict, respError{Error: "El agente ya está emparejado con otro navegador. Para conectarlo aquí, en la computadora del agente abre una terminal como Administrador y corre: agente.exe desemparejar. Luego vuelve a Conectar."})
		return
	}

	crudo, err := leerCuerpo(r)
	if err != nil {
		responder(w, http.StatusBadRequest, respError{Error: err.Error()})
		return
	}
	var cuerpo cuerpoEmparejar
	if err := json.Unmarshal(crudo, &cuerpo); err != nil {
		responder(w, http.StatusBadRequest, respError{Error: "JSON inválido."})
		return
	}
	token := strings.TrimSpace(cuerpo.Token)
	if token == "" || len(token) > 512 {
		responder(w, http.StatusBadRequest, respError{Error: "El token debe ser un texto no vacío (máx. 512)."})
		return
	}

	if err := s.aplicarYGuardar(func(c *ConfigAgente) { c.Token = token }); err != nil {
		responder(w, http.StatusInternalServerError, respError{Error: "No se pudo guardar el emparejamiento: " + err.Error()})
		return
	}
	responder(w, http.StatusOK, respOk{Ok: true})
}

type cuerpoConfigurar struct {
	Transporte   string  `json:"transporte"`
	ImpresoraUsb *string `json:"impresoraUsb"`
	Impresora    *struct {
		IP     string `json:"ip"`
		Puerto *int   `json:"puerto"`
	} `json:"impresora"`
	// AnchoPapel (mm): 58 u 80. Opcional en el body — si se omite, se conserva
	// el que ya tuviera la config (no hay "default silencioso" que pise una
	// elección previa).
	AnchoPapel *int `json:"anchoPapel"`
}

// manejarConfigurar elige transporte/impresora/ancho de papel. Exige token (ya
// emparejado).
func (s *Servidor) manejarConfigurar(w http.ResponseWriter, r *http.Request, cfg ConfigAgente) {
	if !tokenValido(r, cfg) {
		responder(w, http.StatusUnauthorized, respError{Error: "Token inválido o ausente."})
		return
	}

	crudo, err := leerCuerpo(r)
	if err != nil {
		responder(w, http.StatusBadRequest, respError{Error: err.Error()})
		return
	}
	var cuerpo cuerpoConfigurar
	if err := json.Unmarshal(crudo, &cuerpo); err != nil {
		responder(w, http.StatusBadRequest, respError{Error: "JSON inválido."})
		return
	}
	transporte := normalizarTransporte(cuerpo.Transporte)
	if transporte == "" {
		responder(w, http.StatusBadRequest, respError{Error: "Campo \"transporte\" inválido (esperado: red | usb)."})
		return
	}
	if transporte == TransporteUsb && cuerpo.ImpresoraUsb != nil && strings.TrimSpace(*cuerpo.ImpresoraUsb) == "" {
		responder(w, http.StatusBadRequest, respError{Error: "El nombre de la impresora USB no puede ir vacío."})
		return
	}
	if cuerpo.AnchoPapel != nil && normalizarAnchoPapel(*cuerpo.AnchoPapel) == 0 {
		responder(w, http.StatusBadRequest, respError{Error: "Campo \"anchoPapel\" inválido (esperado: 58 | 80)."})
		return
	}

	err = s.aplicarYGuardar(func(c *ConfigAgente) {
		c.Transporte = transporte
		if cuerpo.ImpresoraUsb != nil {
			c.ImpresoraUsb = *cuerpo.ImpresoraUsb
		}
		if cuerpo.Impresora != nil {
			c.Impresora.IP = cuerpo.Impresora.IP
			if cuerpo.Impresora.Puerto != nil {
				c.Impresora.Puerto = *cuerpo.Impresora.Puerto
			} else if c.Impresora.Puerto == 0 {
				c.Impresora.Puerto = 9100
			}
		}
		if cuerpo.AnchoPapel != nil {
			c.AnchoPapel = *cuerpo.AnchoPapel
		}
	})
	if err != nil {
		responder(w, http.StatusInternalServerError, respError{Error: "No se pudo guardar la configuración: " + err.Error()})
		return
	}
	responder(w, http.StatusOK, respOk{Ok: true})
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
