package actualizador

import (
	"bytes"
	"encoding/hex"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"time"

	"github.com/minio/selfupdate"
)

const (
	maxManifiesto = 64 * 1024        // 64 KiB — el manifiesto es diminuto
	maxBinario    = 64 * 1024 * 1024 // 64 MiB — techo generoso para el .exe
	timeoutHTTP   = 30 * time.Second
)

// Config son los parámetros del ciclo de actualización. VersionActual y Arch los
// pone quien llama (VersionAgente y runtime.GOARCH); LlavePublica va embebida en
// el binario (constante), no se descarga.
type Config struct {
	ManifiestoURL         string       // URL estable del manifiesto (https)
	LlavePublica          string       // llave pública minisign embebida
	HostDescargaPermitido string       // el .exe SOLO se baja de este host (defensa anti-redirección)
	VersionActual         int          // VersionAgente en ejecución
	Arch                  string       // runtime.GOARCH ("amd64" / "386")
	ExigirFirma           bool         // true: un binario sin firma se rechaza
	Cliente               *http.Client // nil -> cliente con timeout por defecto
	// TargetPath es el archivo a reemplazar. Vacío = el .exe en ejecución
	// (producción). Se fija SOLO en pruebas para no reemplazar el binario de
	// test (espejo de selfupdate.Options.TargetPath).
	TargetPath string
	// PermitirInseguro relaja SOLO el transporte (permite http además de https
	// en la descarga del binario) para pruebas de VM contra un servidor local.
	// NO relaja la verificación de sha256 ni de FIRMA — el binario sigue teniendo
	// que estar firmado con la llave de ENSOULVE. Producción lo deja en false.
	PermitirInseguro bool
}

func (c Config) cliente() *http.Client {
	if c.Cliente != nil {
		return c.Cliente
	}
	return &http.Client{Timeout: timeoutHTTP}
}

// Resultado resume qué pasó en una comprobación.
type Resultado struct {
	HabiaActualizacion bool // el manifiesto ofrecía una versión mayor
	VersionOfrecida    int  // la versión del manifiesto
	Aplicada           bool // se reemplazó el binario (implica reinicio pendiente)
}

// ObtenerManifiesto descarga y parsea el manifiesto (con tope de tamaño).
func ObtenerManifiesto(cfg Config) (Manifiesto, error) {
	datos, err := obtener(cfg.cliente(), cfg.ManifiestoURL, maxManifiesto)
	if err != nil {
		return Manifiesto{}, fmt.Errorf("actualizador: no se pudo bajar el manifiesto: %w", err)
	}
	return ParsearManifiesto(datos, cfg.PermitirInseguro)
}

// DescargarBinario baja el .exe de una arquitectura y lo VERIFICA (host + sha256
// + firma) antes de devolver sus bytes. No toca disco.
func DescargarBinario(cfg Config, b BinarioManifiesto) ([]byte, error) {
	if err := verificarHostPermitido(b.URL, cfg.HostDescargaPermitido, cfg.PermitirInseguro); err != nil {
		return nil, err
	}
	datos, err := obtener(cfg.cliente(), b.URL, maxBinario)
	if err != nil {
		return nil, fmt.Errorf("actualizador: no se pudo bajar el binario: %w", err)
	}
	if err := VerificarSHA256(datos, b.SHA256); err != nil {
		return nil, fmt.Errorf("actualizador: %w", err)
	}
	if cfg.ExigirFirma || b.Firma != "" {
		if err := VerificarFirma(datos, b.Firma, cfg.LlavePublica); err != nil {
			return nil, fmt.Errorf("actualizador: %w", err)
		}
	}
	return datos, nil
}

