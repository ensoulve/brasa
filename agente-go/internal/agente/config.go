// Configuración del agente. Orden de precedencia de VALORES (de menor a mayor):
//  1. valores por defecto (ConfigDefecto)
//  2. archivo config.json (ver RutaConfig para DÓNDE se lee)
//  3. variables de entorno (útil para pruebas y para el instalador)
//
// DÓNDE se lee/escribe el config.json (ver RutaConfig, de mayor a menor prioridad):
//  1. AGENTE_CONFIG (ruta explícita)
//  2. %ProgramData%\ENSOULVE\agente\config.json — SI EXISTE (modo servicio: el
//     instalador lo crea ahí; Program Files es solo-lectura para el servicio)
//  3. config.json JUNTO AL .exe (os.Executable, NO el cwd: portable/dev)
//
// No hay secretos commiteados: config.json no se sube (trae el token real), y
// config.example.json solo trae un token de relleno. El emparejamiento
// (POST /emparejar) y la elección de impresora (POST /configurar) reescriben
// este archivo de forma ATÓMICA (ver GuardarConfig).
package agente

import (
	"bytes"
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"strconv"
	"strings"
)

type ConfigImpresora struct {
	IP     string
	Puerto int
}

// Transporte hacia la impresora: red (TCP:9100) o USB (spooler RAW de Windows).
type Transporte string

const (
	TransporteRed Transporte = "red"
	TransporteUsb Transporte = "usb"
)

// Token de ejemplo — si el agente arranca con este, avisa que hay que cambiarlo.
// OrigenProduccion: la app en producción. Siempre permitido aunque config.json
// no lo liste (un .exe recién descargado debe poder emparejar).
const OrigenProduccion = "https://brasa.ensoulve.com"

const TokenDeEjemplo = "CAMBIA-ESTE-TOKEN-POR-UNO-UNICO-POR-INSTALACION"

// SinEmparejar: el agente no tiene un token propio. El token de ejemplo es
// público (está en este repositorio), así que cuenta igual que no tener
// ninguno: no autoriza nada y deja emparejar (auditoría 9-dic-2026, M8).
func SinEmparejar(token string) bool {
	return token == "" || token == TokenDeEjemplo
}

// Desemparejar borra el token guardado en config.json (conserva el resto).
// Es la salida cuando el navegador perdió su token: como /emparejar ya no
// deja reemplazar un token vigente sin presentarlo, volver a emparejar exige
// estar frente a la computadora del agente (agente.exe desemparejar).
func Desemparejar(rutaConfig string) (string, error) {
	ruta := rutaConfig
	if ruta == "" {
		r, err := RutaConfig()
		if err != nil {
			return "", err
		}
		ruta = r
	}
	cfg, err := CargarConfig(ruta)
	if err != nil {
		return ruta, err
	}
	cfg.Token = ""
	return ruta, GuardarConfig(ruta, cfg)
}

// AnchoPapelDefecto es el ancho de rollo (mm) cuando la instalación no elige
// otro — 80mm, el comportamiento fijo que tenía el agente antes de este ajuste
// (48 caracteres por línea, ver escpos.go AnchoCaracteres).
const AnchoPapelDefecto = 80

type ConfigAgente struct {
	Puerto             int             // puerto del servidor loopback del agente
	Transporte         Transporte      // transporte activo (default "red")
	Impresora          ConfigImpresora // destino de red (se usa si transporte="red")
	ImpresoraUsb       string          // nombre de la impresora instalada de Windows (transporte="usb")
	OrigenesPermitidos []string        // orígenes web autorizados para CORS (la app)
	Token              string          // token por instalación: la app lo manda en cada trabajo
	// AnchoPapel es el ancho FÍSICO del rollo en mm: 58 u 80. Ajuste POR
	// INSTALACIÓN — esta es una plataforma para cualquier tienda con cualquier
	// impresora, no solo la del piloto (que usa 80mm). Se traduce a caracteres
	// por línea con AnchoCaracteres (escpos.go) al renderizar.
	AnchoPapel int
}

