#!/usr/bin/env bash
# ============================================================================
# ENSOULVE Brasa — Prueba de restauración de respaldo ("restore drill")
#
# Descarga el dump MÁS RECIENTE de Cloudflare R2 y lo restaura en una base de
# PRUEBA (NUNCA en producción), para confirmar que los respaldos son usables.
# Un respaldo que nunca se ha restaurado es una esperanza, no un respaldo.
#
# Requiere en el entorno (sin DUMP_LOCAL, ver abajo):
#   R2_ENDPOINT_URL, R2_BUCKET_NAME, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY
#   TARGET_DB_URL = cadena de conexión de una base VACÍA de prueba
#                   (local o un proyecto Supabase desechable). ¡NO producción!
#
# Uso:
#   R2_ENDPOINT_URL=... R2_BUCKET_NAME=... R2_ACCESS_KEY_ID=... \
#   R2_SECRET_ACCESS_KEY=... TARGET_DB_URL=... bash scripts/restore-drill.sh
#
# Requisitos locales: awscli y psql (postgresql-client) instalados.
#
# Además de los datos, comprueba EL CANDADO: cada respaldo se sube con su
# huella de permisos (brasa_prod_<fecha>.permisos.txt, ver
# scripts/respaldo/permisos.sql). Después de restaurar se saca la misma huella
# de la base de prueba y se compara línea por línea. Si difiere, el drill
# FALLA: esa restauración dejaría tablas de dinero abiertas.
# ============================================================================
set -euo pipefail

# Dos formas de darle el respaldo:
#   * DUMP_LOCAL=<ruta .sql.gz> (y su .permisos.txt al lado): ya bajado. Así lo
#     usa scripts/respaldo/simulacro.mjs (PC con Windows, sin awscli ni Docker,
#     desde el 18-dic-2026).
#   * Sin DUMP_LOCAL: lo baja de R2 con awscli y las variables R2_*.
: "${TARGET_DB_URL:?falta TARGET_DB_URL (base de PRUEBA, NO producción)}"
if [ -z "${DUMP_LOCAL:-}" ]; then
  : "${R2_ENDPOINT_URL:?falta R2_ENDPOINT_URL}"
  : "${R2_BUCKET_NAME:?falta R2_BUCKET_NAME}"
  : "${R2_ACCESS_KEY_ID:?falta R2_ACCESS_KEY_ID}"
  : "${R2_SECRET_ACCESS_KEY:?falta R2_SECRET_ACCESS_KEY}"
fi

# Salvaguarda: evita restaurar sobre la base del piloto por accidente.
case "$TARGET_DB_URL" in
  *nznwthlsiemerdrmwfxg*)
    echo "ABORTADO: TARGET_DB_URL parece ser la base de PRODUCCIÓN del piloto."
    echo "Usa una base de prueba vacía, nunca producción."
    exit 1 ;;
esac

DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PERMISOS_SQL="$DIR/respaldo/permisos.sql"
ANTES_SQL="$DIR/respaldo/antes-de-restaurar.sql"

TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

if [ -n "${DUMP_LOCAL:-}" ]; then
  echo "== 1/6 Respaldo ya descargado =="
  LATEST="$(basename "$DUMP_LOCAL")"
  PERMISOS="${LATEST%.sql.gz}.permisos.txt"
  echo "== 2/6 Usando $LATEST y su huella de permisos =="
  if [ ! -f "$(dirname "$DUMP_LOCAL")/${PERMISOS}" ]; then
    echo "ABORTADO: falta ${PERMISOS} junto al dump: sin huella no se puede comprobar el candado."
    exit 1
  fi
  cp "$DUMP_LOCAL" "$TMP/${LATEST}"
  cp "$(dirname "$DUMP_LOCAL")/${PERMISOS}" "$TMP/${PERMISOS}"
