// Contrato del ticket — la forma que el agente recibe por HTTP y valida.
//
// Es el mismo TicketVenta que arma la app en src/lib/impresion/ticket.ts (tipo
// TypeScript), portado a Go. La app manda el payload como JSON por POST
// /imprimir; el agente NO confía en su forma y lo valida (ver validar.go) antes
// de construir uno de estos structs. Los enteros son CENTAVOS (igual que en la
// app). Los punteros (*string / *int64) modelan los campos que pueden venir
// null en el JSON (cajero, recibido, cambio).
//
// Si algún día cambia la forma del ticket en la app, hay que reflejarlo aquí y
// en validar.go — igual que en el agente Node el tipo se importaba de la app.
package agente

// "ticket" = mostrador (Comercio, hoy). "cocina"/"barra" quedan reservadas para
// el ruteo por área del vertical Restaurante (Arquitectura_de_Impresion.md §3.6);
// el campo existe desde ahora para no rehacer el payload entonces.
type AreaImpresion string

const (
	AreaTicket AreaImpresion = "ticket"
	AreaCocina AreaImpresion = "cocina"
	AreaBarra  AreaImpresion = "barra"
)

// Forma de pago. Refleja el enum FormaPago de la app.
type FormaPago string

const (
	FormaEfectivo      FormaPago = "efectivo"
	FormaTarjeta       FormaPago = "tarjeta"
	FormaTransferencia FormaPago = "transferencia"
)

type LineaTicket struct {
	Nombre         string
	Cantidad       float64 // number en la app (permite fracciones: 0.5 kg, etc.)
	PrecioUnitario int64   // centavos
	Importe        int64   // centavos
	VendidoPor     string  // "unidad" o "peso"
	// Nivel de precio aplicado (Sprint 9A). OPCIONAL (nil = precio normal): la
	// app solo lo manda en líneas de mayoreo, así que una venta normal sale
	// byte-idéntica (los golden no cambian, igual que el bloque de crédito).
	Nivel *string
}

type PagoTicket struct {
	Forma    FormaPago
	Monto    int64  // centavos
	Recibido *int64 // centavos; solo forma "efectivo" (nil = no aplica)
	Cambio   *int64 // centavos; solo forma "efectivo" (nil = no aplica)
}

type TicketVenta struct {
	Area       AreaImpresion
	Negocio    string
	Folio      string
	Fecha      string  // ISO — se formatea al renderizar (formato.go), no aquí
	Cajero     *string // nil si no se conoce
	Lineas     []LineaTicket
	Subtotal   int64 // centavos
	Total      int64 // centavos
	Pagos      []PagoTicket
	AbrirCajon bool // el render lo lee para decidir si pulsa el cajón
	// Crédito (Sprint 7) — OPCIONALES: una venta normal los omite (aCredito
	// ausente = false), así el ticket sale byte-idéntico y los golden no cambian.
	ACredito      bool
	ClienteNombre *string // nil si no aplica
	SaldoNuevo    *int64  // centavos; saldo del cliente tras la venta (nil si no aplica)
	// Reimpresión (Sprint 10C) — OPCIONAL: ausente/false en toda venta recién
	// cobrada (los golden no cambian). true solo cuando la app reimprime una copia
	// desde /ventas → el encabezado sale marcado "REIMPRESIÓN".
	Reimpresion bool
}