// ConfigDefecto son los valores base. Mantiene los mismos defaults que el
// agente Node: una config vieja sin `transporte` cae a "red".
func ConfigDefecto() ConfigAgente {
	return ConfigAgente{
		Puerto:       9430,
		Transporte:   TransporteRed,
		Impresora:    ConfigImpresora{IP: "192.168.1.50", Puerto: 9100},
		ImpresoraUsb: "",
		// Un .exe recién descargado (sin config.json) debe poder emparejar contra
		// producción sin depender solo de la regla de sufijo del servidor: por eso
		// el dominio real (brasa.ensoulve.com) va explícito aquí, junto a los
		// orígenes de dev.
		OrigenesPermitidos: []string{
			"http://localhost:3000",
			"http://localhost:3001",
			"https://brasa.ensoulve.com",
		},
		Token:      TokenDeEjemplo,
		AnchoPapel: AnchoPapelDefecto,
	}
}

// configParcial refleja el JSON del archivo: todo opcional (punteros para
// distinguir "ausente" de "valor cero"), igual que el ConfigParcial de Node.
type configParcial struct {
	Puerto     *int    `json:"puerto"`
	Transporte *string `json:"transporte"`
	Impresora  *struct {
		IP     *string `json:"ip"`
		Puerto *int    `json:"puerto"`
	} `json:"impresora"`
	ImpresoraUsb       *string   `json:"impresoraUsb"`
	OrigenesPermitidos *[]string `json:"origenesPermitidos"`
	Token              *string   `json:"token"`
	AnchoPapel         *int      `json:"anchoPapel"`
}

// normalizarTransporte acepta SOLO "usb"/"red"; cualquier otra cosa devuelve ""
// (que la fusión trata como "ausente") para no arrancar con un transporte
// inválido.
func normalizarTransporte(v string) Transporte {
	switch v {
	case "usb":
		return TransporteUsb
	case "red":
		return TransporteRed
	default:
		return ""
	}
}

// normalizarAnchoPapel acepta SOLO 58 u 80 (mm); cualquier otro valor devuelve 0
// (que la fusión trata como "ausente/inválido", cae al default de 80) — mismo
// patrón que normalizarTransporte, para no arrancar con un ancho inventado.
func normalizarAnchoPapel(v int) int {
	if v == 58 || v == 80 {
		return v
	}
	return 0
}

// DirEjecutable devuelve el directorio donde vive el .exe en ejecución. Es el
// punto clave que rompe si se usa el cwd: con os.Executable el config.json se
// busca junto al binario aunque lo lancen desde otra carpeta.
func DirEjecutable() (string, error) {
	exe, err := os.Executable()
	if err != nil {
		return "", err
	}
	// EvalSymlinks resuelve accesos directos/enlaces para dar la carpeta real.
	if resuelto, err := filepath.EvalSymlinks(exe); err == nil {
		exe = resuelto
	}
	return filepath.Dir(exe), nil
}

func leerArchivo(ruta string) (configParcial, error) {
	var p configParcial
	datos, err := os.ReadFile(ruta)
	if err != nil {
		if os.IsNotExist(err) {
			return p, nil // sin archivo -> parcial vacío (usa defaults/entorno)
		}
		return p, fmt.Errorf("config: no se pudo leer %s: %w", ruta, err)
	}
	// Notepad y muchos editores de Windows guardan UTF-8 CON BOM; Go rechaza el
	// BOM al parsear JSON. Lo quitamos para que Abraham pueda editar config.json en
	// Notepad sin que el agente truene al arrancar.
	datos = bytes.TrimPrefix(datos, []byte{0xEF, 0xBB, 0xBF})
	if err := json.Unmarshal(datos, &p); err != nil {
		return p, fmt.Errorf("config: no se pudo leer %s: %w", ruta, err)
	}
	return p, nil
}

