// Punto de entrada del agente de impresión ENSOULVE (Go).
//
// Carga la config (de config.json JUNTO AL .exe, ver internal/agente/config.go)
// y levanta el servidor HTTP escuchando SOLO en loopback (127.0.0.1) — nunca en
// la IP de la LAN, esa es la clave de seguridad (Arquitectura_de_Impresion.md
// §3.5). Contrato HTTP idéntico al agente Node, así que la app no cambia.
package main

import (
	"fmt"
	"log"
	"net"
	"net/http"
	"strconv"
	"strings"

	"github.com/ensoulve/brasa/agente-go/internal/agente"
)

func main() {
	cfg, err := agente.CargarConfig("")
	if err != nil {
		log.Fatalf("agente: %v", err)
	}

	srv := agente.NuevoServidor(cfg, nil)

	// El bind a "127.0.0.1" es la clave de seguridad: el agente NO escucha en la
	// IP de la LAN, solo en loopback.
	direccion := net.JoinHostPort("127.0.0.1", strconv.Itoa(cfg.Puerto))
	ln, err := net.Listen("tcp", direccion)
	if err != nil {
		log.Fatalf("agente: no se pudo escuchar en %s: %v", direccion, err)
	}

	// Banner de arranque (sin timestamp, como el console.log del agente Node).
	fmt.Printf("Agente de impresión ENSOULVE escuchando en http://127.0.0.1:%d (solo loopback)\n", cfg.Puerto)
	if cfg.Transporte == agente.TransporteUsb {
		nombre := cfg.ImpresoraUsb
		if nombre == "" {
			nombre = "(sin configurar)"
		}
		fmt.Printf("  Transporte: USB (spooler RAW) -> impresora \"%s\"\n", nombre)
	} else {
		fmt.Printf("  Transporte: red -> %s:%d\n", cfg.Impresora.IP, cfg.Impresora.Puerto)
	}
	fmt.Printf("  Orígenes permitidos: %s\n", strings.Join(cfg.OrigenesPermitidos, ", "))
	if cfg.Token == agente.TokenDeEjemplo {
		fmt.Println("  ! Estás usando el token de ejemplo. Cámbialo en config.json antes de producción.")
	}

	servidor := &http.Server{Handler: srv}
	if err := servidor.Serve(ln); err != nil {
		log.Fatalf("agente: %v", err)
	}
}
