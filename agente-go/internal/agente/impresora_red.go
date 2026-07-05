// Transporte agente -> impresora por RED (TCP RAW / JetDirect, típico :9100).
// El agente es nativo, así que sí puede abrir un socket TCP crudo (el navegador
// no — por eso existe el agente, ver Arquitectura_de_Impresion.md §1). Réplica
// de agente/src/impresora-red.ts.
package agente

import (
	"fmt"
	"net"
	"strconv"
	"time"
)

const timeoutRedDefecto = 5 * time.Second

// enviarPorRed manda los bytes ESC-POS ya renderizados a la impresora de red y
// vuelve cuando terminó de escribir y cerró la conexión. Devuelve error si no
// conecta a tiempo o el socket falla — el servidor lo traduce a un 502.
func enviarPorRed(datos []byte, destino ConfigImpresora) error {
	return enviarPorRedConTimeout(datos, destino, timeoutRedDefecto)
}

func enviarPorRedConTimeout(datos []byte, destino ConfigImpresora, timeout time.Duration) error {
	direccion := net.JoinHostPort(destino.IP, strconv.Itoa(destino.Puerto))
	conn, err := net.DialTimeout("tcp", direccion, timeout)
	if err != nil {
		return fmt.Errorf("Error de red con la impresora %s:%d: %w", destino.IP, destino.Puerto, err)
	}
	defer conn.Close()

	if err := conn.SetDeadline(time.Now().Add(timeout)); err != nil {
		return fmt.Errorf("Error de red con la impresora %s:%d: %w", destino.IP, destino.Puerto, err)
	}
	if _, err := conn.Write(datos); err != nil {
		return fmt.Errorf("Error de red con la impresora %s:%d: %w", destino.IP, destino.Puerto, err)
	}
	// El Close (defer) manda el FIN; la impresora/mock recibe todos los bytes
	// escritos antes del cierre (un ticket pesa < 1 KB, cabe de sobra).
	return nil
}
