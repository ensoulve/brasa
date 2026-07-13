package actualizador

import (
	"crypto/rand"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"testing"

	"aead.dev/minisign"
)

// servidor arma un httptest TLS que sirve /manifest.json y /agente.exe con los
// bytes y sha dados. Devuelve el server (con .Client() que confía en su cert).
func servidorActualizacion(t *testing.T, version int, arch string, binario []byte, firma string) *httptest.Server {
	t.Helper()
	suma := sha256.Sum256(binario)
	shaHex := hex.EncodeToString(suma[:])
	mux := http.NewServeMux()
	mux.HandleFunc("/agente.exe", func(w http.ResponseWriter, r *http.Request) {
		w.Write(binario)
	})
	var srv *httptest.Server
	mux.HandleFunc("/manifest.json", func(w http.ResponseWriter, r *http.Request) {
		m := Manifiesto{
			Version:      version,
			MinSoportado: 1,
			Binarios: map[string]BinarioManifiesto{
				arch: {URL: srv.URL + "/agente.exe", SHA256: shaHex, Firma: firma},
			},
		}
		json.NewEncoder(w).Encode(m)
	})
	srv = httptest.NewTLSServer(mux)
	t.Cleanup(srv.Close)
	return srv
}

func hostDe(t *testing.T, srv *httptest.Server) string {
	t.Helper()
	// srv.URL es https://127.0.0.1:PORT -> el host permitido es 127.0.0.1.
	return "127.0.0.1"
}

func TestObtenerManifiesto(t *testing.T) {
	srv := servidorActualizacion(t, 3, "amd64", []byte("bin"), "")
	cfg := Config{ManifiestoURL: srv.URL + "/manifest.json", Cliente: srv.Client()}
	m, err := ObtenerManifiesto(cfg)
	if err != nil {
		t.Fatalf("ObtenerManifiesto: %v", err)
	}
	if m.Version != 3 {
		t.Fatalf("version esperada 3, fue %d", m.Version)
	}
}

func TestDescargarBinarioVerifica(t *testing.T) {
	bin := []byte("bytes del agente nuevo v3")
	srv := servidorActualizacion(t, 3, "amd64", bin, "")
	base := Config{
		ManifiestoURL:         srv.URL + "/manifest.json",
		HostDescargaPermitido: hostDe(t, srv),
		Arch:                  "amd64",
		Cliente:               srv.Client(),
	}
	m, err := ObtenerManifiesto(base)
	if err != nil {
		t.Fatal(err)
	}
	b, _ := m.BinarioPara("amd64")

	// Camino feliz.
	got, err := DescargarBinario(base, b)
	if err != nil {
		t.Fatalf("descarga legítima debió pasar: %v", err)
	}
	if string(got) != string(bin) {
		t.Fatalf("bytes descargados no coinciden")
	}

	// sha256 equivocado -> rechaza.
	bMalo := b
	bMalo.SHA256 = "0000000000000000000000000000000000000000000000000000000000000000"
	if _, err := DescargarBinario(base, bMalo); err == nil {
		t.Fatal("un sha256 que no cuadra debió rechazar la descarga")
	}

	// Host distinto al permitido -> rechaza (defensa anti-redirección).
	bOtroHost := b
	bOtroHost.URL = "https://malo.example.com/agente.exe"
	if _, err := DescargarBinario(base, bOtroHost); err == nil {
		t.Fatal("una descarga de un host no permitido debió rechazarse")
	}

	// HostDescargaPermitido vacío -> config insegura, rechaza.
	inseguro := base
	inseguro.HostDescargaPermitido = ""
	if _, err := DescargarBinario(inseguro, b); err == nil {
		t.Fatal("HostDescargaPermitido vacío debió rechazarse")
	}
}

