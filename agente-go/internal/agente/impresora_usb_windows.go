//go:build windows

// Transporte agente -> impresora por USB (impresora instalada de Windows, en
// modo RAW). Ver Arquitectura_de_Impresion.md §3.3: no peleamos con drivers de
// USB por marca — si la impresora tiene driver en esa PC, le mandamos el ESC-POS
// crudo por el spooler, y el driver NO lo re-renderiza.
//
// Réplica de agente/src/impresora-usb.ts, PERO nativo: el agente Node lanzaba
// powershell.exe con un P/Invoke a winspool.drv (OpenPrinter -> StartDocPrinter
// datatype "RAW" -> WritePrinter -> ...). Aquí en Go llamamos winspool.drv
// DIRECTO por syscall (sin lanzar PowerShell, sin base64, sin proceso hijo):
// mismo mecanismo del SO, más rápido y sin dependencias. Solo stdlib (syscall):
// nada de cgo ni módulos externos -> el .exe queda estático y "de copiar y correr".
//
// El listado de impresoras usa EnumPrinters (el equivalente nativo al
// Get-CimInstance Win32_Printer del agente Node).
package agente

import (
	"fmt"
	"syscall"
	"unsafe"
)

var (
	winspool = syscall.NewLazyDLL("winspool.drv")

	procOpenPrinterW     = winspool.NewProc("OpenPrinterW")
	procClosePrinter     = winspool.NewProc("ClosePrinter")
	procStartDocPrinterW = winspool.NewProc("StartDocPrinterW")
	procEndDocPrinter    = winspool.NewProc("EndDocPrinter")
	procStartPagePrinter = winspool.NewProc("StartPagePrinter")
	procEndPagePrinter   = winspool.NewProc("EndPagePrinter")
	procWritePrinter     = winspool.NewProc("WritePrinter")
	procEnumPrintersW    = winspool.NewProc("EnumPrintersW")
)

// DOC_INFO_1W: pDocName / pOutputFile / pDatatype. Datatype "RAW" es lo que
// garantiza que los bytes ESC-POS lleguen VERBATIM, sin re-render del driver.
type docInfo1 struct {
	pDocName    *uint16
	pOutputFile *uint16
	pDatatype   *uint16
}

// PRINTER_INFO_4W para EnumPrinters (nivel 4, el más ligero para enumerar).
type printerInfo4 struct {
	pPrinterName *uint16
	pServerName  *uint16
	attributes   uint32
}

const (
	printerEnumLocal       = 0x00000002
	printerEnumConnections = 0x00000004
)

// enviarPorUsb manda los bytes ESC-POS a una impresora instalada de Windows POR
// NOMBRE, en modo RAW. Vuelve cuando el trabajo se encoló en el spooler; error
// claro si el nombre no existe o el spooler falla (el servidor lo traduce a 502).
func enviarPorUsb(datos []byte, nombreImpresora string) error {
	if nombreImpresora == "" {
		return fmt.Errorf("Falta el nombre de la impresora USB (config.impresoraUsb).")
	}
	if len(datos) == 0 {
		return nil // nada que imprimir (un ticket real nunca es vacío)
	}

	nombrePtr, err := syscall.UTF16PtrFromString(nombreImpresora)
	if err != nil {
		return fmt.Errorf("Nombre de impresora inválido: %w", err)
	}

	var h syscall.Handle
	r, _, e := procOpenPrinterW.Call(
		uintptr(unsafe.Pointer(nombrePtr)),
		uintptr(unsafe.Pointer(&h)),
		0,
	)
	if r == 0 {
		return fmt.Errorf("No se pudo abrir la impresora '%s' (revisa el nombre y que esté instalada): %v", nombreImpresora, e)
	}
	defer procClosePrinter.Call(uintptr(h))

	docName, _ := syscall.UTF16PtrFromString("ENSOULVE Ticket")
	dataType, _ := syscall.UTF16PtrFromString("RAW")
	di := docInfo1{pDocName: docName, pDatatype: dataType}

	r, _, e = procStartDocPrinterW.Call(uintptr(h), 1, uintptr(unsafe.Pointer(&di)))
	if r == 0 {
		return fmt.Errorf("StartDocPrinter falló: %v", e)
	}
	defer procEndDocPrinter.Call(uintptr(h))

	r, _, e = procStartPagePrinter.Call(uintptr(h))
	if r == 0 {
		return fmt.Errorf("StartPagePrinter falló: %v", e)
	}
	defer procEndPagePrinter.Call(uintptr(h))

	var escritos uint32
	r, _, e = procWritePrinter.Call(
		uintptr(h),
		uintptr(unsafe.Pointer(&datos[0])),
		uintptr(len(datos)),
		uintptr(unsafe.Pointer(&escritos)),
	)
	if r == 0 {
		return fmt.Errorf("WritePrinter falló: %v", e)
	}
	if int(escritos) != len(datos) {
		return fmt.Errorf("Solo se escribieron %d de %d bytes.", escritos, len(datos))
	}
	return nil
}

// listarImpresorasInstaladas devuelve los nombres de las impresoras instaladas
// (locales + conexiones), para que el setup muestre de dónde elegir la USB.
func listarImpresorasInstaladas() ([]string, error) {
	flags := uintptr(printerEnumLocal | printerEnumConnections)
	level := uintptr(4)

	var necesarios, devueltos uint32
	// Primera llamada: descubrir cuántos bytes hacen falta (falla con buffer 0).
	procEnumPrintersW.Call(
		flags, 0, level, 0, 0,
		uintptr(unsafe.Pointer(&necesarios)),
		uintptr(unsafe.Pointer(&devueltos)),
	)
	if necesarios == 0 {
		return []string{}, nil // sin impresoras instaladas
	}

	buf := make([]byte, necesarios)
	r, _, e := procEnumPrintersW.Call(
		flags, 0, level,
		uintptr(unsafe.Pointer(&buf[0])),
		uintptr(necesarios),
		uintptr(unsafe.Pointer(&necesarios)),
		uintptr(unsafe.Pointer(&devueltos)),
	)
	if r == 0 {
		// El prefijo "No se pudieron listar las impresoras:" lo pone el servidor
		// (como en el agente Node), para no duplicarlo.
		return nil, fmt.Errorf("EnumPrinters falló: %v", e)
	}

	tam := unsafe.Sizeof(printerInfo4{})
	nombres := make([]string, 0, devueltos)
	base := unsafe.Pointer(&buf[0])
	for i := uintptr(0); i < uintptr(devueltos); i++ {
		info := (*printerInfo4)(unsafe.Pointer(uintptr(base) + i*tam))
		nombres = append(nombres, utf16PtrToString(info.pPrinterName))
	}
	return nombres, nil
}

// utf16PtrToString lee una cadena UTF-16 terminada en NUL a la que apunta p.
func utf16PtrToString(p *uint16) string {
	if p == nil {
		return ""
	}
	n := 0
	for ptr := unsafe.Pointer(p); *(*uint16)(ptr) != 0; ptr = unsafe.Pointer(uintptr(ptr) + 2) {
		n++
	}
	return syscall.UTF16ToString(unsafe.Slice(p, n))
}
