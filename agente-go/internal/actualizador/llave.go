package actualizador

// LlavePublica es la llave pública minisign con la que se verifica que un .exe
// descargado lo firmó ENSOULVE (y no un atacante que haya secuestrado el
// manifiesto o su URL). Va EMBEBIDA en el binario a propósito: la llave PRIVADA
// correspondiente vive solo en el pipeline de release (cifrada, fuera del repo)
// y firma cada versión con `cmd/firmar`. Rotarla invalida las firmas viejas.
//
// Rotada el 15-dic-2026 (llave v2, `agente-firma-v2.key`): la v1
// (EA4D922D4F7D5A0C, 13-jul-2026) firma solo hasta la v3, para que los agentes
// v2 ya instalados se actualicen a la v3; desde la v4 todo se firma con la v2.
// Ver docs/03-tecnico/Release_del_Agente.md §2. Si algún día se vuelve a rotar,
// primero se publica una versión que embeba la pública nueva, firmada con la
// llave vieja; después se firma con la nueva.
const LlavePublica = `untrusted comment: minisign public key: F59A1B87BA5A6528
RWQoZVq6hxua9f3jgW6PubdX9nyUXwc5XcrKUwMKG3rjHEXUREJvnbo/`

// ManifiestoURLDefecto es la URL estable donde la app publica el manifiesto de
// versión (public/descargas/agente-manifest.json → se sirve con la web).
const ManifiestoURLDefecto = "https://brasa.ensoulve.com/descargas/agente-manifest.json"

// HostDescargaDefecto es el único host del que el agente acepta bajar un .exe.
const HostDescargaDefecto = "brasa.ensoulve.com"
