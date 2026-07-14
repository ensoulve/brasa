package actualizador

import (
	"crypto/sha256"
	"crypto/subtle"
	"encoding/hex"
	"errors"
	"fmt"

	"aead.dev/minisign"
)

// VerificarSHA256 confirma que `datos` tiene el hash hex esperado. Comparación en
// tiempo constante (subtle) por higiene — el hash no es secreto, pero evita dar
// pistas de timing y es la práctica correcta al validar integridad.
func VerificarSHA256(datos []byte, hexEsperado string) error {
	esperado, err := hex.DecodeString(hexEsperado)
	if err != nil {
		return fmt.Errorf("sha256 esperado no es hex: %w", err)
	}
	suma := sha256.Sum256(datos)
	if subtle.ConstantTimeCompare(suma[:], esperado) != 1 {
		return fmt.Errorf("sha256 no coincide: esperado %s, calculado %x", hexEsperado, suma)
	}
	return nil
}

// VerificarFirma comprueba que `datos` (el .exe descargado) fue firmado con la
// llave privada correspondiente a `llavePublicaTexto` (formato minisign). Cierra
// el hueco de "y si alguien secuestra la URL del manifiesto": aunque el atacante
// controle el manifiesto y el binario, no puede firmar sin nuestra llave privada
// (que nunca sale del pipeline de release). Ver plan §4.4 / decisión §7.6a.
//
// firmaTexto es el contenido del archivo .minisig (lo que produce minisign.Sign).
func VerificarFirma(datos []byte, firmaTexto, llavePublicaTexto string) error {
	if firmaTexto == "" {
		return errors.New("falta la firma en el manifiesto (se exige firma)")
	}
	var pub minisign.PublicKey
	if err := pub.UnmarshalText([]byte(llavePublicaTexto)); err != nil {
		return fmt.Errorf("llave pública minisign inválida: %w", err)
	}
	if !minisign.Verify(pub, datos, []byte(firmaTexto)) {
		return errors.New("firma minisign inválida: el binario no lo firmó ENSOULVE")
	}
	return nil
}
