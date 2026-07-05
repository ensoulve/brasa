package agente

import (
	"os"
	"path/filepath"
	"reflect"
	"testing"
)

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
