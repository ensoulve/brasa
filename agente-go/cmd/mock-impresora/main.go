// Impresora de RED simulada para probar el agente SIN hardware. Levanta un
// servidor TCP en loopback que acepta la conexión del agente, acumula los bytes
// ESC-POS que recibe y los imprime en consola. Equivale a `npm run mock-impresora`
// del agente Node (test/mock-impresora.ts).
//
// Uso: correr este binario (o `go run ./cmd/mock-impresora`), apuntar la config
// del agente a su puerto (transporte=red, impresora.ip=127.0.0.1, puerto=9100) y
// mandar un POST /imprimir; el mock imprime el ticket recibido.
package main

import (
	"fmt"
	"io"
	"net"
	"os"
	"strconv"
)

func main() {
	puerto := 9100
	if v := os.Getenv("MOCK_PUERTO"); v != "" {
		if n, err := strconv.Atoi(v); err == nil {
			puerto = n
		}
	}

	direccion := net.JoinHostPort("127.0.0.1", strconv.Itoa(puerto))
	ln, err := net.Listen("tcp", direccion)
	if err != nil {
		fmt.Fprintf(os.Stderr, "mock-impresora: no se pudo escuchar en %s: %v\n", direccion, err)
		os.Exit(1)
	}
	fmt.Printf("Mock de impresora escuchando en %s (TCP RAW / :9100 simulado)\n", direccion)
	fmt.Println("Esperando trabajos de impresión… (Ctrl+C para salir)")

	for {
		conn, err := ln.Accept()
		if err != nil {
			continue
		}
		go manejarConexion(conn)
	}
}

func manejarConexion(conn net.Conn) {
	defer conn.Close()
	datos, _ := io.ReadAll(conn)
	fmt.Printf("\n--- Trabajo recibido (%d bytes ESC-POS) ---\n", len(datos))
	fmt.Println(textoLegible(datos))
	fmt.Println("--- fin ---")
}

// textoLegible reemplaza los bytes de control (< 0x20) por '.' para inspección.
func textoLegible(datos []byte) string {
	out := make([]byte, len(datos))
	for i, b := range datos {
		if b < 0x20 {
			out[i] = '.'
		} else {
			out[i] = b
		}
	}
	return string(out)
}
