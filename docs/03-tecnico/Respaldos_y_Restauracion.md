# ENSOULVE Brasa — Respaldos y Restauración de Base de Datos

*Estrategia de respaldos offsite, mantenimiento del plan gratuito y guía de restauración. Fecha: 6 de julio de 2026.*

---

## 1. Estrategia de Respaldos

Para cumplir con el requisito de confiabilidad "no se pierde la información" en el piloto, los respaldos se generan fuera del servidor de base de datos de manera automatizada:
- **Frecuencia**: Cada hora (`0 * * * *`).
- **Ubicación**: Un bucket seguro en **Cloudflare R2** (offsite, almacenamiento triple replicado, costo $0 por debajo de 10 GB).
- **Proceso**: Un workflow de GitHub Actions (`.github/workflows/respaldo.yml`) ejecuta `pg_dump` con compresión `gzip` y lo sube de forma directa y cifrada a R2 usando su API compatible con S3.
- **Formato de archivo**: `respaldos/brasa_prod_YYYYMMDD_HHMMSS.sql.gz`

### Versión del Motor PostgreSQL (v17)
Dado que el servidor de producción de Supabase corre en **PostgreSQL 17.6**, el script de respaldo requiere usar la misma versión de la herramienta de volcado. Para evitar conflictos con el cliente de Postgres v16 que viene preinstalado por defecto en la máquina de GitHub Actions (lo que causaría el error `aborting because of server version mismatch`), el workflow agrega el repositorio oficial de Postgres, instala `postgresql-client-17` y ejecuta el comando usando su **ruta absoluta de instalación**: `/usr/lib/postgresql/17/bin/pg_dump`.

### Prevención de Pausa en Supabase (Plan Free)
Supabase pausa automáticamente los proyectos del plan gratuito si no detecta actividad/conexiones en 7 días.
Dado que la tarea de respaldo se ejecuta cada hora, **la ejecución horaria de `pg_dump` realiza consultas de lectura a todas las tablas del esquema, lo que mantiene el tráfico activo y evita que el proyecto sea pausado por inactividad de por vida**.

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

### Requisitos Previos
- Contar con la herramienta de consola `psql` (del cliente de PostgreSQL v15+).
- Haber descargado el archivo de respaldo (`.sql.gz`) de Cloudflare R2.

### Procedimiento de Restauración
Para restaurar el respaldo de forma limpia sobre una base de datos destino, ejecuta en tu terminal:

```bash
# 1. Descomprimir e inyectar el dump directo en la base de datos destino
gunzip -c brasa_prod_YYYYMMDD_HHMMSS.sql.gz | psql "TU_CADENA_DE_CONEXION_DESTINO"
```

> [!IMPORTANT]
> El respaldo se genera usando las banderas `--no-owner` y `--no-acl` en `pg_dump`. Esto significa que el dump **no contiene instrucciones de pertenencia de roles ni permisos restrictivos**, haciendo que la restauración sea compatible con cualquier usuario administrador en un entorno local o de pruebas sin provocar fallos de privilegios.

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
