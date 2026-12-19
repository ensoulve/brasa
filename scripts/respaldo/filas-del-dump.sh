#!/usr/bin/env bash
# Cuenta las filas que trae un dump de pg_dump (formato texto, .sql o .sql.gz)
# por tabla: cada tabla viene como un bloque
#   COPY public.venta (id, ...) FROM stdin;
#   <una línea por fila; los saltos de línea de los datos van escapados como \n>
#   \.
# Salida: "<schema.tabla>\t<filas>", una línea por bloque COPY, en el orden del
# dump. La usa scripts/restore-drill.sh para exigir que la base restaurada
# tenga exactamente esas filas.
set -euo pipefail
ARCHIVO="${1:?uso: filas-del-dump.sh <dump.sql | dump.sql.gz>}"

case "$ARCHIVO" in
  *.gz) leer() { gunzip -c "$ARCHIVO"; } ;;
  *)    leer() { cat "$ARCHIVO"; } ;;
esac

# tr -d '\r': un dump generado en Windows puede traer CRLF y el fin de bloque
# "\." no se reconocería.
leer | tr -d '\r' | awk '
  dentro == 0 && /^COPY .* FROM stdin;$/ { tabla = $2; filas = 0; dentro = 1; next }
  dentro == 1 && $0 == "\\." { printf "%s\t%d\n", tabla, filas; dentro = 0; next }
  dentro == 1 { filas++ }
  END { if (dentro == 1) { print "dump cortado: el COPY de " tabla " no termina" > "/dev/stderr"; exit 1 } }
'
