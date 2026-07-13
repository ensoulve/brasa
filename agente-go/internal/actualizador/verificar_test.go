package actualizador

import (
	"crypto/rand"
	"crypto/sha256"
	"encoding/hex"
	"testing"

	"aead.dev/minisign"
)

func TestVerificarSHA256(t *testing.T) {
	datos := []byte("bytes del .exe de prueba")
	suma := sha256.Sum256(datos)
	hexOK := hex.EncodeToString(suma[:])

	if err := VerificarSHA256(datos, hexOK); err != nil {
		t.Fatalf("hash correcto debió pasar, error: %v", err)
	}
	// Un byte cambiado -> hash distinto -> debe fallar.
	if err := VerificarSHA256([]byte("bytes del .exe de pruebz"), hexOK); err == nil {
		t.Fatal("un binario alterado debió fallar la verificación de sha256")
	}
	// hex esperado inválido.
	if err := VerificarSHA256(datos, "no-hex"); err == nil {
		t.Fatal("un sha256 esperado no-hex debió dar error")
	}
}

func TestVerificarFirma(t *testing.T) {
	pub, priv, err := minisign.GenerateKey(rand.Reader)
	if err != nil {
		t.Fatalf("no se pudo generar el par de llaves: %v", err)
	}
	pubTexto, err := pub.MarshalText()
	if err != nil {
		t.Fatalf("marshal pub: %v", err)
	}

	datos := []byte("el binario que ENSOULVE firma")
	firma := minisign.Sign(priv, datos)

	// Firma legítima -> pasa.
	if err := VerificarFirma(datos, string(firma), string(pubTexto)); err != nil {
		t.Fatalf("firma legítima debió pasar, error: %v", err)
	}

	// Binario alterado con la misma firma -> falla.
	if err := VerificarFirma([]byte("binario ALTERADO"), string(firma), string(pubTexto)); err == nil {
		t.Fatal("un binario alterado debió fallar la verificación de firma")
	}

	// Firma de OTRA llave (atacante) -> falla contra nuestra pública.
	_, privMalo, _ := minisign.GenerateKey(rand.Reader)
	firmaMala := minisign.Sign(privMalo, datos)
	if err := VerificarFirma(datos, string(firmaMala), string(pubTexto)); err == nil {
		t.Fatal("una firma de otra llave debió fallar (cierra el secuestro del manifiesto)")
	}

	// Sin firma cuando se exige -> falla.
	if err := VerificarFirma(datos, "", string(pubTexto)); err == nil {
		t.Fatal("firma vacía debió fallar")
	}

	// Llave pública inválida -> error.
	if err := VerificarFirma(datos, string(firma), "no-es-una-llave"); err == nil {
		t.Fatal("una llave pública inválida debió dar error")
	}
}
