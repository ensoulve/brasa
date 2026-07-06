//go:build windows

// Modo servicio de Windows y subcomandos de administración (install/uninstall/
// start/stop) usando golang.org/x/sys/windows/svc. El servicio corre el MISMO
// servidor HTTP que el modo consola (agente.Preparar); solo cambia el envoltorio
// que lo arranca/para bajo el Administrador de Servicios (SCM). El instalador de
// Inno Setup llama `agente.exe install` + `agente.exe start`.
package main

import (
	"context"
	"fmt"
	"net/http"
	"os"
	"time"

	"golang.org/x/sys/windows/svc"
	"golang.org/x/sys/windows/svc/eventlog"
	"golang.org/x/sys/windows/svc/mgr"

	"github.com/ensoulve/brasa/agente-go/internal/agente"
)

// corriendoComoServicio es true cuando al proceso lo lanzó el SCM (no una consola).
func corriendoComoServicio() (bool, error) {
	return svc.IsWindowsService()
}

type servicioAgente struct{}

// Execute es el bucle de vida del servicio: arranca el servidor, avisa "Running",
// y responde a Stop/Shutdown/Interrogate del SCM.
func (m *servicioAgente) Execute(args []string, r <-chan svc.ChangeRequest, changes chan<- svc.Status) (bool, uint32) {
	const aceptados = svc.AcceptStop | svc.AcceptShutdown
	changes <- svc.Status{State: svc.StartPending}

	elog, _ := eventlog.Open(nombreServicio)
	logInfo := func(formato string, a ...interface{}) {
		if elog != nil {
			_ = elog.Info(1, fmt.Sprintf(formato, a...))
		}
	}
	logErr := func(formato string, a ...interface{}) {
		if elog != nil {
			_ = elog.Error(1, fmt.Sprintf(formato, a...))
		}
	}
	if elog != nil {
		defer elog.Close()
	}

	arr, err := agente.Preparar()
	if err != nil {
		logErr("no se pudo arrancar el agente: %v", err)
		changes <- svc.Status{State: svc.Stopped}
		return false, 1
	}

	errServe := make(chan error, 1)
	go func() { errServe <- arr.Servidor.Serve(arr.Listener) }()
	logInfo("ENSOULVE Agente escuchando en 127.0.0.1:%d (transporte %s, config %s)",
		arr.Config.Puerto, arr.Config.Transporte, arr.RutaConfig)

	changes <- svc.Status{State: svc.Running, Accepts: aceptados}

loop:
	for {
		select {
		case c := <-r:
			switch c.Cmd {
			case svc.Interrogate:
				changes <- c.CurrentStatus
			case svc.Stop, svc.Shutdown:
				break loop
			default:
				logErr("comando de servicio inesperado: %d", c.Cmd)
			}
		case e := <-errServe:
			// El servidor terminó por su cuenta (error de red al abrir/servir).
			if e != nil && e != http.ErrServerClosed {
				logErr("el servidor terminó: %v", e)
			}
			break loop
		}
	}

	changes <- svc.Status{State: svc.StopPending}
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	_ = arr.Servidor.Shutdown(ctx)
	changes <- svc.Status{State: svc.Stopped}
	return false, 0
}

func correrComoServicio() error {
	return svc.Run(nombreServicio, &servicioAgente{})
}

func instalarServicio() error {
	exepath, err := os.Executable()
	if err != nil {
		return err
	}
	m, err := mgr.Connect()
	if err != nil {
		return fmt.Errorf("no se pudo conectar al Administrador de Servicios (¿lo ejecutaste como Administrador?): %w", err)
	}
	defer m.Disconnect()

	if s, err := m.OpenService(nombreServicio); err == nil {
		s.Close()
		return fmt.Errorf("el servicio %q ya está instalado", nombreServicio)
	}

	s, err := m.CreateService(nombreServicio, exepath, mgr.Config{
		DisplayName:  descripcionServicio,
		Description:  "Puente local de impresión ESC-POS de ENSOULVE (escucha solo en 127.0.0.1).",
		StartType:    mgr.StartAutomatic,
		ErrorControl: mgr.ErrorNormal,
	}, "run")
	if err != nil {
		return fmt.Errorf("no se pudo crear el servicio: %w", err)
	}
	defer s.Close()

	// Registrar la fuente del registro de eventos (best-effort: si ya existe o no
	// hay permisos, el servicio igual funciona, solo no escribe al Event Log).
	_ = eventlog.InstallAsEventCreate(nombreServicio, eventlog.Error|eventlog.Warning|eventlog.Info)
	return nil
}

func desinstalarServicio() error {
	m, err := mgr.Connect()
	if err != nil {
		return fmt.Errorf("no se pudo conectar al Administrador de Servicios (¿lo ejecutaste como Administrador?): %w", err)
	}
	defer m.Disconnect()

	s, err := m.OpenService(nombreServicio)
	if err != nil {
		return fmt.Errorf("el servicio %q no parece estar instalado: %w", nombreServicio, err)
	}
	defer s.Close()

	// Intento de parada previa (best-effort) para no borrar un servicio corriendo.
	if status, err := s.Control(svc.Stop); err == nil {
		esperarDetenido(s, status, 10*time.Second)
	}
	if err := s.Delete(); err != nil {
		return fmt.Errorf("no se pudo borrar el servicio: %w", err)
	}
	_ = eventlog.Remove(nombreServicio)
	return nil
}

func iniciarServicio() error {
	m, err := mgr.Connect()
	if err != nil {
		return fmt.Errorf("no se pudo conectar al Administrador de Servicios (¿lo ejecutaste como Administrador?): %w", err)
	}
	defer m.Disconnect()

	s, err := m.OpenService(nombreServicio)
	if err != nil {
		return fmt.Errorf("el servicio %q no está instalado: %w", nombreServicio, err)
	}
	defer s.Close()

	if err := s.Start("run"); err != nil {
		return fmt.Errorf("no se pudo iniciar el servicio: %w", err)
	}
	return nil
}

func detenerServicio() error {
	m, err := mgr.Connect()
	if err != nil {
		return fmt.Errorf("no se pudo conectar al Administrador de Servicios (¿lo ejecutaste como Administrador?): %w", err)
	}
	defer m.Disconnect()

	s, err := m.OpenService(nombreServicio)
	if err != nil {
		return fmt.Errorf("el servicio %q no está instalado: %w", nombreServicio, err)
	}
	defer s.Close()

	status, err := s.Control(svc.Stop)
	if err != nil {
		return fmt.Errorf("no se pudo detener el servicio: %w", err)
	}
	if !esperarDetenido(s, status, 15*time.Second) {
		return fmt.Errorf("tiempo de espera agotado deteniendo el servicio")
	}
	return nil
}

// esperarDetenido sondea el estado del servicio hasta que quede Stopped o venza
// el tiempo. Devuelve true si quedó detenido.
func esperarDetenido(s *mgr.Service, status svc.Status, timeout time.Duration) bool {
	deadline := time.Now().Add(timeout)
	for status.State != svc.Stopped {
		if time.Now().After(deadline) {
			return false
		}
		time.Sleep(300 * time.Millisecond)
		var err error
		status, err = s.Query()
		if err != nil {
			return false
		}
	}
	return true
}
