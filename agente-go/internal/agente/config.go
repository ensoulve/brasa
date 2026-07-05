// Configuración del agente. Orden de precedencia (de menor a mayor):
//  1. valores por defecto (CONFIG_DEFECTO)
//  2. archivo config.json — leído del DIRECTORIO DEL PROPIO .exe (os.Executable,
//     NO el cwd: así se puede copiar el .exe a cualquier carpeta y editar el
//     config.json a su lado); o el que indique AGENTE_CONFIG
//  3. variables de entorno (útil para pruebas y para el instalador)
//
// No hay secretos commiteados: config.json no se sube (trae el token real), y
// config.example.json solo trae un token de relleno. Réplica 1:1 de
// agente/src/config.ts.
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
const TokenDeEjemplo = "CAMBIA-ESTE-TOKEN-POR-UNO-UNICO-POR-INSTALACION"

type ConfigAgente struct {
	Puerto             int             // puerto del servidor loopback del agente
	Transporte         Transporte      // transporte activo (default "red")
	Impresora          ConfigImpresora // destino de red (se usa si transporte="red")
	ImpresoraUsb       string          // nombre de la impresora instalada de Windows (transporte="usb")
	OrigenesPermitidos []string        // orígenes web autorizados para CORS (la app)
	Token              string          // token por instalación: la app lo manda en cada trabajo
}

// ConfigDefecto son los valores base. Mantiene los mismos defaults que el
// agente Node: una config vieja sin `transporte` cae a "red".
func ConfigDefecto() ConfigAgente {
	return ConfigAgente{
		Puerto:             9430,
		Transporte:         TransporteRed,
		Impresora:          ConfigImpresora{IP: "192.168.1.50", Puerto: 9100},
		ImpresoraUsb:       "",
		OrigenesPermitidos: []string{"http://localhost:3000"},
		Token:              TokenDeEjemplo,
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
	// BOM al parsear JSON. Lo quitamos para que Jesús pueda editar config.json en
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
	return p
}

// CargarConfig arma la configuración final combinando defaults + archivo +
// entorno. Si rutaConfig está vacío, usa AGENTE_CONFIG o, en su defecto,
// config.json junto al .exe.
func CargarConfig(rutaConfig string) (ConfigAgente, error) {
	ruta := rutaConfig
	if ruta == "" {
		if v := os.Getenv("AGENTE_CONFIG"); v != "" {
			ruta = v
		} else {
			dir, err := DirEjecutable()
			if err != nil {
				return ConfigAgente{}, err
			}
			ruta = filepath.Join(dir, "config.json")
		}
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

	return cfg, nil
}