else
  export AWS_ACCESS_KEY_ID="$R2_ACCESS_KEY_ID"
  export AWS_SECRET_ACCESS_KEY="$R2_SECRET_ACCESS_KEY"
  export AWS_DEFAULT_REGION=auto

  echo "== 1/6 Buscando el respaldo más reciente en R2 =="
  LATEST=$(aws s3 ls "s3://${R2_BUCKET_NAME}/respaldos/" --endpoint-url "$R2_ENDPOINT_URL" \
    | awk '{print $4}' | grep '\.sql\.gz$' | sort | tail -n 1 || true)
  if [ -z "${LATEST:-}" ]; then
    echo "No se encontró ningún respaldo en respaldos/ — ¿ya corrió el respaldo con éxito?"
    exit 1
  fi
  PERMISOS="${LATEST%.sql.gz}.permisos.txt"
  echo "   Más reciente: $LATEST"


  echo "== 2/6 Descargando dump y huella de permisos =="
  aws s3 cp "s3://${R2_BUCKET_NAME}/respaldos/${LATEST}" "$TMP/${LATEST}" \
    --endpoint-url "$R2_ENDPOINT_URL"
  if ! aws s3 cp "s3://${R2_BUCKET_NAME}/respaldos/${PERMISOS}" "$TMP/${PERMISOS}" \
       --endpoint-url "$R2_ENDPOINT_URL"; then
    echo "ABORTADO: falta ${PERMISOS}. Ese respaldo es anterior al 9-dic-2026 y se generó"
    echo "con --no-acl: NO trae el candado y no debe usarse para restaurar producción."
    exit 1
  fi

fi

echo "== 3/6 Cerrando los privilegios por defecto del destino =="
# Sin esto, las tablas nacen abiertas en Supabase y el candado se pierde
# aunque el dump traiga los permisos (ver el archivo para el detalle).
psql "$TARGET_DB_URL" -X -q -v ON_ERROR_STOP=1 -f "$ANTES_SQL"

echo "== 4/6 Restaurando en la base de PRUEBA =="
# Sin ON_ERROR_STOP: en un proyecto Supabase los schemas de la plataforma
# (auth, storage, extensiones…) ya existen y esas líneas dan error esperado.
# Lo que importa se comprueba abajo (huella de permisos + conteos).
# session_replication_role = replica (lo mismo que pide la guía de Supabase
# para restaurar un dump): las tablas de auth YA existen en el proyecto nuevo
# con sus llaves foráneas vivas, y pg_dump carga los datos en orden
# alfabético, así que auth.identities/sessions entran antes que auth.users y
# truenan por FK. Sin esto el primer simulacro restauró los usuarios SIN sus
# identidades: nadie habría podido iniciar sesión. Solo afecta triggers y
# llaves de ESTA carga; los triggers de public se crean después de los datos.
# -b (--echo-errors) agrega la sentencia que falló después de cada ERROR.
{ echo "SET session_replication_role = replica;"; gunzip -c "$TMP/${LATEST}"; } \
  | psql "$TARGET_DB_URL" -X -q -b >/dev/null 2>"$TMP/restaurar.log" || true
ERRORES=$(grep -c '^ERROR' "$TMP/restaurar.log" || true)
echo "   Errores durante la carga: ${ERRORES} (los de auth/storage/extensiones son esperados)."
echo "   Agrupados (veces · error · inicio de la sentencia):"
# Solo la línea ERROR y la primera línea de su STATEMENT. A propósito NO se
# imprimen CONTEXT ni DETAIL: en un COPY fallido traen filas de datos reales
# (correos, montos) y una bitácora no es lugar para eso.
awk '
  /^ERROR:/     { if (err != "") { print err " · (sin sentencia)" }; err = substr($0, 9); next }
  END           { if (err != "") { print err " · (sin sentencia)" } }
  /^STATEMENT:/ {
    st = substr($0, 13, 110)
    # En un COPY el mensaje puede citar el valor de la fila ("invalid input
    # syntax ...: \"<valor>\""): se tapa.
    if (substr(st, 1, 5) == "COPY ") gsub(/"[^"]*"/, "\"…\"", err)
    if (err != "") { print err " · " st }
    err = ""; next
  }
' "$TMP/restaurar.log" | sort | uniq -c | sort -rn || true

echo "== 5/6 Comprobando el candado (permisos, RLS, políticas, SECURITY DEFINER) =="
psql "$TARGET_DB_URL" -X -q -t -A -v ON_ERROR_STOP=1 -f "$PERMISOS_SQL" | tr -d '\r' > "$TMP/permisos_restaurada.txt"
# psql en Windows escribe CRLF: se comparan las dos huellas sin \r.
tr -d '\r' < "$TMP/${PERMISOS}" > "$TMP/permisos_respaldo.txt"
if ! diff -u "$TMP/permisos_respaldo.txt" "$TMP/permisos_restaurada.txt" > "$TMP/permisos.diff"; then
  echo "✗ EL CANDADO NO QUEDÓ IGUAL. Diferencias (- respaldo / + restaurada):"
  cat "$TMP/permisos.diff"
  echo ""
  echo "  Esta restauración NO es segura: hay tablas o funciones con permisos distintos"
  echo "  a los de producción. No la uses como base real."
  exit 1
