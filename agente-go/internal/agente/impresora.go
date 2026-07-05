// Despachador de impresión: elige el transporte (red o USB) según la config y
// manda los bytes ESC-POS ya renderizados. El render (escpos.go) es común a
// ambos transportes — aquí NO se re-renderiza nada, solo se rutea.
//
// Armado con inyección de dependencias (CrearImpresora recibe las funciones de
// transporte) para poder probar el RUTEO y el envío USB sin hardware ni
// winspool: las pruebas inyectan stubs; producción usa las reales
// (ImpresoraReal). Réplica de agente/src/impresora.ts.
package agente

import "errors"

// Impresora es lo que usa el servidor: enruta un trabajo y lista impresoras.
type Impresora interface {
	// Enviar manda los bytes al transporte que diga cfg.Transporte.
	Enviar(datos []byte, cfg ConfigAgente) error
	// ListarInstaladas devuelve los nombres de impresoras instaladas del SO.
	ListarInstaladas() ([]string, error)
}

// TransportesImpresion agrupa las funciones de transporte inyectables.
type TransportesImpresion struct {
	EnviarRed        func(datos []byte, destino ConfigImpresora) error
	EnviarUsb        func(datos []byte, nombreImpresora string) error
	ListarInstaladas func() ([]string, error)
}

type impresoraImpl struct {
	t TransportesImpresion
}

func (im impresoraImpl) Enviar(datos []byte, cfg ConfigAgente) error {
	if cfg.Transporte == TransporteUsb {
		if cfg.ImpresoraUsb == "" {
			return errors.New("Transporte USB seleccionado pero sin impresora configurada (config.impresoraUsb).")
		}
		return im.t.EnviarUsb(datos, cfg.ImpresoraUsb)
	}
	return im.t.EnviarRed(datos, cfg.Impresora)
}

func (im impresoraImpl) ListarInstaladas() ([]string, error) {
	return im.t.ListarInstaladas()
}

// CrearImpresora arma una Impresora con los transportes dados (los tests
// inyectan espías; producción usa ImpresoraReal).
func CrearImpresora(t TransportesImpresion) Impresora {
	return impresoraImpl{t: t}
}

// ImpresoraReal usa los transportes reales: red por TCP, USB por spooler RAW de
// Windows (winspool). En sistemas no-Windows, USB/listar devuelven un error
// claro (ver impresora_usb_other.go).
func ImpresoraReal() Impresora {
	return CrearImpresora(TransportesImpresion{
		EnviarRed:        enviarPorRed,
		EnviarUsb:        enviarPorUsb,
		ListarInstaladas: listarImpresorasInstaladas,
	})
}
