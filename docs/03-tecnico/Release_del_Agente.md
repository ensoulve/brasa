# Release del agente de impresión (cómo se publica una versión)

*Escrito el 9 de diciembre de 2026, al publicar la v3 y cerrar el hallazgo B8 de la auditoría (los `.exe` ya no viven en git). Diseño original de la auto-actualización: [Sprint_11 §4](../06-entrega/Sprint_11_Agente_Sin_Friccion.md).*

---

## 1. Dónde vive cada cosa

| Qué | Dónde | Por qué |
|---|---|---|
| Código del agente | `agente-go/` (git) | Go 1.20, la última versión con soporte para Windows 7. |
| Manifiesto firmado | `public/descargas/agente-manifest.json` (git) | Es la fuente de verdad de qué versión toca: `version`, y por arquitectura `url`, `sha256` y `firma` minisign. |
| Binarios (`agente-N.amd64.exe`, `agente-N.386.exe`) e instalador (`ensoulve-agente-impresion-setup.exe`) | GitHub Release `agente-vN` del repo | Pesan ~5 MB cada uno: en git engordaban cada clon (B8). |
| Lo que ve la tienda | `https://brasa.ensoulve.com/descargas/…` | `deploy.yml` baja los `.exe` del Release `agente-v<version del manifiesto>` antes del build y `scripts/agente/verificar-descargas.mjs` comprueba el sha256 contra el manifiesto. Si falta un archivo o no coincide, no se despliega. El agente solo acepta descargas de `brasa.ensoulve.com` (`HostDescargaDefecto`). |
| Llave privada de firma (cifrada) y su passphrase | `Documents\ENSOULVE-secretos\` en la PC de Abraham (ver su `LEEME.md`) | Nunca en git ni en un chat. |
| Llave pública | `agente-go/internal/actualizador/llave.go` (embebida en el binario) | Con ella el agente instalado verifica la firma de la versión nueva antes de reemplazarse. |

Los `.exe` viejos siguen en el historial de git (hasta el 9-dic-2026); no se reescribió la historia.

`npm run preview` local ya no trae los `.exe` (sí el manifiesto). Para probar la descarga en local: `gh release download agente-v<N> --dir public/descargas --pattern '*.exe'`.

## 2. Llaves: cuál firma qué

- **Llave v1** (`agente-firma.key`, id `EA4D922D4F7D5A0C`, 13-jul-2026). Su passphrase salió en un chat. La embeben los agentes v1 y v2.
- **Llave v2** (`agente-firma-v2.key`, 9-dic-2026, passphrase aleatoria guardada junto a ella). La embeben los agentes v3 en adelante.

**Regla de rotación:** un agente instalado solo acepta lo que firma la llave que trae embebida. Por eso la **v3 se firmó con la llave v1** (los v2 de la tienda se actualizan solos) y trae embebida la **pública v2**. **Desde la v4 se firma con la llave v2.** La llave v1 se puede borrar cuando ya no quede ningún agente v2 (cada agente reporta su versión en `/salud`, en la misma PC; desde el 9-dic también se puede ver en la tienda abriendo `http://127.0.0.1:<puerto>/salud`).

Si algún día se pierde la llave vigente, los agentes instalados ya no se pueden actualizar solos: hay que generar otra, compilar con la pública nueva y reinstalar a mano con el instalador en cada tienda.

## 3. Procedimiento para publicar la versión N

Se hace en la PC de Abraham (es la que tiene Go 1.20, Inno Setup, `gh` y la llave). Todo desde una copia en `%TEMP%` (`git archive`), nunca en el working tree del repo.

1. **Código:** sube `VersionAgente` en `agente-go/internal/agente/servidor.go` a N (y, si cambia el contrato, `VERSION_AGENTE_CRUDO` en `src/lib/impresion/camino.ts`) y `AppVersion` en `agente-go/instalador/agente.iss`. PR con la CI en verde.
2. **Compilar:** `powershell -ExecutionPolicy Bypass -File agente-go\build.ps1` → `agente-go\dist\agente-impresion-{amd64,386}.exe`. Copia cada uno como `agente-N.amd64.exe` / `agente-N.386.exe`.
3. **Firmar:** con `FIRMAR_PASSPHRASE` en el entorno (leída del archivo, sin imprimirla):
   `go run ./cmd/firmar -priv <llave> -version N -bin agente-N.amd64.exe -bin agente-N.386.exe -arch amd64,386`
   Imprime el manifiesto completo; va tal cual a `public/descargas/agente-manifest.json`.
4. **Instalador:** `"C:\Program Files (x86)\Inno Setup 6\ISCC.exe" agente-go\instalador\agente.iss` → `Output\ensoulve-agente-impresion-setup.exe`.
5. **Release:** `gh release create agente-vN agente-N.amd64.exe agente-N.386.exe ensoulve-agente-impresion-setup.exe --repo ensoulve/brasa --title "Agente de impresión vN" --notes "…"`.
6. **Manifiesto:** PR que cambia solo `agente-manifest.json`. Al mergear, el deploy baja los binarios del Release, comprueba el sha256 y publica. Los agentes instalados lo ven en su siguiente consulta del manifiesto y se actualizan solos.
7. **Comprobar:** `https://brasa.ensoulve.com/descargas/agente-manifest.json` devuelve la versión N y cada `url` responde 200 con el mismo sha256.

**Orden importante:** el Release va antes del PR del manifiesto. Si el manifiesto llega a `main` sin su Release, el deploy falla a propósito y producción se queda como estaba.
