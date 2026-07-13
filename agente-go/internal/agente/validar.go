// Validación estructural del payload que llega por HTTP. Aunque CORS + token ya
// restringen quién puede llamar, NO confiamos en la forma del cuerpo: mismo
// principio que crear_venta() en la base ("nunca confíes en lo que manda el
// cliente"). Si algo no cuadra, se devuelve un error con mensaje claro que el
// servidor traduce a 400. Réplica de agente/src/validar.ts.
//
// Se decodifica el JSON con json.Number (decoder.UseNumber) para poder exigir
// enteros de verdad: en JSON "1850" y "1850.0" son ambos number en JS, pero
// aquí queremos rechazar montos no enteros de centavos, igual que Number.isInteger.
package agente

import (
	"bytes"
	"encoding/json"
	"fmt"
	"math"
)

var areasValidas = map[string]AreaImpresion{
	"ticket": AreaTicket,
	"cocina": AreaCocina,
	"barra":  AreaBarra,
}

var formasValidas = map[string]FormaPago{
	"efectivo":      FormaEfectivo,
	"tarjeta":       FormaTarjeta,
	"transferencia": FormaTransferencia,
}

// parsearYValidar decodifica el JSON crudo y valida su forma. Un error aquí es
// un 400 (JSON malformado o ticket inválido).
func parsearYValidar(crudo []byte) (TicketVenta, error) {
	dec := json.NewDecoder(bytes.NewReader(crudo))
	dec.UseNumber()
	var raw interface{}
	if err := dec.Decode(&raw); err != nil {
		return TicketVenta{}, fmt.Errorf("JSON inválido: %w", err)
	}
	return validarTicket(raw)
}

func esObjeto(v interface{}) (map[string]interface{}, bool) {
	m, ok := v.(map[string]interface{})
	return m, ok
}

// exigeEntero replica exigeEntero: number finito y entero (centavos).
func exigeEntero(v interface{}, campo string) (int64, error) {
	n, ok := v.(json.Number)
	if !ok {
		return 0, fmt.Errorf("Campo %q debe ser un entero (centavos).", campo)
	}
	f, err := n.Float64()
	if err != nil || math.IsInf(f, 0) || math.IsNaN(f) || f != math.Trunc(f) {
		return 0, fmt.Errorf("Campo %q debe ser un entero (centavos).", campo)
	}
	i, err := n.Int64()
	if err != nil {
		return 0, fmt.Errorf("Campo %q debe ser un entero (centavos).", campo)
	}
	return i, nil
}

func exigeTexto(v interface{}, campo string) (string, error) {
	s, ok := v.(string)
	if !ok || len(s) == 0 {
		return "", fmt.Errorf("Campo %q debe ser texto no vacío.", campo)
	}
	return s, nil
}

func exigeNumeroPositivo(v interface{}, campo string) (float64, error) {
	n, ok := v.(json.Number)
	if !ok {
		return 0, fmt.Errorf("%s debe ser > 0.", campo)
	}
	f, err := n.Float64()
	if err != nil || !(f > 0) {
		return 0, fmt.Errorf("%s debe ser > 0.", campo)
	}
	return f, nil
}

func validarLinea(v interface{}, i int) (LineaTicket, error) {
	m, ok := esObjeto(v)
	if !ok {
		return LineaTicket{}, fmt.Errorf("Línea %d inválida.", i)
	}
	nombre, err := exigeTexto(m["nombre"], fmt.Sprintf("lineas[%d].nombre", i))
	if err != nil {
		return LineaTicket{}, err
	}
	cantidad, err := exigeNumeroPositivo(m["cantidad"], fmt.Sprintf("lineas[%d].cantidad", i))
	if err != nil {
		return LineaTicket{}, err
	}
	precio, err := exigeEntero(m["precioUnitario"], fmt.Sprintf("lineas[%d].precioUnitario", i))
	if err != nil {
		return LineaTicket{}, err
	}
	importe, err := exigeEntero(m["importe"], fmt.Sprintf("lineas[%d].importe", i))
	if err != nil {
		return LineaTicket{}, err
	}
	vendidoPor, _ := m["vendidoPor"].(string)
	// Nivel de precio (Sprint 9A): OPCIONAL. Ausente/null = línea normal (nil).
	// Presente = texto no vacío con el nombre del nivel (se imprime como etiqueta).
	var nivel *string
	if m["nivel"] != nil {
		if s, ok := m["nivel"].(string); ok && len(s) > 0 {
			nivel = &s
		}
	}
	return LineaTicket{Nombre: nombre, Cantidad: cantidad, PrecioUnitario: precio, Importe: importe, VendidoPor: vendidoPor, Nivel: nivel}, nil
}