func TestDescargarBinarioExigeFirma(t *testing.T) {
	bin := []byte("agente firmado v3")
	pub, priv, _ := minisign.GenerateKey(rand.Reader)
	pubTexto, _ := pub.MarshalText()
	firma := string(minisign.Sign(priv, bin))

	srv := servidorActualizacion(t, 3, "amd64", bin, firma)
	cfg := Config{
		ManifiestoURL:         srv.URL + "/manifest.json",
		HostDescargaPermitido: hostDe(t, srv),
		Arch:                  "amd64",
		LlavePublica:          string(pubTexto),
		ExigirFirma:           true,
		Cliente:               srv.Client(),
	}
	m, _ := ObtenerManifiesto(cfg)
	b, _ := m.BinarioPara("amd64")

	if _, err := DescargarBinario(cfg, b); err != nil {
		t.Fatalf("binario bien firmado debió pasar: %v", err)
	}

	// Mismo binario, firma de un atacante -> rechaza.
	_, privMalo, _ := minisign.GenerateKey(rand.Reader)
	bMalFirma := b
	bMalFirma.Firma = string(minisign.Sign(privMalo, bin))
	if _, err := DescargarBinario(cfg, bMalFirma); err == nil {
		t.Fatal("firma de otra llave debió rechazarse")
	}

	// Se exige firma pero el manifiesto no la trae -> rechaza.
	bSinFirma := b
	bSinFirma.Firma = ""
	if _, err := DescargarBinario(cfg, bSinFirma); err == nil {
		t.Fatal("exigir firma sin firma en el manifiesto debió rechazarse")
	}
}

// TestAplicarSwapReal prueba el reemplazo por rename de selfupdate contra un
// archivo DESECHABLE (no el binario de prueba): es la mecánica del swap en el
// Windows real anfitrión, sin necesidad de la VM (la VM solo hace falta para el
// reinicio del SERVICIO y el rollback de arranque).
func TestAplicarSwapReal(t *testing.T) {
	dir := t.TempDir()
	target := filepath.Join(dir, "agente.exe")
	if err := os.WriteFile(target, []byte("BINARIO VIEJO"), 0o755); err != nil {
		t.Fatal(err)
	}

	nuevo := []byte("BINARIO NUEVO v3 (contenido distinto y más largo)")
	suma := sha256.Sum256(nuevo)
	shaHex := hex.EncodeToString(suma[:])

	if err := Aplicar(nuevo, shaHex, target); err != nil {
		t.Fatalf("Aplicar (swap) debió tener éxito: %v", err)
	}
	got, err := os.ReadFile(target)
	if err != nil {
		t.Fatalf("no se pudo leer el target tras el swap: %v", err)
	}
	if string(got) != string(nuevo) {
		t.Fatalf("el binario no se reemplazó: quedó %q", string(got))
	}

	// Checksum equivocado -> Aplicar falla y el binario NO cambia.
	if err := os.WriteFile(target, []byte("BINARIO VIEJO"), 0o755); err != nil {
		t.Fatal(err)
	}
	if err := Aplicar(nuevo, "0000000000000000000000000000000000000000000000000000000000000000", target); err == nil {
		t.Fatal("Aplicar con checksum equivocado debió fallar")
	}
	got, _ = os.ReadFile(target)
	if string(got) != "BINARIO VIEJO" {
		t.Fatalf("un swap con checksum malo no debió tocar el binario, quedó %q", string(got))
	}
}

// TestComprobarNoActualiza cubre el orquestador cuando NO hay versión nueva
// (idempotencia) y cuando falta el binario de la arquitectura — ambos caminos
// seguros que no reemplazan el binario en ejecución.
func TestComprobarNoActualiza(t *testing.T) {
	bin := []byte("bin v3")
	srv := servidorActualizacion(t, 3, "amd64", bin, "")
	cfg := Config{
		ManifiestoURL:         srv.URL + "/manifest.json",
		HostDescargaPermitido: hostDe(t, srv),
		Arch:                  "amd64",
		Cliente:               srv.Client(),
	}

	// Ya estamos en v3 -> no hay actualización, no se aplica nada.
	cfg.VersionActual = 3
	res, err := Comprobar(cfg)
	if err != nil {
		t.Fatalf("Comprobar (misma versión) no debió dar error: %v", err)
	}
	if res.HabiaActualizacion || res.Aplicada {
		t.Fatalf("v3==v3 no debió actualizar, res=%+v", res)
	}

	// Estamos en v2, hay v3, pero el manifiesto no trae nuestra arch -> error
	// controlado (no aplica).
	cfg.VersionActual = 2
	cfg.Arch = "arm64"
	res, err = Comprobar(cfg)
	if err == nil {
		t.Fatal("Comprobar con arch faltante debió dar error")
	}
	if res.Aplicada {
		t.Fatal("no debió aplicar nada si falta el binario de la arch")
	}
}