fi
echo "   ✓ Idéntico a producción ($(wc -l < "$TMP/permisos_respaldo.txt") líneas comparadas)."

echo "== 6/6 Comprobando que llegaron TODAS las filas =="
# Los errores del paso 4 no se pueden revisar a ojo uno por uno (cientos, casi
# todos de schemas de la plataforma). Lo que sí se puede exigir: cada tabla
# trae en el dump un bloque COPY con N filas (una por línea, hasta "\."), y la
# base restaurada debe tener exactamente N. Obligatorio para todo `public`
# (el negocio), brasa_migraciones (sin el registro, db:push se niega a correr)
# y auth.users / auth.identities (sin ellos nadie puede entrar y perfil queda
# huérfano). El resto de auth/storage/realtime es de la plataforma: el
# proyecto nuevo trae lo suyo, solo se informa.
bash "$DIR/respaldo/filas-del-dump.sh" "$TMP/${LATEST}" > "$TMP/filas_dump.tsv"
if [ ! -s "$TMP/filas_dump.tsv" ]; then
  echo "✗ El dump no trae ningún bloque COPY: no hay datos que comprobar."
  exit 1
fi
{
  sep=""
  while IFS=$'\t' read -r tabla _; do
    lit=${tabla//\'/\'\'}
    # Si la tabla no existe en la base nueva (p. ej. una tabla de la
    # plataforma de otra versión) sale vacío en vez de tronar la consulta.
    printf "%sselect '%s', case when to_regclass('%s') is not null then (xpath('/row/c/text()', query_to_xml('select count(*) as c from %s', false, true, '')))[1]::text end\n" \
      "$sep" "$lit" "$lit" "${lit}"
    sep="union all "
  done < "$TMP/filas_dump.tsv"
  echo ";"
} > "$TMP/contar.sql"
psql "$TARGET_DB_URL" -X -q -t -A -F $'\t' -v ON_ERROR_STOP=1 -f "$TMP/contar.sql" \
  | tr -d '\r' > "$TMP/filas_restaurada.tsv"

FALTAN=0
INFORMATIVAS=0
TABLAS=0
FILAS=0
while IFS=$'\t' read -r tabla esperado; do
  real=$(awk -F'\t' -v t="$tabla" '$1 == t { print $2 }' "$TMP/filas_restaurada.tsv")
  case "$tabla" in
    public.*|brasa_migraciones.*|auth.users|auth.identities) obligatoria=1 ;;
    *) obligatoria=0 ;;
  esac
  if [ "$obligatoria" = 1 ]; then
    TABLAS=$((TABLAS + 1))
    FILAS=$((FILAS + esperado))
  fi
  if [ "${real:-x}" != "$esperado" ]; then
    if [ "$obligatoria" = 1 ]; then
      echo "   ✗ $tabla: el respaldo trae $esperado filas y se restauraron ${real:-?}"
      FALTAN=$((FALTAN + 1))
    else
      echo "   · $tabla (plataforma): respaldo $esperado, base nueva ${real:-?} — informativo"
      INFORMATIVAS=$((INFORMATIVAS + 1))
    fi
  fi
done < "$TMP/filas_dump.tsv"

if [ "$FALTAN" -gt 0 ]; then
  echo ""
  echo "✗ $FALTAN tabla(s) del negocio o de usuarios no quedaron completas."
  echo "  Esta restauración NO sirve como base real. Revisa los errores del paso 4."
  exit 1
fi
echo "   ✓ $TABLAS tablas (public, migraciones y usuarios) con sus $FILAS filas, igual que el respaldo."
for t in public.venta public.producto public.turno public.perfil auth.users; do
  awk -F'\t' -v t="$t" '$1 == t { printf "     %-16s %s\n", $1, $2 }' "$TMP/filas_dump.tsv"
done

echo ""
echo "✓ Restauración de prueba COMPLETADA: todas las filas cargadas y candado idéntico al de producción."
echo "  Borra la base de prueba cuando termines."
