# Compila el agente de impresión ENSOULVE (Go) para Windows, en los dos targets:
#   - windows/amd64  (Windows 64 bits: 7, 8, 10, 11)
#   - windows/386    (Windows 32 bits: la PC vieja del piloto en Win7 de 32 bits)
#
# CGO desactivado -> binario estático puro, sin dependencias de runtime (ni Node
# ni .NET): un solo .exe de "copiar y correr". Requiere Go 1.20 en el PATH (la
# última versión del toolchain con soporte Windows 7).
#
# Uso:  powershell -ExecutionPolicy Bypass -File build.ps1
$ErrorActionPreference = 'Stop'

$root = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location $root
$dist = Join-Path $root 'dist'
New-Item -ItemType Directory -Force -Path $dist | Out-Null

$goExe = "go"
if (-not (Get-Command "go" -ErrorAction SilentlyContinue)) {
  if (Test-Path "C:\Users\jesus\go-sdk\go\bin\go.exe") {
    $goExe = "C:\Users\jesus\go-sdk\go\bin\go.exe"
  } else {
    throw "No se encontró el ejecutable de Go en el PATH ni en la ruta portable C:\Users\jesus\go-sdk\go\bin\go.exe"
  }
}

$goVer = (& $goExe version) 2>&1
Write-Host "Toolchain: $goVer"
if ("$goVer" -notmatch 'go1\.20') {
  Write-Warning "Se esperaba Go 1.20 (la última con soporte Windows 7). Detectado: $goVer"
}

$env:CGO_ENABLED = '0'
$env:GOOS = 'windows'
$flags = @('-trimpath', '-ldflags', '-s -w')

foreach ($arch in @('amd64', '386')) {
  $env:GOARCH = $arch
  Write-Host "==> agente windows/$arch"
  & $goExe build @flags -o (Join-Path $dist "agente-impresion-$arch.exe") ./cmd/agente
  if ($LASTEXITCODE -ne 0) { throw "build agente/$arch falló" }
  Write-Host "==> mock-impresora windows/$arch"
  & $goExe build @flags -o (Join-Path $dist "mock-impresora-$arch.exe") ./cmd/mock-impresora
  if ($LASTEXITCODE -ne 0) { throw "build mock/$arch falló" }
}

Remove-Item Env:CGO_ENABLED, Env:GOOS, Env:GOARCH -ErrorAction SilentlyContinue

Write-Host ""
Write-Host "Listo. Binarios en $dist :"
Get-ChildItem $dist -Filter *.exe | ForEach-Object { "  {0,-28} {1,12:N0} bytes" -f $_.Name, $_.Length } | Write-Host
