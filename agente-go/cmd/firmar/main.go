// firmar — herramienta de RELEASE del agente (Sprint 11B, pipeline §4.5).
//
// Dos usos:
//
//	firmar -generar -priv agente.key            genera un par de llaves minisign
//	                                            (privada cifrada en agente.key) e
//	                                            imprime la LLAVE PÚBLICA para embeber
//	                                            en el agente (constante LlavePublica).
//
//	firmar -priv agente.key -bin agente.amd64.exe -arch amd64 [-bin ...]
//	                                            firma cada .exe y emite un fragmento
//	                                            JSON con {url, sha256, firma} por arch,
//	                                            listo para pegar en el manifiesto.
//
// La llave PRIVADA nunca se commitea ni sale del pipeline de release. La PÚBLICA
// va embebida en el agente. Así un manifiesto/binario secuestrado no pasa la
// verificación de firma (internal/actualizador/verificar.go).
package main

import (
	"bufio"
	"crypto/rand"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"flag"
	"fmt"
	"os"
	"strings"

	"aead.dev/minisign"
)

type flagsBin []string

func (f *flagsBin) String() string { return strings.Join(*f, ",") }
func (f *flagsBin) Set(v string) error {
	*f = append(*f, v)
	return nil
}

func main() {
	var (
		generar  = flag.Bool("generar", false, "genera un par de llaves nuevo")
		priv     = flag.String("priv", "", "ruta del archivo de llave privada (cifrada)")
		arch     = flag.String("arch", "", "arquitectura del/los binario(s), en el mismo orden que -bin (coma-separado o repetido)")
		urlBase  = flag.String("url-base", "https://brasa.ensoulve.com/descargas", "base de la URL de descarga")
		version  = flag.Int("version", 0, "número de versión del manifiesto (para -bin)")
		bins     flagsBin
	)
	flag.Var(&bins, "bin", "ruta de un .exe a firmar (repetible)")
	flag.Parse()

	if *generar {
		if err := generarLlaves(*priv); err != nil {
			fatal(err)
		}
		return
	}
	if len(bins) > 0 {
		if err := firmarBinarios(*priv, *arch, *urlBase, *version, bins); err != nil {
			fatal(err)
		}
		return
	}
	flag.Usage()
	os.Exit(2)
}

func generarLlaves(rutaPriv string) error {
	if rutaPriv == "" {
		return fmt.Errorf("-priv es obligatorio con -generar")
	}
	if _, err := os.Stat(rutaPriv); err == nil {
		return fmt.Errorf("%s ya existe — no lo sobreescribo (una llave privada nueva invalida las firmas viejas)", rutaPriv)
	}
	pass, err := leerPassphrase("Contraseña para cifrar la llave privada: ")
	if err != nil {
		return err
	}
	pub, privKey, err := minisign.GenerateKey(rand.Reader)
	if err != nil {
		return err
	}
	cifrada, err := minisign.EncryptKey(pass, privKey)
	if err != nil {
		return err
	}
	if err := os.WriteFile(rutaPriv, cifrada, 0o600); err != nil {
		return err
	}
	pubTexto, _ := pub.MarshalText()
	fmt.Printf("Llave privada (cifrada) guardada en %s — GUÁRDALA EN LUGAR SEGURO, no la commitees.\n\n", rutaPriv)
	fmt.Printf("Pega esta LLAVE PÚBLICA en internal/actualizador/llave.go (const LlavePublica):\n\n%s\n", string(pubTexto))
	return nil
}

func firmarBinarios(rutaPriv, archs, urlBase string, version int, bins []string) error {
	if rutaPriv == "" {
		return fmt.Errorf("-priv es obligatorio para firmar")
	}
	if version <= 0 {
		return fmt.Errorf("-version debe ser > 0")
	}
	listaArch := strings.Split(archs, ",")
	if len(listaArch) != len(bins) {
		return fmt.Errorf("hay %d -bin pero %d -arch; deben coincidir en número y orden", len(bins), len(listaArch))
	}
	pass, err := leerPassphrase("Contraseña de la llave privada: ")
	if err != nil {
		return err
	}
	privKey, err := minisign.DecryptKey(pass, must(os.ReadFile(rutaPriv)))
	if err != nil {
		return fmt.Errorf("no se pudo descifrar la llave privada (¿contraseña?): %w", err)
	}

	binarios := map[string]map[string]string{}
	for i, ruta := range bins {
		datos, err := os.ReadFile(ruta)
		if err != nil {
			return err
		}
		suma := sha256.Sum256(datos)
		firma := minisign.Sign(privKey, datos)
		a := strings.TrimSpace(listaArch[i])
		binarios[a] = map[string]string{
			"url":    fmt.Sprintf("%s/agente-%d.%s.exe", strings.TrimRight(urlBase, "/"), version, a),
			"sha256": hex.EncodeToString(suma[:]),
			"firma":  string(firma),
		}
	}
	manifiesto := map[string]interface{}{
		"version":       version,
		"min_soportado": 1,
		"binarios":      binarios,
	}
	salida, _ := json.MarshalIndent(manifiesto, "", "  ")
	fmt.Println(string(salida))
	return nil
}

func leerPassphrase(prompt string) (string, error) {
	// Sin TTY oculto (dependería de x/term): para el pipeline de release basta
	// leer una línea. En CI la contraseña vendría por variable de entorno.
	if v := os.Getenv("FIRMAR_PASSPHRASE"); v != "" {
		return v, nil
	}
	fmt.Fprint(os.Stderr, prompt)
	linea, err := bufio.NewReader(os.Stdin).ReadString('\n')
	if err != nil {
		return "", err
	}
	return strings.TrimRight(linea, "\r\n"), nil
}

func must(b []byte, err error) []byte {
	if err != nil {
		fatal(err)
	}
	return b
}

func fatal(err error) {
	fmt.Fprintln(os.Stderr, "firmar:", err)
	os.Exit(1)
}
