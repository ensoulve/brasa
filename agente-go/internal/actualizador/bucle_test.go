package actualizador

import (
	"context"
	"crypto/rand"
	"os"
	"path/filepath"
	"sync/atomic"
	"testing"
	"time"

	"aead.dev/minisign"
)

// servidorFirmado: como servidorActualizacion pero firma el binario y devuelve
// la Config lista con la llave pública y ExigirFirma=true (camino completo).
func servidorFirmado(t *testing.T, version int, arch string, bin []byte) Config {
	t.Helper()
	pub, priv, err := minisign.GenerateKey(rand.Reader)
	if err != nil {
		t.Fatal(err)
	}
	pubTexto, _ := pub.MarshalText()
	firma := string(minisign.Sign(priv, bin))
	srv := servidorActualizacion(t, version, arch, bin, firma)
	return Config{
		ManifiestoURL:         srv.URL + "/manifest.json",
		HostDescargaPermitido: "127.0.0.1",
		Arch:                  arch,
		LlavePublica:          string(pubTexto),
		ExigirFirma:           true,
		Cliente:               srv.Client(),
	}
}

// TestBucleChequeaYRespetaCancelacion: con un manifiesto de la MISMA versión no
// hay actualización; el bucle chequea y termina limpio al cancelar el contexto.
func TestBucleChequeaYRespetaCancelacion(t *testing.T) {
	viejo := respiroInicial
	respiroInicial = time.Millisecond
	defer func() { respiroInicial = viejo }()

	cfg := servidorFirmado(t, 3, "amd64", []byte("bin v3"))
	cfg.VersionActual = 3 // ya en v3 -> sin actualización

	var aplicado int32
	ctx, cancel := context.WithCancel(context.Background())
	done := make(chan struct{})
	go func() {
		Bucle(ctx, cfg, 10*time.Millisecond, func() { atomic.AddInt32(&aplicado, 1) }, nil)
		close(done)
	}()

	time.Sleep(50 * time.Millisecond)
	cancel()

	select {
	case <-done:
	case <-time.After(2 * time.Second):
		t.Fatal("el bucle no terminó tras cancelar el contexto")
	}
	if atomic.LoadInt32(&aplicado) != 0 {
		t.Fatalf("no debió aplicar (misma versión), aplicó %d veces", aplicado)
	}
}

// TestBucleAplicaYReinicia: con una versión nueva y un target DESECHABLE, el
// bucle aplica el swap y llama alAplicar UNA vez, luego termina (el llamador
// reiniciaría el servicio). Ejercita el camino completo: manifiesto -> decidir
// -> descargar -> sha256 -> firma -> Apply.
func TestBucleAplicaYReinicia(t *testing.T) {
	viejo := respiroInicial
	respiroInicial = time.Millisecond
	defer func() { respiroInicial = viejo }()

	bin := []byte("agente NUEVO v4 para el bucle")
	cfg := servidorFirmado(t, 4, "amd64", bin)
	cfg.VersionActual = 3 // hay v4

	dir := t.TempDir()
	target := filepath.Join(dir, "agente.exe")
	if err := os.WriteFile(target, []byte("VIEJO"), 0o755); err != nil {
		t.Fatal(err)
	}
	cfg.TargetPath = target // no tocar el binario de test

	var aplicado int32
	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()
	done := make(chan struct{})
	go func() {
		Bucle(ctx, cfg, time.Hour, func() { atomic.AddInt32(&aplicado, 1) }, nil)
		close(done)
	}()

	select {
	case <-done:
	case <-time.After(3 * time.Second):
		t.Fatal("el bucle debió aplicar y terminar")
	}
	if atomic.LoadInt32(&aplicado) != 1 {
		t.Fatalf("alAplicar debió llamarse 1 vez, fue %d", aplicado)
	}
	got, _ := os.ReadFile(target)
	if string(got) != string(bin) {
		t.Fatalf("el swap no reemplazó el target de prueba, quedó %q", string(got))
	}
}
