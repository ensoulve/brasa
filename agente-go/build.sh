#!/usr/bin/env bash
# Compila el agente de impresión ENSOULVE (Go) para Windows, en los dos targets:
#   - windows/amd64  (Windows 64 bits: 7, 8, 10, 11)
#   - windows/386    (Windows 32 bits: la PC vieja del piloto en Win7 de 32 bits)
#
# CGO desactivado -> binario estático puro, sin dependencias de runtime (ni Node
# ni .NET). Requiere Go 1.20 en el PATH (la última versión con soporte Windows 7).
# Cross-compila desde cualquier SO (Linux/macOS/Windows).
#
# Uso:  ./build.sh
set -euo pipefail
cd "$(dirname "$0")"

DIST="dist"
mkdir -p "$DIST"

echo "Toolchain: $(go version)"
case "$(go version)" in
  *go1.20*) ;;
  *) echo "AVISO: se esperaba Go 1.20 (la última con soporte Windows 7)." >&2 ;;
esac

export CGO_ENABLED=0 GOOS=windows
FLAGS=(-trimpath -ldflags "-s -w")

for ARCH in amd64 386; do
  echo "==> agente windows/$ARCH"
  GOARCH="$ARCH" go build "${FLAGS[@]}" -o "$DIST/agente-impresion-$ARCH.exe" ./cmd/agente
  echo "==> mock-impresora windows/$ARCH"
  GOARCH="$ARCH" go build "${FLAGS[@]}" -o "$DIST/mock-impresora-$ARCH.exe" ./cmd/mock-impresora
done

echo ""
echo "Listo. Binarios en $DIST:"
ls -la "$DIST"/*.exe
