module github.com/ensoulve/brasa/agente-go

// Go 1.20 es la última versión del toolchain con soporte Windows 7 (la PC de la
// tienda del piloto). CGO desactivado -> binario estático puro, sin dependencias
// de runtime (ni Node ni .NET). Ver docs/03-tecnico/Arquitectura_de_Impresion.md §7.
//
// SIN dependencias externas a propósito: todo es stdlib (net/http para el
// servidor loopback, net para el transporte de red, syscall para el spooler RAW
// de Windows por winspool). Así no hay go.sum que resolver por red ni módulos que
// vendorizar — `go build` reproducible y offline, un solo .exe de "copiar y correr".
go 1.20