func validarPago(v interface{}, i int) (PagoTicket, error) {
	m, ok := esObjeto(v)
	if !ok {
		return PagoTicket{}, fmt.Errorf("Pago %d inválido.", i)
	}
	formaStr, _ := m["forma"].(string)
	forma, ok := formasValidas[formaStr]
	if !ok {
		return PagoTicket{}, fmt.Errorf("pagos[%d].forma inválida.", i)
	}
	monto, err := exigeEntero(m["monto"], fmt.Sprintf("pagos[%d].monto", i))
	if err != nil {
		return PagoTicket{}, err
	}
	recibido, err := opcionalEntero(m["recibido"], fmt.Sprintf("pagos[%d].recibido", i))
	if err != nil {
		return PagoTicket{}, err
	}
	cambio, err := opcionalEntero(m["cambio"], fmt.Sprintf("pagos[%d].cambio", i))
	if err != nil {
		return PagoTicket{}, err
	}
	return PagoTicket{Forma: forma, Monto: monto, Recibido: recibido, Cambio: cambio}, nil
}

// opcionalEntero: null/ausente -> nil; presente -> entero (o error). Replica
// `v == null ? null : exigeEntero(...)`.
func opcionalEntero(v interface{}, campo string) (*int64, error) {
	if v == nil {
		return nil, nil
	}
	i, err := exigeEntero(v, campo)
	if err != nil {
		return nil, err
	}
	return &i, nil
}

func validarTicket(cuerpo interface{}) (TicketVenta, error) {
	m, ok := esObjeto(cuerpo)
	if !ok {
		return TicketVenta{}, fmt.Errorf("El cuerpo debe ser un objeto TicketVenta.")
	}

	areaStr, _ := m["area"].(string)
	area, ok := areasValidas[areaStr]
	if !ok {
		return TicketVenta{}, fmt.Errorf("Campo \"area\" inválido (esperado: ticket | cocina | barra).")
	}

	lineasRaw, ok := m["lineas"].([]interface{})
	if !ok || len(lineasRaw) == 0 {
		return TicketVenta{}, fmt.Errorf("Campo \"lineas\" debe ser un arreglo no vacío.")
	}
	pagosRaw, ok := m["pagos"].([]interface{})
	if !ok || len(pagosRaw) == 0 {
		return TicketVenta{}, fmt.Errorf("Campo \"pagos\" debe ser un arreglo no vacío.")
	}

	negocio, err := exigeTexto(m["negocio"], "negocio")
	if err != nil {
		return TicketVenta{}, err
	}
	folio, err := exigeTexto(m["folio"], "folio")
	if err != nil {
		return TicketVenta{}, err
	}
	fecha, err := exigeTexto(m["fecha"], "fecha")
	if err != nil {
		return TicketVenta{}, err
	}

	var cajero *string
	if m["cajero"] != nil {
		c, err := exigeTexto(m["cajero"], "cajero")
		if err != nil {
			return TicketVenta{}, err
		}
		cajero = &c
	}

	lineas := make([]LineaTicket, 0, len(lineasRaw))
	for i, lv := range lineasRaw {
		l, err := validarLinea(lv, i)
		if err != nil {
			return TicketVenta{}, err
		}
		lineas = append(lineas, l)
	}

	subtotal, err := exigeEntero(m["subtotal"], "subtotal")
	if err != nil {
		return TicketVenta{}, err
	}
	total, err := exigeEntero(m["total"], "total")
	if err != nil {
		return TicketVenta{}, err
	}

	pagos := make([]PagoTicket, 0, len(pagosRaw))
	for i, pv := range pagosRaw {
		p, err := validarPago(pv, i)
		if err != nil {
			return TicketVenta{}, err
		}
		pagos = append(pagos, p)
	}

	abrir, ok := m["abrirCajon"].(bool)
	if !ok {
		return TicketVenta{}, fmt.Errorf("Campo \"abrirCajon\" debe ser booleano.")
	}

	// Crédito (Sprint 7): campos OPCIONALES. Ausentes = venta normal (aCredito
	// false, punteros nil). No se exigen para no romper tickets normales ni los
	// golden.
	aCredito, _ := m["aCredito"].(bool)
	var clienteNombre *string
	if m["clienteNombre"] != nil {
		if s, ok := m["clienteNombre"].(string); ok && len(s) > 0 {
			clienteNombre = &s
		}
	}
	saldoNuevo, err := opcionalEntero(m["saldoNuevo"], "saldoNuevo")
	if err != nil {
		return TicketVenta{}, err
	}

	// Reimpresión (Sprint 10C): OPCIONAL. Ausente = venta normal (false); no se
	// exige, para no romper tickets normales ni los golden.
	reimpresion, _ := m["reimpresion"].(bool)

	return TicketVenta{
		Area:          area,
		Negocio:       negocio,
		Folio:         folio,
		Fecha:         fecha,
		Cajero:        cajero,
		Lineas:        lineas,
		Subtotal:      subtotal,
		Total:         total,
		Pagos:         pagos,
		AbrirCajon:    abrir,
		ACredito:      aCredito,
		ClienteNombre: clienteNombre,
		SaldoNuevo:    saldoNuevo,
		Reimpresion:   reimpresion,
	}, nil
}
