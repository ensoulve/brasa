// Puente entre el agente y el módulo de auto-actualización (internal/
// actualizador, Sprint 11B). Arma la Config con la versión en ejecución
// (VersionAgente) y la arquitectura del binario, y arranca el bucle periódico.
// El REINICIO tras aplicar lo hace quien llama (el servicio, vía SCM recovery),
// porque es específico del modo de ejecución.
package agente

import (
	"context"
	"os"
	"runtime"
	"strings"

	"github.com/ensoulve/brasa/agente-go/internal/actualizador"
)

// AutoUpdateActivo dice si la auto-actualización está encendida. Por defecto SÍ;
// se apaga con AGENTE_AUTOUPDATE=off (útil en dev o para congelar una tienda).
func AutoUpdateActivo() bool {
	return !strings.EqualFold(strings.TrimSpace(os.Getenv("AGENTE_AUTOUPDATE")), "off")
}

// ConfigActualizador arma la Config del actualizador. Usa los valores embebidos
// por defecto (URL del manifiesto, llave pública, host permitido), con overrides
// por entorno SOLO para pruebas (VM): AGENTE_MANIFIESTO_URL y AGENTE_HOST_DESCARGA.
func ConfigActualizador() actualizador.Config {
	cfg := actualizador.ConfigDesde(VersionAgente, runtime.GOARCH)
	if u := strings.TrimSpace(os.Getenv("AGENTE_MANIFIESTO_URL")); u != "" {
		cfg.ManifiestoURL = u
	}
	if h := strings.TrimSpace(os.Getenv("AGENTE_HOST_DESCARGA")); h != "" {
		cfg.HostDescargaPermitido = h
	}
	// SOLO para pruebas de VM: permite descargar por http desde un servidor
	// local. La firma se sigue exigiendo (el binario debe estar firmado).
	if strings.EqualFold(strings.TrimSpace(os.Getenv("AGENTE_AUTOUPDATE_INSEGURO")), "1") {
		cfg.PermitirInseguro = true
	}
	return cfg
}

// IniciarActualizador arranca el bucle de chequeo en una goroutine (si está
// activo). `alAplicar` se llama cuando una actualización se aplicó — el llamador
// lo usa para reiniciar el servicio. `logf` puede ser nil. Devuelve una función
// de cancelación para detener el bucle al parar el agente.
func IniciarActualizador(alAplicar func(), logf func(string, ...interface{})) context.CancelFunc {
	if logf == nil {
		logf = func(string, ...interface{}) {}
	}
	ctx, cancel := context.WithCancel(context.Background())
	if !AutoUpdateActivo() {
		logf("actualizador: desactivado (AGENTE_AUTOUPDATE=off)")
		return cancel
	}
	cfg := ConfigActualizador()
	logf("actualizador: activo (manifiesto %s, versión actual %d, arch %s)", cfg.ManifiestoURL, cfg.VersionActual, cfg.Arch)
	go actualizador.Bucle(ctx, cfg, actualizador.IntervaloDefecto, alAplicar, logf)
	return cancel
}
