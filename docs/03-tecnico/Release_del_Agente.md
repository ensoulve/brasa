# Release del agente de impresión (cómo se publica una versión)

*Escrito el 9 de diciembre de 2026, al publicar la v3 y cerrar el hallazgo B8 de la auditoría (los `.exe` ya no viven en git). Actualizado el 18 de diciembre de 2026: los `.exe` se sirven al build desde R2, no desde el GitHub Release (el deploy pasó a Cloudflare Workers Builds). Diseño original de la auto-actualización: [Sprint_11 §4](../06-entrega/Sprint_11_Agente_Sin_Friccion.md).*

---

## 1. Dónde vive cada cosa

| Qué | Dónde | Por qué |
|---|---|---|
| Código del agente | `agente-go/` (git) | Go 1.20, la última versión con soporte para Windows 7. |
| Manifiesto firmado | `public/descargas/agente-manifest.json` (git) | Es la fuente de verdad de qué versión toca: `version`, y por arquitectura `url`, `sha256` y `firma` minisign. |
| Binarios (`agente-N.amd64.exe`, `agente-N.386.exe`) e instalador (`ensoulve-agente-impresion-setup.exe`) | Bucket **público** de R2 `ensoulve-brasa-descargas` (raíz), URL `https://pub-fcc29fdd6a2343ee93bbe28cc9f600c5.r2.dev` (en `scripts/agente/descargas.json`). También se dejan en el GitHub Release `agente-vN` como archivo. | Pesan ~5 MB cada uno: en git engordaban cada clon (B8). El build de Cloudflare no tiene llave de GitHub para bajar de un Release de un repo privado; el bucket público sí lo puede leer, y los archivos son públicos de todos modos. |
| Lo que ve la tienda | `https://brasa.ensoulve.com/descargas/…` | El build (`scripts/ci/cloudflare-build.sh`) baja los `.exe` que nombra el manifiesto del bucket con `scripts/agente/bajar-descargas.mjs` y `scripts/agente/verificar-descargas.mjs` comprueba el sha256 contra el manifiesto (el del instalador, contra `scripts/agente/descargas.json`). El bucket no se cree a ciegas: la verdad son esos dos archivos de git. Si falta un archivo o no coincide, no se despliega. El agente solo acepta descargas de `brasa.ensoulve.com` (`HostDescargaDefecto`). |
| Llave privada de firma (cifrada) y su passphrase | `Documents\ENSOULVE-secretos\` en la PC de Abraham (ver su `LEEME.md`) | Nunca en git ni en un chat. |
| Llave pública | `agente-go/internal/actualizador/llave.go` (embebida en el binario) | Con ella el agente instalado verifica la firma de la versión nueva antes de reemplazarse. |

Los `.exe` viejos siguen en el historial de git (hasta el 9-dic-2026); no se reescribió la historia.

`npm run preview` local ya no trae los `.exe` (sí el manifiesto). Para probar la descarga en local: `node scripts/agente/bajar-descargas.mjs`.

## 2. Llaves: cuál firma qué

- **Llave v1** (`agente-firma.key`, id `EA4D922D4F7D5A0C`, 13-jul-2026). Su passphrase salió en un chat. La embeben los agentes v1 y v2.
- **Llave v2** (`agente-firma-v2.key`, 9-dic-2026, passphrase aleatoria guardada junto a ella). La embeben los agentes v3 en adelante.

**Regla de rotación:** un agente instalado solo acepta lo que firma la llave que trae embebida. Por eso la **v3 se firmó con la llave v1** (los v2 de la tienda se actualizan solos) y trae embebida la **pública v2**. **Desde la v4 se firma con la llave v2.** La llave v1 se puede borrar cuando ya no quede ningún agente v2 (cada agente reporta su versión en `/salud`, en la misma PC; desde el 9-dic también se puede ver en la tienda abriendo `http://127.0.0.1:<puerto>/salud`).

Si algún día se pierde la llave vigente, los agentes instalados ya no se pueden actualizar solos: hay que generar otra, compilar con la pública nueva y reinstalar a mano con el instalador en cada tienda.

## 3. Procedimiento para publicar la versión N

Se hace en la PC de Abraham (es la que tiene Go 1.20, Inno Setup, `gh`, `wrangler` con sesión y la llave). Todo desde una copia en `%TEMP%` (`git archive`), nunca en el working tree del repo.

1. **Código:** sube `VersionAgente` en `agente-go/internal/agente/servidor.go` a N (y, si cambia el contrato, `VERSION_AGENTE_CRUDO` en `src/lib/impresion/camino.ts`) y `AppVersion` en `agente-go/instalador/agente.iss`. PR con la CI en verde.
2. **Compilar:** `powershell -ExecutionPolicy Bypass -File agente-go\build.ps1` → `agente-go\dist\agente-impresion-{amd64,386}.exe`. Copia cada uno como `agente-N.amd64.exe` / `agente-N.386.exe`.
3. **Firmar:** con `FIRMAR_PASSPHRASE` en el entorno (leída del archivo, sin imprimirla):
   `go run ./cmd/firmar -priv <llave> -version N -bin agente-N.amd64.exe -bin agente-N.386.exe -arch amd64,386`
   Imprime el manifiesto completo; va tal cual a `public/descargas/agente-manifest.json`.
4. **Instalador:** `"C:\Program Files (x86)\Inno Setup 6\ISCC.exe" agente-go\instalador\agente.iss` → `Output\ensoulve-agente-impresion-setup.exe`.
5. **Subir al bucket:** por cada archivo, `npx wrangler r2 object put ensoulve-brasa-descargas/<archivo> --file <archivo> --remote` (los dos binarios con su nombre, y el instalador como `ensoulve-agente-impresion-setup-vN.exe`: en la tienda se sigue llamando `ensoulve-agente-impresion-setup.exe`, pero en el bucket cada versión lleva el suyo para no romper builds de ramas viejas; la v3 quedó sin sufijo). Como archivo, también `gh release create agente-vN … --repo ensoulve/brasa --title "Agente de impresión vN" --notes "…"`.
6. **Manifiesto:** PR que cambia `agente-manifest.json` y, en `scripts/agente/descargas.json`, el `sha256` del instalador y su `origen` (`ensoulve-agente-impresion-setup-vN.exe`). Al mergear, el build baja los binarios del bucket, comprueba los sha256 y publica. Los agentes instalados lo ven en su siguiente consulta del manifiesto y se actualizan solos.
7. **Comprobar:** `https://brasa.ensoulve.com/descargas/agente-manifest.json` devuelve la versión N y cada `url` responde 200 con el mismo sha256.

**Orden importante:** subir al bucket va antes del PR del manifiesto. Si el manifiesto llega a `main` sin sus archivos en el bucket (o con otro sha256), el build falla a propósito y producción se queda como estaba.
