package actualizador

import (
	"strings"
	"testing"
)

const manifiestoOK = `{
  "version": 3,
  "min_soportado": 1,
  "notas": "agente tonto + auto-update",
  "binarios": {
    "amd64": {"url": "https://brasa.ensoulve.com/descargas/agente-3.amd64.exe", "sha256": "0000000000000000000000000000000000000000000000000000000000000000"},
    "386":   {"url": "https://brasa.ensoulve.com/descargas/agente-3.386.exe",   "sha256": "1111111111111111111111111111111111111111111111111111111111111111"}
  }
}`

func TestParsearManifiestoOK(t *testing.T) {
	m, err := ParsearManifiesto([]byte(manifiestoOK), false)
	if err != nil {
		t.Fatalf("manifiesto válido debió parsear, error: %v", err)
	}
	if m.Version != 3 || m.MinSoportado != 1 {
		t.Fatalf("version/min_soportado mal parseados: %d/%d", m.Version, m.MinSoportado)
	}
	if len(m.Binarios) != 2 {
		t.Fatalf("debió haber 2 binarios, hay %d", len(m.Binarios))
	}
	b, ok := m.BinarioPara("amd64")
	if !ok || !strings.HasSuffix(b.URL, "agente-3.amd64.exe") {
		t.Fatalf("BinarioPara(amd64) mal: %+v ok=%v", b, ok)
	}
	if _, ok := m.BinarioPara("arm64"); ok {
		t.Fatalf("BinarioPara(arm64) no debió existir")
	}
}

func TestManifiestoRechazaInvalidos(t *testing.T) {
	casos := map[string]string{
		"json roto":       `{"version":`,
		"version cero":    `{"version":0,"binarios":{"amd64":{"url":"https://x/y","sha256":"` + strings.Repeat("0", 64) + `"}}}`,
		"sin binarios":    `{"version":3,"binarios":{}}`,
		"url no https":    `{"version":3,"binarios":{"amd64":{"url":"http://x/y","sha256":"` + strings.Repeat("0", 64) + `"}}}`,
		"sha256 corto":    `{"version":3,"binarios":{"amd64":{"url":"https://x/y","sha256":"abcd"}}}`,
		"sha256 no hex":   `{"version":3,"binarios":{"amd64":{"url":"https://x/y","sha256":"` + strings.Repeat("z", 64) + `"}}}`,
		"min_sop negativo": `{"version":3,"min_soportado":-1,"binarios":{"amd64":{"url":"https://x/y","sha256":"` + strings.Repeat("0", 64) + `"}}}`,
	}
	for nombre, js := range casos {
		if _, err := ParsearManifiesto([]byte(js), false); err == nil {
			t.Errorf("caso %q: debió rechazar el manifiesto, no lo hizo", nombre)
		}
	}
}

// La URL http se rechaza en producción (inseguro=false) pero se acepta en modo
// de prueba (inseguro=true) — la firma sigue siendo la barrera real.
func TestManifiestoHttpSoloEnInseguro(t *testing.T) {
	js := `{"version":3,"binarios":{"amd64":{"url":"http://127.0.0.1:8099/a.exe","sha256":"` + strings.Repeat("0", 64) + `"}}}`
	if _, err := ParsearManifiesto([]byte(js), false); err == nil {
		t.Error("una URL http debió rechazarse en producción (inseguro=false)")
	}
	if _, err := ParsearManifiesto([]byte(js), true); err != nil {
		t.Errorf("una URL http debió aceptarse en modo inseguro, error: %v", err)
	}
}

func TestDebeActualizar(t *testing.T) {
	m := Manifiesto{Version: 3}
	if !DebeActualizar(2, m) {
		t.Error("v2 < v3: debía actualizar")
	}
	if DebeActualizar(3, m) {
		t.Error("v3 == v3: NO debía actualizar (idempotente, caso borde 8)")
	}
	if DebeActualizar(4, m) {
		t.Error("v4 > v3: NO debía actualizar (no se degrada)")
	}
}
