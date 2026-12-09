// Pruebas del candado CORS (origenPermitido): qué orígenes se aceptan para
// emparejar/configurar/imprimir. Producción va exacta (sin sufijos), así que
// "evilensoulve.com" y cualquier subdominio quedan fuera.
package agente

import "testing"

func TestOrigenPermitido(t *testing.T) {
	// cfg SIN lista configurada -> ejercita SOLO las reglas incorporadas
	// (localhost por puerto + producción exacta).
	sinLista := ConfigAgente{OrigenesPermitidos: nil}

	casos := []struct {
		origen    string
		permitido bool
	}{
		// --- producción, exacto (permitido) ---
		{"https://brasa.ensoulve.com", true},
		// Otros subdominios y las previews ya NO (auditoría 9-dic-2026, M8):
		// cualquier página ahí podía emparejar y abrir el cajón.
		{"https://ensoulve.com", false},
		{"https://otro.ensoulve.com", false},
		{"https://app.ensoulve-brasa.pages.dev", false},
		{"https://ensoulve-brasa.pages.dev", false},
		{"http://brasa.ensoulve.com", false}, // sin https

		// --- dev localhost SOLO en 3000 / 3001 (permitidos) ---
		{"http://localhost:3000", true},
		{"http://localhost:3001", true},
		{"http://127.0.0.1:3000", true},
		{"http://127.0.0.1:3001", true},

		// --- rechazos ---
		{"https://evil.com", false},
		{"https://evilensoulve.com", false},      // sin punto antes de "ensoulve.com"
		{"https://ensoulve.com.evil.com", false},  // el dominio bueno no está al final
		{"https://notensoulve-brasa.pages.dev", false},
		{"http://localhost:5555", false}, // puerto no permitido
		{"http://localhost:3002", false},
		{"http://localhost", false},
		{"http://localhost:3000.evil.com", false},
		{"", false},
	}

	for _, c := range casos {
		if got := origenPermitido(sinLista, c.origen); got != c.permitido {
			t.Errorf("origenPermitido(%q) = %v, se esperaba %v", c.origen, got, c.permitido)
		}
	}
}

func TestOrigenPermitidoListaConfigurada(t *testing.T) {
	cfg := ConfigAgente{OrigenesPermitidos: []string{"https://cliente.ejemplo.mx"}}
	if !origenPermitido(cfg, "https://cliente.ejemplo.mx") {
		t.Error("un origen de la lista configurada debe permitirse")
	}
	if origenPermitido(cfg, "https://otro.ejemplo.mx") {
		t.Error("un origen fuera de la lista y de las reglas incorporadas NO debe permitirse")
	}
}

func TestConfigDefectoIncluyeProduccion(t *testing.T) {
	def := ConfigDefecto()
	quiere := "https://brasa.ensoulve.com"
	for _, o := range def.OrigenesPermitidos {
		if o == quiere {
			return
		}
	}
	t.Fatalf("ConfigDefecto().OrigenesPermitidos debe incluir %q (para que un .exe sin config empareje en producción); fue %v",
		quiere, def.OrigenesPermitidos)
}
