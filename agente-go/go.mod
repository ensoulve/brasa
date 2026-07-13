module github.com/ensoulve/brasa/agente-go

// Go 1.20 es la última versión del toolchain con soporte Windows 7 (la PC de la
// tienda del piloto). CGO desactivado -> binario estático puro, sin dependencias
// de RUNTIME (ni Node ni .NET): el .exe final es de "copiar y correr". Ver
// docs/03-tecnico/Arquitectura_de_Impresion.md §7.
//
// Única dependencia de BUILD: golang.org/x/sys/windows/svc (+ svc/mgr, svc/eventlog)
// para correr como servicio de Windows nativo. Es un módulo oficial de Go, pineado
// a v0.15.0 (go directive 1.18 → compatible con el toolchain 1.20) y resuelto por
// checksum (go.sum) → build reproducible. El resto es stdlib: net/http (servidor
// loopback), net (transporte de red), syscall (spooler RAW de Windows por winspool).
go 1.20

require (
	aead.dev/minisign v0.2.0
	github.com/minio/selfupdate v0.6.0
	golang.org/x/sys v0.15.0
)

require golang.org/x/crypto v0.0.0-20211209193657-4570a0811e8b // indirect
