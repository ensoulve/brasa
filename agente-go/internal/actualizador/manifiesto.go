// Package actualizador implementa la auto-actualización del agente (Sprint 11B):
// consulta un MANIFIESTO de versión en una URL estable, y si hay una versión más
// nueva, descarga el .exe, verifica su integridad (sha256) y autenticidad (firma
// minisign), y se reemplaza a sí mismo con github.com/minio/selfupdate (rename +
// rollback). Todo lo de este archivo (parseo + validación del manifiesto) es
// lógica pura, probable sin VM ni red.
//
// Ver docs/06-entrega/Sprint_11_Agente_Sin_Friccion.md §4.
package actualizador

import (
	"encoding/hex"
	"encoding/json"
	"fmt"
	"strings"
)

// BinarioManifiesto describe UN binario (por arquitectura) que el agente puede
// descargar. El sha256 y la URL van POR ARQUITECTURA porque el .exe de amd64 y
// el de 386 son archivos distintos con hashes distintos — por eso el manifiesto
// no puede tener un solo sha256 global (corrección al boceto del plan §4.1).
type BinarioManifiesto struct {
	// URL de descarga del .exe. Debe ser https y del host permitido (ver Config).
	URL string `json:"url"`
	// SHA256 en hex (64 chars) del .exe. selfupdate lo re-verifica al aplicar.
	SHA256 string `json:"sha256"`
	// Firma minisign del .exe (texto del formato minisign). Opcional: si está,
	// se exige y se verifica contra la llave pública embebida; si el manifiesto
	// no la trae y el agente exige firma, la actualización se rechaza.
	Firma string `json:"firma,omitempty"`
}

// Manifiesto es el JSON que el agente consulta para saber "¿qué versión toca?".
// Se sirve desde una URL estable (la app: public/descargas/agente-manifest.json).
type Manifiesto struct {
	// Version es la versión de agente que este manifiesto ofrece. Se compara con
	// VersionAgente actual: si es mayor, hay actualización. Mismo espacio de
	// numeración que la versión de capacidades que reporta /salud.
	Version int `json:"version"`
	// MinSoportado es la versión mínima que el servidor aún acepta. Informativo
	// para el agente (la decisión de actualizar es Version > actual); lo usa la
	// app para decidir si un agente viejo debe forzarse a actualizar.
	MinSoportado int `json:"min_soportado"`
	// Notas es un texto corto opcional (changelog de una línea).
	Notas string `json:"notas,omitempty"`
	// Binarios mapea GOARCH ("amd64", "386") -> su binario. Debe traer al menos
	// la arquitectura del agente que consulta.
	Binarios map[string]BinarioManifiesto `json:"binarios"`
}

// ParsearManifiesto decodifica y VALIDA el JSON del manifiesto. `permitirInseguro`
// solo lo relaja el transporte (acepta http además de https en las URLs) para
// pruebas de VM contra un servidor local; producción lo deja en false.
func ParsearManifiesto(datos []byte, permitirInseguro bool) (Manifiesto, error) {
	var m Manifiesto
	if err := json.Unmarshal(datos, &m); err != nil {
		return Manifiesto{}, fmt.Errorf("manifiesto: JSON inválido: %w", err)
	}
	if err := m.Validar(permitirInseguro); err != nil {
		return Manifiesto{}, err
	}
	return m, nil
}

// Validar comprueba que el manifiesto tenga sentido antes de confiar en él. En
// producción exige https en toda URL; con permitirInseguro=true (solo pruebas)
// acepta también http — la firma se sigue exigiendo, así que no abre un hueco real.
func (m Manifiesto) Validar(permitirInseguro bool) error {
	if m.Version <= 0 {
		return fmt.Errorf("manifiesto: version debe ser > 0, es %d", m.Version)
	}
	if m.MinSoportado < 0 {
		return fmt.Errorf("manifiesto: min_soportado no puede ser negativo, es %d", m.MinSoportado)
	}
	if len(m.Binarios) == 0 {
		return fmt.Errorf("manifiesto: no trae ningún binario")
	}
	for arch, b := range m.Binarios {
		if !urlAceptada(b.URL, permitirInseguro) {
			return fmt.Errorf("manifiesto: binario %q: la URL debe ser https, es %q", arch, b.URL)
		}
		if err := validarHexSHA256(b.SHA256); err != nil {
			return fmt.Errorf("manifiesto: binario %q: %w", arch, err)
		}
	}
	return nil
}

// urlAceptada: https siempre; http solo en modo inseguro (pruebas de VM).
func urlAceptada(u string, permitirInseguro bool) bool {
	if strings.HasPrefix(u, "https://") {
		return true
	}
	return permitirInseguro && strings.HasPrefix(u, "http://")
}

// BinarioPara devuelve el binario de una arquitectura ("amd64"/"386"), o false
// si el manifiesto no la incluye.
func (m Manifiesto) BinarioPara(arch string) (BinarioManifiesto, bool) {
	b, ok := m.Binarios[arch]
	return b, ok
}

// DebeActualizar es la decisión central: hay actualización si el manifiesto
// ofrece una versión estrictamente mayor a la actual. Idempotente — si ya se
// está en la versión del manifiesto, devuelve false (no re-aplica, caso borde 8).
func DebeActualizar(versionActual int, m Manifiesto) bool {
	return m.Version > versionActual
}

// validarHexSHA256 exige exactamente 32 bytes (64 chars hex).
func validarHexSHA256(s string) error {
	if len(s) != 64 {
		return fmt.Errorf("sha256 debe ser 64 chars hex, tiene %d", len(s))
	}
	if _, err := hex.DecodeString(s); err != nil {
		return fmt.Errorf("sha256 no es hex válido: %w", err)
	}
	return nil
}
