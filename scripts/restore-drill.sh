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

export AWS_ACCESS_KEY_ID="$R2_ACCESS_KEY_ID"
export AWS_SECRET_ACCESS_KEY="$R2_SECRET_ACCESS_KEY"
export AWS_DEFAULT_REGION=auto

echo "== 1/4 Buscando el respaldo más reciente en R2 =="
LATEST=$(aws s3 ls "s3://${R2_BUCKET_NAME}/respaldos/" --endpoint-url "$R2_ENDPOINT_URL" \
  | sort | tail -n 1 | awk '{print $4}')
if [ -z "${LATEST:-}" ]; then
  echo "No se encontró ningún respaldo en respaldos/ — ¿ya corrió el workflow con éxito?"
  exit 1
fi
echo "   Más reciente: $LATEST"

TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

echo "== 2/4 Descargando =="
aws s3 cp "s3://${R2_BUCKET_NAME}/respaldos/${LATEST}" "$TMP/${LATEST}" \
  --endpoint-url "$R2_ENDPOINT_URL"

echo "== 3/4 Restaurando en la base de PRUEBA =="
gunzip -c "$TMP/${LATEST}" | psql "$TARGET_DB_URL" >/dev/null

echo "== 4/4 Verificación rápida (conteos) =="
psql "$TARGET_DB_URL" -c "select 'venta' as tabla, count(*) as filas from public.venta \
 union all select 'producto', count(*) from public.producto \
 union all select 'turno', count(*) from public.turno;"

echo ""
echo "✓ Restauración de prueba COMPLETADA. Revisa los conteos de arriba:"
echo "  si tienen datos coherentes, el respaldo es válido y restaurable."
echo "  Borra la base de prueba cuando termines."
