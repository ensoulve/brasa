# ENSOULVE Brasa — Respaldos y Restauración de Base de Datos

*Estrategia de respaldos offsite, mantenimiento del plan gratuito y guía de restauración. Escrito el 6 de julio de 2026; actualizado el 9 de diciembre de 2026 (respaldo con permisos, huella del candado y simulacro mensual, tras la auditoría).*

---

## 1. Estrategia de Respaldos

Para cumplir con el requisito de confiabilidad "no se pierde la información" en el piloto, los respaldos se generan fuera del servidor de base de datos de manera automatizada:
- **Frecuencia**: Cada 4 horas (`0 */4 * * *`, desde el 19-ago-2026; antes cada hora, y eso agotaba el cupo gratuito de minutos de GitHub Actions). También se puede correr a mano desde Actions → "Respaldo de Base de Datos y Mantenimiento" → Run workflow.
- **Ubicación**: Un bucket seguro en **Cloudflare R2** (offsite, almacenamiento triple replicado, costo $0 por debajo de 10 GB).
- **Proceso**: Un workflow de GitHub Actions (`.github/workflows/respaldo.yml`) ejecuta `pg_dump` con compresión `gzip` y lo sube de forma directa y cifrada a R2 usando su API compatible con S3.
- **Formato de archivo**: `respaldos/brasa_prod_YYYYMMDD_HHMMSS.sql.gz` y, junto a él, `respaldos/brasa_prod_YYYYMMDD_HHMMSS.permisos.txt` (la huella del candado, ver §3).
- **Permisos incluidos**: el dump se genera con `--no-owner` pero **sin `--no-acl`**: trae los GRANT/REVOKE que dejan las tablas de dinero (`venta`, `pago`, `turno`, `movimiento_*`, `producto.existencia`…) escribibles solo por sus funciones. El workflow falla si el dump no trae el GRANT de `public.venta` (guardia contra regresar `--no-acl`).
- **Huella del candado**: el mismo workflow corre `scripts/respaldo/permisos.sql` contra la base y sube el resultado: privilegios por tabla y por columna, EXECUTE de funciones, SECURITY DEFINER + `search_path`, RLS, políticas, schemas y privilegios por defecto.
- **Simulacro mensual**: `.github/workflows/simulacro-respaldo.yml` corre el día 1 de cada mes (y a mano) y restaura el respaldo más reciente en una base desechable (`supabase db start`, CLI fijo en 3.4.0). Pasa solo si la huella del candado sale idéntica y si llegaron todas las filas de `public`, `brasa_migraciones`, `auth.users` y `auth.identities`. Primera corrida verde: 9-dic-2026.

### Versión del Motor PostgreSQL (v17)
Dado que el servidor de producción de Supabase corre en **PostgreSQL 17.6**, el script de respaldo requiere usar la misma versión de la herramienta de volcado. Para evitar conflictos con el cliente de Postgres v16 que viene preinstalado por defecto en la máquina de GitHub Actions (lo que causaría el error `aborting because of server version mismatch`), el workflow agrega el repositorio oficial de Postgres, instala `postgresql-client-17` y ejecuta el comando usando su **ruta absoluta de instalación**: `/usr/lib/postgresql/17/bin/pg_dump`.

### Prevención de Pausa en Supabase (Plan Free)
Supabase pausa automáticamente los proyectos del plan gratuito si no detecta actividad/conexiones en 7 días.
Como el respaldo corre cada 4 horas, **cada `pg_dump` lee todas las tablas y mantiene el proyecto activo**, muy por debajo del límite de 7 días.

---

## 2. Configuración de Secretos en GitHub

Para que la automatización de respaldos funcione, debes añadir los siguientes secretos en la configuración de tu repositorio de GitHub (**Settings → Secrets and variables → Actions → Repository secrets**):

| Secreto | Descripción | Ejemplo / Formato |
|---|---|---|
| `SUPABASE_DB_URL` | Cadena de conexión del **Session Pooler (IPv4 en puerto 5432)** de Supabase. **OJO**: No usar la dirección de conexión directa (IPv6) ya que GitHub Actions no soporta IPv6 nativo y fallará con `Network is unreachable`. Tampoco usar el Transaction pooler (puerto 6543) ya que `pg_dump` requiere mantener la sesión de metadatos abierta. | `postgresql://postgres.[id]:[pass]@aws-1-us-west-1.pooler.supabase.com:5432/postgres` |
| `R2_ACCESS_KEY_ID` | Access Key ID del token de API de tu cuenta de Cloudflare R2. | `a1b2c3d4e5f6...` |
| `R2_SECRET_ACCESS_KEY` | Secret Access Key del token de API de tu cuenta de Cloudflare R2. | `g7h8i9j0k1l2...` |
| `R2_ENDPOINT_URL` | URL del endpoint de S3 para Cloudflare R2 de tu cuenta. | `https://<account-id>.r2.cloudflarestorage.com` |
| `R2_BUCKET_NAME` | Nombre del bucket creado en Cloudflare R2 para los respaldos. | `ensoulve-brasa-respaldos` |

