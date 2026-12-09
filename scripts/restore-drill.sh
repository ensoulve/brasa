#!/usr/bin/env bash
# ============================================================================
# ENSOULVE Brasa — Prueba de restauración de respaldo ("restore drill")
#
# Descarga el dump MÁS RECIENTE de Cloudflare R2 y lo restaura en una base de
# PRUEBA (NUNCA en producción), para confirmar que los respaldos son usables.
# Un respaldo que nunca se ha restaurado es una esperanza, no un respaldo.
#
# Requiere en el entorno (los mismos secrets del workflow respaldo.yml):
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

: "${R2_ENDPOINT_URL:?falta R2_ENDPOINT_URL}"
: "${R2_BUCKET_NAME:?falta R2_BUCKET_NAME}"
: "${R2_ACCESS_KEY_ID:?falta R2_ACCESS_KEY_ID}"
: "${R2_SECRET_ACCESS_KEY:?falta R2_SECRET_ACCESS_KEY}"
: "${TARGET_DB_URL:?falta TARGET_DB_URL (base de PRUEBA, NO producción)}"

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

export AWS_ACCESS_KEY_ID="$R2_ACCESS_KEY_ID"
export AWS_SECRET_ACCESS_KEY="$R2_SECRET_ACCESS_KEY"
export AWS_DEFAULT_REGION=auto

echo "== 1/6 Buscando el respaldo más reciente en R2 =="
LATEST=$(aws s3 ls "s3://${R2_BUCKET_NAME}/respaldos/" --endpoint-url "$R2_ENDPOINT_URL" \
  | awk '{print $4}' | grep '\.sql\.gz$' | sort | tail -n 1 || true)
if [ -z "${LATEST:-}" ]; then
  echo "No se encontró ningún respaldo en respaldos/ — ¿ya corrió el workflow con éxito?"
  exit 1
fi
PERMISOS="${LATEST%.sql.gz}.permisos.txt"
echo "   Más reciente: $LATEST"

TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

echo "== 2/6 Descargando dump y huella de permisos =="
aws s3 cp "s3://${R2_BUCKET_NAME}/respaldos/${LATEST}" "$TMP/${LATEST}" \
  --endpoint-url "$R2_ENDPOINT_URL"
if ! aws s3 cp "s3://${R2_BUCKET_NAME}/respaldos/${PERMISOS}" "$TMP/${PERMISOS}" \
     --endpoint-url "$R2_ENDPOINT_URL"; then
  echo "ABORTADO: falta ${PERMISOS}. Ese respaldo es anterior al 9-dic-2026 y se generó"
  echo "con --no-acl: NO trae el candado y no debe usarse para restaurar producción."
  exit 1
fi

echo "== 3/6 Cerrando los privilegios por defecto del destino =="
# Sin esto, las tablas nacen abiertas en Supabase y el candado se pierde
# aunque el dump traiga los permisos (ver el archivo para el detalle).
psql "$TARGET_DB_URL" -X -q -v ON_ERROR_STOP=1 -f "$ANTES_SQL"

echo "== 4/6 Restaurando en la base de PRUEBA =="
# Sin ON_ERROR_STOP: en un proyecto Supabase los schemas de la plataforma
# (auth, storage, extensiones…) ya existen y esas líneas dan error esperado.
# Lo que importa se comprueba abajo (huella de permisos + conteos).
gunzip -c "$TMP/${LATEST}" | psql "$TARGET_DB_URL" -X -q >/dev/null 2>"$TMP/restaurar.log" || true
ERRORES=$(grep -c 'ERROR' "$TMP/restaurar.log" || true)
echo "   Errores durante la carga: ${ERRORES} (revisa abajo; los de auth/storage/extensiones son esperados)"
grep 'ERROR' "$TMP/restaurar.log" | head -n 30 || true

echo "== 5/6 Comprobando el candado (permisos, RLS, políticas, SECURITY DEFINER) =="
psql "$TARGET_DB_URL" -X -q -t -A -v ON_ERROR_STOP=1 -f "$PERMISOS_SQL" > "$TMP/permisos_restaurada.txt"
if ! diff -u "$TMP/${PERMISOS}" "$TMP/permisos_restaurada.txt" > "$TMP/permisos.diff"; then
  echo "✗ EL CANDADO NO QUEDÓ IGUAL. Diferencias (- respaldo / + restaurada):"
  cat "$TMP/permisos.diff"
  echo ""
  echo "  Esta restauración NO es segura: hay tablas o funciones con permisos distintos"
  echo "  a los de producción. No la uses como base real."
  exit 1
fi
echo "   ✓ Idéntico a producción ($(wc -l < "$TMP/${PERMISOS}") líneas comparadas)."

echo "== 6/6 Verificación rápida (conteos) =="
psql "$TARGET_DB_URL" -X -c "select 'venta' as tabla, count(*) as filas from public.venta \
 union all select 'producto', count(*) from public.producto \
 union all select 'turno', count(*) from public.turno;"

echo ""
echo "✓ Restauración de prueba COMPLETADA: datos cargados y candado idéntico al de producción."
echo "  Si los conteos son coherentes, el respaldo es válido y restaurable."
echo "  Borra la base de prueba cuando termines."
