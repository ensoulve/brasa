//go:build !windows

// Stubs de los subcomandos de servicio para sistemas no-Windows. El servicio de
// Windows (svc/mgr) solo existe en Windows — el objetivo del agente. Esto deja
// que el paquete compile en cualquier SO (para `go vet`/`go test` de la lógica
// portable); el servicio real solo se enlaza en el build de Windows.
package main

import "fmt"

func corriendoComoServicio() (bool, error) { return false, nil }

func correrComoServicio() error {
	return fmt.Errorf("el modo servicio solo existe en Windows")
}

func instalarServicio() error {
	return fmt.Errorf("instalar el servicio solo está soportado en Windows")
}

func desinstalarServicio() error {
	return fmt.Errorf("desinstalar el servicio solo está soportado en Windows")
}

func iniciarServicio() error {
	return fmt.Errorf("iniciar el servicio solo está soportado en Windows")
}

func detenerServicio() error {
	return fmt.Errorf("detener el servicio solo está soportado en Windows")
}