func desdeEntorno() configParcial {
	var p configParcial
	if v, ok := os.LookupEnv("AGENTE_PUERTO"); ok {
		if n, err := strconv.Atoi(strings.TrimSpace(v)); err == nil {
			p.Puerto = &n
		}
	}
	if v, ok := os.LookupEnv("AGENTE_TRANSPORTE"); ok {
		if t := string(normalizarTransporte(v)); t != "" {
			p.Transporte = &t
		}
	}
	ip, okIP := os.LookupEnv("IMPRESORA_IP")
	puertoStr, okPuerto := os.LookupEnv("IMPRESORA_PUERTO")
	if okIP || okPuerto {
		p.Impresora = &struct {
			IP     *string `json:"ip"`
			Puerto *int    `json:"puerto"`
		}{}
		if okIP {
			p.Impresora.IP = &ip
		}
		if okPuerto {
			if n, err := strconv.Atoi(strings.TrimSpace(puertoStr)); err == nil {
				p.Impresora.Puerto = &n
			}
		}
	}
	if v, ok := os.LookupEnv("IMPRESORA_USB"); ok {
		p.ImpresoraUsb = &v
	}
	if v, ok := os.LookupEnv("AGENTE_ORIGENES"); ok {
		var lista []string
		for _, o := range strings.Split(v, ",") {
			o = strings.TrimSpace(o)
			if o != "" {
				lista = append(lista, o)
			}
		}
		p.OrigenesPermitidos = &lista
	}
	if v, ok := os.LookupEnv("AGENTE_TOKEN"); ok {
		p.Token = &v
	}
	if v, ok := os.LookupEnv("AGENTE_ANCHO_PAPEL"); ok {
		if n, err := strconv.Atoi(strings.TrimSpace(v)); err == nil {
			if a := normalizarAnchoPapel(n); a != 0 {
				p.AnchoPapel = &a
			}
		}
	}
	return p
}

// rutaProgramData devuelve %ProgramData%\ENSOULVE\agente\config.json, o "" si
// %ProgramData% no está definido (p. ej. en no-Windows).
func rutaProgramData() string {
	pd := os.Getenv("ProgramData")
	if pd == "" {
		return ""
	}
	return filepath.Join(pd, "ENSOULVE", "agente", "config.json")
}

// RutaConfig resuelve DÓNDE vive el config.json (para leer y para escribir):
// AGENTE_CONFIG > %ProgramData%\ENSOULVE\agente\config.json (si existe) >
// config.json junto al .exe. Que ProgramData solo gane "si existe" deja intacto
// el modo portable/dev (doble-clic al .exe con su config al lado) hasta que el
// instalador cree el de ProgramData.
func RutaConfig() (string, error) {
	if v := os.Getenv("AGENTE_CONFIG"); v != "" {
		return v, nil
	}
	if pd := rutaProgramData(); pd != "" {
		if _, err := os.Stat(pd); err == nil {
			return pd, nil
		}
	}
	dir, err := DirEjecutable()
	if err != nil {
		return "", err
	}
	return filepath.Join(dir, "config.json"), nil
}

// CargarConfig arma la configuración final combinando defaults + archivo +
// entorno. Si rutaConfig está vacío, usa RutaConfig() para resolver el archivo.
func CargarConfig(rutaConfig string) (ConfigAgente, error) {
	ruta := rutaConfig
	if ruta == "" {
		r, err := RutaConfig()
		if err != nil {
			return ConfigAgente{}, err
		}
		ruta = r
	}

	archivo, err := leerArchivo(ruta)
	if err != nil {
		return ConfigAgente{}, err
	}
	entorno := desdeEntorno()
	def := ConfigDefecto()

	cfg := def

	// puerto
	if entorno.Puerto != nil {
		cfg.Puerto = *entorno.Puerto
	} else if archivo.Puerto != nil {
		cfg.Puerto = *archivo.Puerto
	}

	// transporte (entorno ya viene normalizado; el del archivo se normaliza aquí)
	if entorno.Transporte != nil {
		cfg.Transporte = Transporte(*entorno.Transporte)
	} else if archivo.Transporte != nil {
		if t := normalizarTransporte(*archivo.Transporte); t != "" {
			cfg.Transporte = t
		}
	}

	// impresora.ip
	if entorno.Impresora != nil && entorno.Impresora.IP != nil {
		cfg.Impresora.IP = *entorno.Impresora.IP
	} else if archivo.Impresora != nil && archivo.Impresora.IP != nil {
		cfg.Impresora.IP = *archivo.Impresora.IP
	}
	// impresora.puerto
	if entorno.Impresora != nil && entorno.Impresora.Puerto != nil {
		cfg.Impresora.Puerto = *entorno.Impresora.Puerto
	} else if archivo.Impresora != nil && archivo.Impresora.Puerto != nil {
		cfg.Impresora.Puerto = *archivo.Impresora.Puerto
	}

	// impresoraUsb
	if entorno.ImpresoraUsb != nil {
		cfg.ImpresoraUsb = *entorno.ImpresoraUsb
	} else if archivo.ImpresoraUsb != nil {
		cfg.ImpresoraUsb = *archivo.ImpresoraUsb
	}

	// origenesPermitidos
	if entorno.OrigenesPermitidos != nil {
		cfg.OrigenesPermitidos = *entorno.OrigenesPermitidos
	} else if archivo.OrigenesPermitidos != nil {
		cfg.OrigenesPermitidos = *archivo.OrigenesPermitidos
	}

	// token
	if entorno.Token != nil {
		cfg.Token = *entorno.Token
	} else if archivo.Token != nil {
		cfg.Token = *archivo.Token
	}

	// anchoPapel (entorno ya viene normalizado; el del archivo se normaliza aquí)
	if entorno.AnchoPapel != nil {
		cfg.AnchoPapel = *entorno.AnchoPapel
	} else if archivo.AnchoPapel != nil {
		if a := normalizarAnchoPapel(*archivo.AnchoPapel); a != 0 {
			cfg.AnchoPapel = a
		}
	}

	return cfg, nil
}