---

## 3. Guía de Restauración de Datos

Si necesitas restaurar un respaldo en una base de datos de desarrollo local, o recrear la base de producción en caso de un siniestro grave, sigue esta secuencia.

> [!WARNING]
> **Nunca restaures con un simple `gunzip | psql`.** En un proyecto de Supabase toda tabla nueva de `public` nace con escritura para `anon`/`authenticated` (privilegios por defecto de la plataforma). pg_dump escribe los GRANT que la tabla sí tenía, pero no un REVOKE de lo que el destino regala al crearla: restaurar así deja `venta`, `pago`, `turno` y demás abiertas a escritura directa. Los respaldos anteriores al 9-dic-2026 se hicieron con `--no-acl` y no traen permisos ni huella: no sirven para restaurar producción.

### Requisitos Previos
- `psql` del cliente de PostgreSQL 17 (el de la base de producción).
- El respaldo (`.sql.gz`) **y su huella** (`.permisos.txt`) descargados de Cloudflare R2.

### Procedimiento de Restauración

```bash
DESTINO="cadena de conexión de la base destino"

# 1. Cerrar los privilegios por defecto del destino ANTES de cargar.
#    (Los ALTER DEFAULT PRIVILEGES del final del dump los dejan como en origen.)
psql "$DESTINO" -X -v ON_ERROR_STOP=1 -f scripts/respaldo/antes-de-restaurar.sql

# 2. Cargar el dump en modo réplica (como pide la guía de Supabase): sin esto,
#    auth.identities entra antes que auth.users, truena por su llave foránea
#    y nadie puede iniciar sesión.
{ echo "SET session_replication_role = replica;"; gunzip -c brasa_prod_YYYYMMDD_HHMMSS.sql.gz; } \
  | psql "$DESTINO" -X -q

# 3. Comparar la huella del candado: no debe haber NINGUNA diferencia.
psql "$DESTINO" -X -A -t -f scripts/respaldo/permisos.sql > restaurada.permisos.txt
diff brasa_prod_YYYYMMDD_HHMMSS.permisos.txt restaurada.permisos.txt
```

En un proyecto de Supabase el paso 2 imprime cientos de errores esperados (schemas y funciones de la plataforma que ya existen, `permission denied for schema auth`). Entre ellos se puede esconder un COPY de una tabla del negocio que falló, así que también hay que comparar las filas: `scripts/respaldo/filas-del-dump.sh` cuenta las de cada tabla del dump.

**Lo más seguro es usar el mismo script del simulacro**, que hace los tres pasos, compara las filas y se niega a apuntar a la base del piloto:

```bash
R2_ENDPOINT_URL=... R2_BUCKET_NAME=... R2_ACCESS_KEY_ID=... R2_SECRET_ACCESS_KEY=... \
TARGET_DB_URL="base de prueba vacía" bash scripts/restore-drill.sh
```

---

## 4. Política de Retención y Costo $0

Para evitar acumular miles de archivos de respaldo a lo largo del año y superar el límite gratuito de Cloudflare R2 (10 GB de almacenamiento), se debe configurar una política de ciclo de vida del bucket en el panel de Cloudflare:

1. Ve a tu panel de **Cloudflare → R2 → Bucket (ensoulve-brasa-respaldos) → Settings**.
2. Desplázate hasta **Lifecycle Rules** (Reglas de ciclo de vida) y haz clic en **Add Rule**.
3. Configura la regla:
   - **Name**: `Borrar dumps antiguos`
   - **Prefix/Path**: `respaldos/`
   - **Action**: *Delete object* (Eliminar objeto).
   - **Age**: `30` días (los respaldos con más de 30 días de antigüedad se eliminarán solos automáticamente).
4. Guarda la regla. Esto mantendrá el espacio total utilizado por debajo de **1 GB**, garantizando que el servicio sea **100% gratuito** permanentemente.
