$ErrorActionPreference = 'Stop'

$root = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location $root

$goExe = "go"
if (-not (Get-Command "go" -ErrorAction SilentlyContinue)) {
  if (Test-Path "C:\Users\jesus\go-sdk\go\bin\go.exe") {
    $goExe = "C:\Users\jesus\go-sdk\go\bin\go.exe"
  } else {
    throw "No se encontró el ejecutable de Go en el PATH ni en la ruta portable C:\Users\jesus\go-sdk\go\bin\go.exe"
  }
}

$goVer = (& $goExe version) 2>&1
Write-Host "Ejecutando pruebas con toolchain: $goVer"

& $goExe test ./...
if ($LASTEXITCODE -ne 0) { throw "Las pruebas de Go fallaron." }

Write-Host "Pruebas exitosas."