// Aplicar reemplaza el binario en `targetPath` (vacío = el .exe en ejecución) con
// `datos`, re-verificando el sha256 dentro de selfupdate (cinturón y tirantes).
// En Windows hace el baile de rename (.old/.new) y rollback si el rename falla.
// Tras un Aplicar exitoso sobre el propio binario, hace falta REINICIAR para
// tomar el código nuevo (el proceso vivo sigue siendo el viejo) — eso lo hace el
// llamador (reinicio del servicio, §4.3).
func Aplicar(datos []byte, sha256hex, targetPath string) error {
	suma, err := hex.DecodeString(sha256hex)
	if err != nil {
		return fmt.Errorf("actualizador: sha256 no es hex: %w", err)
	}
	err = selfupdate.Apply(bytes.NewReader(datos), selfupdate.Options{
		TargetPath: targetPath,
		Checksum:   suma,
	})
	if err != nil {
		if rerr := selfupdate.RollbackError(err); rerr != nil {
			return fmt.Errorf("actualizador: falló aplicar Y el rollback (¡recuperar a mano!): aplicar=%v, rollback=%w", err, rerr)
		}
		return fmt.Errorf("actualizador: no se pudo aplicar (rollback OK, binario viejo intacto): %w", err)
	}
	return nil
}

// Comprobar corre el ciclo completo contra el binario EN EJECUCIÓN: baja el
// manifiesto, decide, y si hay versión nueva descarga+verifica+aplica. Devuelve
// si se aplicó (para que el llamador reinicie el servicio). Si no hay
// actualización, o falla la red, devuelve sin tocar el binario.
func Comprobar(cfg Config) (Resultado, error) {
	m, err := ObtenerManifiesto(cfg)
	if err != nil {
		return Resultado{}, err
	}
	res := Resultado{VersionOfrecida: m.Version}
	if !DebeActualizar(cfg.VersionActual, m) {
		return res, nil
	}
	res.HabiaActualizacion = true

	b, ok := m.BinarioPara(cfg.Arch)
	if !ok {
		return res, fmt.Errorf("actualizador: el manifiesto (v%d) no trae binario para %q", m.Version, cfg.Arch)
	}
	datos, err := DescargarBinario(cfg, b)
	if err != nil {
		return res, err
	}
	if err := Aplicar(datos, b.SHA256, cfg.TargetPath); err != nil {
		return res, err
	}
	res.Aplicada = true
	return res, nil
}

// verificarHostPermitido rechaza una URL cuyo host no sea exactamente el
// esperado — así un manifiesto secuestrado no puede redirigir la descarga a un
// host atacante (la firma es la segunda barrera; esto es la primera). Con
// permitirInseguro=true (solo pruebas de VM) acepta http además de https; el
// host allowlist y la firma se siguen exigiendo.
func verificarHostPermitido(crudo, hostPermitido string, permitirInseguro bool) error {
	if hostPermitido == "" {
		return fmt.Errorf("actualizador: HostDescargaPermitido vacío (config insegura)")
	}
	u, err := url.Parse(crudo)
	if err != nil {
		return fmt.Errorf("actualizador: URL de descarga inválida: %w", err)
	}
	if u.Scheme != "https" && !(permitirInseguro && u.Scheme == "http") {
		return fmt.Errorf("actualizador: la descarga debe ser https, es %q", u.Scheme)
	}
	if u.Hostname() != hostPermitido {
		return fmt.Errorf("actualizador: la descarga apunta a %q, solo se permite %q", u.Hostname(), hostPermitido)
	}
	return nil
}

// obtener hace un GET con tope de tamaño (evita que un servidor hostil agote la
// memoria). Devuelve error si el status no es 200.
func obtener(cliente *http.Client, url string, maxBytes int64) ([]byte, error) {
	resp, err := cliente.Get(url)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		return nil, fmt.Errorf("status %d en %s", resp.StatusCode, url)
	}
	datos, err := io.ReadAll(io.LimitReader(resp.Body, maxBytes+1))
	if err != nil {
		return nil, err
	}
	if int64(len(datos)) > maxBytes {
		return nil, fmt.Errorf("respuesta de %s excede el tope de %d bytes", url, maxBytes)
	}
	return datos, nil
}
