package actualizador

import (
	"context"
	"time"
)

// IntervaloDefecto: cada cuánto el agente revisa si hay una versión nueva.
// Al arrancar hace un primer chequeo (tras un respiro), luego cada 6 h. Bajo
// tráfico, sin costo (plan §7.7).
const IntervaloDefecto = 6 * time.Hour

// respiroInicial: espera antes del primer chequeo, para no competir con el
// arranque del servicio ni bloquear el primer trabajo de impresión. Es var (no
// const) para que las pruebas lo puedan acortar.
var respiroInicial = 30 * time.Second

// Bucle corre Comprobar al arrancar (tras un respiro) y luego cada `intervalo`,
// hasta que `ctx` se cancele. Si una comprobación APLICA una actualización,
// llama `alAplicar` y termina el bucle: no tiene caso seguir con el binario
// viejo en memoria — el llamador reinicia el servicio para tomar el nuevo.
//
// Nunca bloquea la impresión: un fallo de red al chequear se registra y se
// reintenta al siguiente tick (caso borde 1). `logf` puede ser nil.
func Bucle(ctx context.Context, cfg Config, intervalo time.Duration, alAplicar func(), logf func(string, ...interface{})) {
	if logf == nil {
		logf = func(string, ...interface{}) {}
	}
	if intervalo <= 0 {
		intervalo = IntervaloDefecto
	}

	// Un chequeo; devuelve true si aplicó (hay que reiniciar).
	chequear := func() bool {
		res, err := Comprobar(cfg)
		if err != nil {
			logf("actualizador: chequeo falló (se reintenta luego): %v", err)
			return false
		}
		if res.Aplicada {
			logf("actualizador: v%d aplicada; reiniciando el servicio para tomarla", res.VersionOfrecida)
			return true
		}
		if res.HabiaActualizacion {
			logf("actualizador: había v%d pero no se aplicó", res.VersionOfrecida)
		}
		return false
	}

	// Respiro inicial (cancelable).
	select {
	case <-ctx.Done():
		return
	case <-time.After(respiroInicial):
	}
	if chequear() {
		alAplicar()
		return
	}

	t := time.NewTicker(intervalo)
	defer t.Stop()
	for {
		select {
		case <-ctx.Done():
			return
		case <-t.C:
			if chequear() {
				alAplicar()
				return
			}
		}
	}
}

// ConfigDesde arma la Config del actualizador con los valores embebidos por
// defecto (URL del manifiesto, llave pública, host permitido) y la versión/arch
// que le pasa el agente. Un solo lugar para construirla desde el arranque.
func ConfigDesde(versionActual int, arch string) Config {
	return Config{
		ManifiestoURL:         ManifiestoURLDefecto,
		LlavePublica:          LlavePublica,
		HostDescargaPermitido: HostDescargaDefecto,
		VersionActual:         versionActual,
		Arch:                  arch,
		ExigirFirma:           true, // el piloto exige firma (llave embebida)
	}
}
