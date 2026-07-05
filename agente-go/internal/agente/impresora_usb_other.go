//go:build !windows

// Stub del transporte USB para sistemas no-Windows. El spooler RAW por winspool
// solo existe en Windows (el objetivo del agente); aquí devuelve un error claro,
// igual que el guard esWindows() del agente Node. Permite compilar y testear la
// lógica de ruteo (con transportes stub) en cualquier SO, mientras que el USB
// real solo se enlaza en el build de Windows (impresora_usb_windows.go).
package agente

import "fmt"

func enviarPorUsb(datos []byte, nombreImpresora string) error {
	return fmt.Errorf("El transporte USB (spooler RAW) solo está soportado en Windows.")
}

func listarImpresorasInstaladas() ([]string, error) {
	return nil, fmt.Errorf("Listar impresoras instaladas solo está soportado en Windows.")
}
