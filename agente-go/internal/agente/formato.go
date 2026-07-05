// Formato de dinero y fecha del ticket. Réplica del formato de la app
// (agente/src/formato.ts, que a su vez replica src/lib/catalogo/formato.ts y
// recibo-termico.tsx) para que el papel térmico y la pantalla digan lo mismo.
//
// Se verificó contra la salida REAL del agente Node (Intl.NumberFormat es-MX y
// Date.toLocaleString es-MX) para reproducir los mismos strings byte por byte:
//   - dinero:  centavos 5050 -> "$50.50" ; 123456 -> "$1,234.56"
//   - fecha:   ISO 2026-07-04T18:30:00Z (zona local -07) -> "04/07, 11:30 a.m."
package agente

import (
	"strconv"
	"strings"
	"time"
)

// formatearPeso convierte centavos a la cadena de moneda es-MX/MXN: signo "$",
// separador de miles ",", punto decimal y 2 decimales. Todo con enteros (sin
// float) para no introducir errores de redondeo.
func formatearPeso(centavos int64) string {
	negativo := centavos < 0
	if negativo {
		centavos = -centavos
	}
	entero := centavos / 100
	cents := centavos % 100

	var b strings.Builder
	if negativo {
		b.WriteByte('-')
	}
	b.WriteByte('$')
	b.WriteString(agruparMiles(entero))
	b.WriteByte('.')
	if cents < 10 {
		b.WriteByte('0')
	}
	b.WriteString(strconv.FormatInt(cents, 10))
	return b.String()
}

// agruparMiles inserta comas cada 3 dígitos desde la derecha. n >= 0.
func agruparMiles(n int64) string {
	s := strconv.FormatInt(n, 10)
	if len(s) <= 3 {
		return s
	}
	// Número de dígitos antes del primer grupo de 3.
	primero := len(s) % 3
	if primero == 0 {
		primero = 3
	}
	var b strings.Builder
	b.WriteString(s[:primero])
	for i := primero; i < len(s); i += 3 {
		b.WriteByte(',')
		b.WriteString(s[i : i+3])
	}
	return b.String()
}

// formatearFechaHora replica new Date(iso).toLocaleString("es-MX", { day,
// month, hour, minute }) -> "DD/MM, HH:MM a.m./p.m." (12 horas, zona local).
// `loc` es la zona a usar (en producción time.Local; en pruebas una zona fija
// para que la salida sea determinista). Si el ISO no parsea, devuelve el texto
// tal cual (no debería pasar: la app manda siempre un ISO válido).
func formatearFechaHora(iso string, loc *time.Location) string {
	t, err := time.Parse(time.RFC3339, iso)
	if err != nil {
		return iso
	}
	t = t.In(loc)

	h24 := t.Hour()
	ampm := "a.m."
	if h24 >= 12 {
		ampm = "p.m."
	}
	h12 := h24 % 12
	if h12 == 0 {
		h12 = 12
	}

	var b strings.Builder
	dosDigitos(&b, t.Day())
	b.WriteByte('/')
	dosDigitos(&b, int(t.Month()))
	b.WriteString(", ")
	dosDigitos(&b, h12)
	b.WriteByte(':')
	dosDigitos(&b, t.Minute())
	b.WriteByte(' ')
	b.WriteString(ampm)
	return b.String()
}

func dosDigitos(b *strings.Builder, n int) {
	if n < 10 {
		b.WriteByte('0')
	}
	b.WriteString(strconv.Itoa(n))
}
