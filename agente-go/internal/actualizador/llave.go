package actualizador

// LlavePublica es la llave pública minisign con la que se verifica que un .exe
// descargado lo firmó ENSOULVE (y no un atacante que haya secuestrado el
// manifiesto o su URL). Va EMBEBIDA en el binario a propósito: la llave PRIVADA
// correspondiente vive solo en el pipeline de release (cifrada, fuera del repo)
// y firma cada versión con `cmd/firmar`. Rotarla invalida las firmas viejas.
//
// Generada 13-jul-2026 con `firmar -generar` (Sprint 11B). Si algún día se rota,
// hay que reconstruir y redistribuir el agente con la nueva pública ANTES de
// firmar releases con la nueva privada.
const LlavePublica = `untrusted comment: minisign public key: EA4D922D4F7D5A0C
RWQMWn1PLZJN6uIslmyKiZf8m2BopVf1HtfgVfofKjU9FOsOO9dwyc/j`

// ManifiestoURLDefecto es la URL estable donde la app publica el manifiesto de
// versión (public/descargas/agente-manifest.json → se sirve con la web).
const ManifiestoURLDefecto = "https://brasa.ensoulve.com/descargas/agente-manifest.json"

// HostDescargaDefecto es el único host del que el agente acepta bajar un .exe.
const HostDescargaDefecto = "brasa.ensoulve.com"