// configArchivo es la forma serializada del config.json (mismas llaves que lee
// la app / el instalador). Se usa para reescribir el archivo completo tras un
// emparejamiento o cambio de impresora, conservando TODOS los campos.
type configArchivo struct {
	Puerto     int    `json:"puerto"`
	Transporte string `json:"transporte"`
	Impresora  struct {
		IP     string `json:"ip"`
		Puerto int    `json:"puerto"`
	} `json:"impresora"`
	ImpresoraUsb       string   `json:"impresoraUsb"`
	OrigenesPermitidos []string `json:"origenesPermitidos"`
	Token              string   `json:"token"`
	AnchoPapel         int      `json:"anchoPapel"`
}

func aArchivo(cfg ConfigAgente) configArchivo {
	var a configArchivo
	a.Puerto = cfg.Puerto
	a.Transporte = string(cfg.Transporte)
	a.Impresora.IP = cfg.Impresora.IP
	a.Impresora.Puerto = cfg.Impresora.Puerto
	a.ImpresoraUsb = cfg.ImpresoraUsb
	a.OrigenesPermitidos = cfg.OrigenesPermitidos
	if a.OrigenesPermitidos == nil {
		a.OrigenesPermitidos = []string{}
	}
	a.Token = cfg.Token
	a.AnchoPapel = cfg.AnchoPapel
	return a
}

// GuardarConfig escribe la config COMPLETA a `ruta` de forma ATÓMICA: escribe a
// un archivo temporal en el mismo directorio y luego lo renombra sobre el
// destino (os.Rename usa MoveFileEx con REPLACE_EXISTING en Windows → un
// lector nunca ve un archivo a medio escribir). Serializa todos los campos, así
// que un cambio parcial (solo token, o solo transporte) conserva el resto.
func GuardarConfig(ruta string, cfg ConfigAgente) error {
	if ruta == "" {
		return fmt.Errorf("GuardarConfig: ruta vacía")
	}
	datos, err := json.MarshalIndent(aArchivo(cfg), "", "  ")
	if err != nil {
		return err
	}
	datos = append(datos, '\n')

	dir := filepath.Dir(ruta)
	if err := os.MkdirAll(dir, 0o755); err != nil {
		return fmt.Errorf("GuardarConfig: no se pudo crear %s: %w", dir, err)
	}
	tmp, err := os.CreateTemp(dir, "config-*.tmp")
	if err != nil {
		return fmt.Errorf("GuardarConfig: no se pudo crear temporal: %w", err)
	}
	tmpNombre := tmp.Name()
	// Si algo falla antes del rename, no dejamos basura.
	limpiar := true
	defer func() {
		if limpiar {
			_ = os.Remove(tmpNombre)
		}
	}()

	if _, err := tmp.Write(datos); err != nil {
		tmp.Close()
		return fmt.Errorf("GuardarConfig: no se pudo escribir temporal: %w", err)
	}
	if err := tmp.Close(); err != nil {
		return fmt.Errorf("GuardarConfig: no se pudo cerrar temporal: %w", err)
	}
	if err := os.Rename(tmpNombre, ruta); err != nil {
		return fmt.Errorf("GuardarConfig: no se pudo renombrar sobre %s: %w", ruta, err)
	}
	limpiar = false
	return nil
}
