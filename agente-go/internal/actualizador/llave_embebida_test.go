package actualizador

import "testing"
import "aead.dev/minisign"

func TestLlavePublicaEmbebidaValida(t *testing.T) {
	var pub minisign.PublicKey
	if err := pub.UnmarshalText([]byte(LlavePublica)); err != nil {
		t.Fatalf("la llave pública embebida no parsea: %v", err)
	}
}
