// Punto de entrada del agente de impresión ENSOULVE (Go).
//
// Modos de ejecución:
//   - Sin subcomando (doble-clic / dev): detecta con svc.IsWindowsService().
//     Si lo lanzó el Administrador de Servicios de Windows -> corre como SERVICIO;
//     si no -> corre en CONSOLA (banner + Ctrl+C), como el paso 5a.
//   - Subcomandos para el instalador / administración:
//       agente.exe install     registra el servicio (auto-arranque)
//       agente.exe uninstall    detiene y elimina el servicio
//       agente.exe start        inicia el servicio
//       agente.exe stop         detiene el servicio
//       agente.exe run          corre en el contexto actual (lo usa el SCM)
//
// En cualquier caso escucha SOLO en loopback (127.0.0.1) — nunca en la IP de la
// LAN (Arquitectura_de_Impresion.md §3.5). Contrato HTTP idéntico entre consola y
// servicio (mismo código de arranque, ver internal/agente/arranque.go).
package main

import (
	"fmt"
	"log"
	"os"
	"strings"

	"github.com/ensoulve/brasa/agente-go/internal/agente"
)

const (
	nombreServicio      = "ENSOULVEAgente"
	descripcionServicio = "ENSOULVE Agente de Impresión"
)

func main() {
	if len(os.Args) > 1 {
		switch strings.ToLower(os.Args[1]) {
		case "install", "instalar":
			terminarSi("instalar servicio", instalarServicio())
		case "uninstall", "remove", "desinstalar":
			terminarSi("desinstalar servicio", desinstalarServicio())
		case "start", "iniciar":
			terminarSi("iniciar servicio", iniciarServicio())
		case "stop", "detener":
			terminarSi("detener servicio", detenerServicio())
		case "desemparejar", "unpair":
			desemparejar()
		case "run", "correr":
			arrancar()
		case "help", "-h", "--help", "/?":
			imprimirUso(os.Stdout)
		default:
			fmt.Fprintf(os.Stderr, "Subcomando desconocido: %s\n\n", os.Args[1])
			imprimirUso(os.Stderr)
			os.Exit(2)
		}
		return
	}
	// Sin subcomando: detecta servicio vs consola.
	arrancar()
}

// arrancar decide entre modo servicio (lo lanzó el SCM) y modo consola (dev).
func arrancar() {
	esServicio, err := corriendoComoServicio()
	if err != nil {
		log.Fatalf("agente: no se pudo determinar el contexto de ejecución: %v", err)
	}
	if esServicio {
		if err := correrComoServicio(); err != nil {
			log.Fatalf("agente (servicio): %v", err)
		}
		return
	}
	correrEnConsola()
}

// correrEnConsola arma el servidor y bloquea sirviendo (modo dev/portable).
func correrEnConsola() {
	arr, err := agente.Preparar()
	if err != nil {
		log.Fatalf("agente: %v", err)
	}

	fmt.Printf("Agente de impresión ENSOULVE escuchando en http://127.0.0.1:%d (solo loopback)\n", arr.Config.Puerto)
	if arr.Config.Transporte == agente.TransporteUsb {
		nombre := arr.Config.ImpresoraUsb
		if nombre == "" {
			nombre = "(sin configurar)"
		}
		fmt.Printf("  Transporte: USB (spooler RAW) -> impresora \"%s\"\n", nombre)
	} else {
		fmt.Printf("  Transporte: red -> %s:%d\n", arr.Config.Impresora.IP, arr.Config.Impresora.Puerto)
	}
	fmt.Printf("  Orígenes permitidos: %s\n", strings.Join(arr.Config.OrigenesPermitidos, ", "))
	fmt.Printf("  Config: %s\n", arr.RutaConfig)
	if arr.Config.Token == "" {
		fmt.Println("  ! Sin emparejar todavía: conéctalo desde la app (Configuración → Conectar impresora).")
	} else if arr.Config.Token == agente.TokenDeEjemplo {
		fmt.Println("  ! Estás usando el token de ejemplo. Empareja desde la app o cámbialo en config.json.")
	}

	// Auto-actualización también en modo consola/portable: al aplicar una versión
	// nueva, avisa y sale. En consola no hay SCM que relance, así que el reinicio
	// es manual (o lo hace el envoltorio que lanzó el .exe); en servicio el SCM
	// lo relanza solo (ver service_windows.go).
	agente.IniciarActualizador(
		func() {
			fmt.Println("\nagente: se aplicó una actualización. Reinicia el agente para tomar la versión nueva.")
			os.Exit(0)
		},
		func(formato string, a ...interface{}) { fmt.Printf(formato+"\n", a...) },
	)

	if err := arr.Servidor.Serve(arr.Listener); err != nil {
		log.Fatalf("agente: %v", err)
	}
}

// desemparejar borra el token para volver a conectar desde la app (cuando el
// navegador perdió el suyo). Solo se puede hacer frente a esta computadora: es
// lo que impide que una página cualquiera le cambie el token al agente
// (auditoría 9-dic-2026, M8). Si corre como servicio, lo reinicia para que
// tome el cambio.
func desemparejar() {
	ruta, err := agente.Desemparejar("")
	if err != nil {
		fmt.Fprintf(os.Stderr, "agente: no se pudo desemparejar (%s): %v\n", ruta, err)
		os.Exit(1)
	}
	fmt.Printf("agente: token borrado en %s\n", ruta)
	if errDet := detenerServicio(); errDet == nil {
		if errIni := iniciarServicio(); errIni != nil {
			fmt.Fprintf(os.Stderr, "agente: el servicio se detuvo pero no volvió a arrancar: %v\n  Corre: agente.exe start\n", errIni)
			os.Exit(1)
		}
		fmt.Println("agente: servicio reiniciado.")
	} else {
		fmt.Println("agente: si el agente está corriendo, reinícialo para que tome el cambio.")
	}
	fmt.Println("Ahora conéctalo desde la app: Configuración → Conectar impresora.")
}

func terminarSi(accion string, err error) {
	if err != nil {
		fmt.Fprintf(os.Stderr, "agente: %s: %v\n", accion, err)
		os.Exit(1)
	}
	fmt.Printf("agente: %s: OK\n", accion)
}

func imprimirUso(w *os.File) {
	fmt.Fprint(w, `Agente de impresión ENSOULVE

Uso:
  agente.exe                 corre (servicio si lo lanzó Windows, consola si no)
  agente.exe run             igual que arriba (lo usa el Administrador de Servicios)
  agente.exe install         registra el servicio de Windows (auto-arranque)  [requiere Administrador]
  agente.exe uninstall       detiene y elimina el servicio                    [requiere Administrador]
  agente.exe start           inicia el servicio                               [requiere Administrador]
  agente.exe stop            detiene el servicio                              [requiere Administrador]
  agente.exe desemparejar    borra el token para volver a conectar desde la app [requiere Administrador]
  agente.exe help            muestra esta ayuda

Config: %ProgramData%\ENSOULVE\agente\config.json (servicio) o config.json junto al .exe (portable).
`)
}
