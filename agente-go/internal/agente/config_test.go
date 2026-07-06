package agente

import (
	"os"
	"path/filepath"
	"reflect"
	"testing"
)

func TestRutaConfigPrecedencia(t *testing.T) {
	dir := t.TempDir()
	t.Setenv("AGENTE_CONFIG", "")   // asegurar que no gane el override explícito
	t.Setenv("ProgramData", dir)    // %ProgramData% -> carpeta temporal

	// Sin el archivo de ProgramData todavía -> NO debe usarlo (cae al exe-dir).
	ruta, err := RutaConfig()
	if err != nil {
		t.Fatalf("RutaConfig: %v", err)
	}
	pd := filepath.Join(dir, "ENSOULVE", "agente", "config.json")
	if ruta == pd {
		t.Fatalf("no debería usar ProgramData si el archivo no existe todavía")
	}

	// Al crear el archivo de ProgramData -> ahora sí gana sobre el exe-dir.
	if err := os.MkdirAll(filepath.Dir(pd), 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(pd, []byte("{}"), 0o644); err != nil {
		t.Fatal(err)
	}
	if ruta, _ = RutaConfig(); ruta != pd {
		t.Fatalf("con el archivo presente debería usar ProgramData, usó %q", ruta)
	}

	// AGENTE_CONFIG explícito gana sobre todo.
	otro := filepath.Join(dir, "otro.json")
	t.Setenv("AGENTE_CONFIG", otro)
	if ruta, _ = RutaConfig(); ruta != otro {
		t.Fatalf("AGENTE_CONFIG debe ganar, usó %q", ruta)
	}
}

func escribir(t *testing.T, dir, nombre, contenido string) string {
	t.Helper()
	ruta := filepath.Join(dir, nombre)
	if err := os.WriteFile(ruta, []byte(contenido), 0o644); err != nil {
		t.Fatalf("no se pudo escribir %s: %v", ruta, err)
	}
	return ruta
}

func TestConfigLeeArchivo(t *testing.T) {
	dir := t.TempDir()
	ruta := escribir(t, dir, "config.json", `{
	  "puerto": 9500,
	  "transporte": "usb",
	  "impresora": { "ip": "10.1.2.3", "puerto": 9100 },
	  "impresoraUsb": "EPSON TM-T20III",
	  "origenesPermitidos": ["https://ejemplo.com"],
	  "token": "secreto"
	}`)

	cfg, err := CargarConfig(ruta)
	if err != nil {
		t.Fatalf("CargarConfig: %v", err)
	}
	if cfg.Puerto != 9500 || cfg.Transporte != TransporteUsb || cfg.ImpresoraUsb != "EPSON TM-T20III" || cfg.Token != "secreto" {
		t.Fatalf("config inesperada: %+v", cfg)
	}
	if !reflect.DeepEqual(cfg.OrigenesPermitidos, []string{"https://ejemplo.com"}) {
		t.Fatalf("orígenes inesperados: %v", cfg.OrigenesPermitidos)
	}
}

// El punto que rompe si se edita config.json en Notepad de Windows (UTF-8 con BOM).
func TestConfigToleraBOM(t *testing.T) {
	dir := t.TempDir()
	conBOM := "\xEF\xBB\xBF" + `{ "puerto": 9600, "token": "x" }`
	ruta := escribir(t, dir, "config.json", conBOM)

	cfg, err := CargarConfig(ruta)
	if err != nil {
		t.Fatalf("CargarConfig con BOM no debería fallar: %v", err)
	}
	if cfg.Puerto != 9600 || cfg.Token != "x" {
		t.Fatalf("config con BOM mal leída: %+v", cfg)
	}
}

func TestConfigDefaults(t *testing.T) {
	dir := t.TempDir() // sin config.json
	cfg, err := CargarConfig(filepath.Join(dir, "config.json"))
	if err != nil {
		t.Fatalf("CargarConfig: %v", err)
	}
	def := ConfigDefecto()
	if !reflect.DeepEqual(cfg, def) {
		t.Fatalf("sin archivo debería dar defaults\n got=%+v\nwant=%+v", cfg, def)
	}
}

func TestConfigEntornoGanaAlArchivo(t *testing.T) {
	dir := t.TempDir()
	ruta := escribir(t, dir, "config.json", `{ "puerto": 9500, "transporte": "red", "token": "delarchivo" }`)

	t.Setenv("AGENTE_PUERTO", "9999")
	t.Setenv("AGENTE_TRANSPORTE", "usb")
	t.Setenv("AGENTE_TOKEN", "delentorno")

	cfg, err := CargarConfig(ruta)
	if err != nil {
		t.Fatalf("CargarConfig: %v", err)
	}
	if cfg.Puerto != 9999 || cfg.Transporte != TransporteUsb || cfg.Token != "delentorno" {
		t.Fatalf("el entorno debe ganar al archivo: %+v", cfg)
	}
}

// Un transporte inválido en el archivo cae al default "red" (no arranca con basura).
func TestConfigTransporteInvalidoCaeADefault(t *testing.T) {
	dir := t.TempDir()
	ruta := escribir(t, dir, "config.json", `{ "transporte": "bluetooth" }`)
	cfg, err := CargarConfig(ruta)
	if err != nil {
		t.Fatalf("CargarConfig: %v", err)
	}
	if cfg.Transporte != TransporteRed {
		t.Fatalf("transporte inválido debería caer a red, fue %q", cfg.Transporte)
	}
}

// ---- Ancho de papel configurable (58 / 80mm) ----

func TestConfigDefaultAnchoPapelEs80(t *testing.T) {
	dir := t.TempDir() // sin config.json
	cfg, err := CargarConfig(filepath.Join(dir, "config.json"))
	if err != nil {
		t.Fatalf("CargarConfig: %v", err)
	}
	if cfg.AnchoPapel != 80 {
		t.Fatalf("sin archivo, AnchoPapel debería ser 80 (default), fue %d", cfg.AnchoPapel)
	}
}

func TestConfigLeeAnchoPapel58DelArchivo(t *testing.T) {
	dir := t.TempDir()
	ruta := escribir(t, dir, "config.json", `{ "anchoPapel": 58, "token": "x" }`)
	cfg, err := CargarConfig(ruta)
	if err != nil {
		t.Fatalf("CargarConfig: %v", err)
	}
	if cfg.AnchoPapel != 58 {
		t.Fatalf("AnchoPapel debería ser 58, fue %d", cfg.AnchoPapel)
	}
}

// Un anchoPapel inválido en el archivo (ni 58 ni 80) cae al default 80 — mismo
// principio que el transporte inválido: no arrancar con un valor inventado.
func TestConfigAnchoPapelInvalidoCaeADefault(t *testing.T) {
	dir := t.TempDir()
	ruta := escribir(t, dir, "config.json", `{ "anchoPapel": 70 }`)
	cfg, err := CargarConfig(ruta)
	if err != nil {
		t.Fatalf("CargarConfig: %v", err)
	}
	if cfg.AnchoPapel != 80 {
		t.Fatalf("anchoPapel inválido debería caer a 80, fue %d", cfg.AnchoPapel)
	}
}

func TestConfigAnchoPapelEntornoGanaAlArchivo(t *testing.T) {
	dir := t.TempDir()
	ruta := escribir(t, dir, "config.json", `{ "anchoPapel": 80 }`)
	t.Setenv("AGENTE_ANCHO_PAPEL", "58")
	cfg, err := CargarConfig(ruta)
	if err != nil {
		t.Fatalf("CargarConfig: %v", err)
	}
	if cfg.AnchoPapel != 58 {
		t.Fatalf("el entorno debe ganar al archivo, fue %d", cfg.AnchoPapel)
	}
}

// El emparejamiento/configuración reescribe TODO el archivo (GuardarConfig) —
// confirma que un anchoPapel ya elegido sobrevive ese round-trip completo.
func TestGuardarConfigPersisteAnchoPapel(t *testing.T) {
	ruta := filepath.Join(t.TempDir(), "config.json")
	original := ConfigDefecto()
	original.AnchoPapel = 58
	if err := GuardarConfig(ruta, original); err != nil {
		t.Fatalf("GuardarConfig: %v", err)
	}
	releido, err := CargarConfig(ruta)
	if err != nil {
		t.Fatalf("CargarConfig: %v", err)
	}
	if releido.AnchoPapel != 58 {
		t.Fatalf("anchoPapel no sobrevivió el round-trip de GuardarConfig: %d", releido.AnchoPapel)
	}
}
