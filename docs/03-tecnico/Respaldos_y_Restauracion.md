# ENSOULVE Brasa — Respaldos y Restauración de Base de Datos

*Estrategia de respaldos offsite, mantenimiento del plan gratuito y guía de restauración. Escrito el 6 de julio de 2026; actualizado el 9 de diciembre de 2026 (respaldo con permisos, huella del candado y simulacro, tras la auditoría) y el 18 de diciembre de 2026 (el respaldo y el simulacro salen de GitHub Actions y corren en la PC de Abraham).*

---

## 1. Estrategia de Respaldos

Para cumplir con el requisito de confiabilidad "no se pierde la información" en el piloto, los respaldos se generan fuera del servidor de base de datos de manera automatizada.

**Dónde corre (desde el 18-dic-2026):** en la PC de Abraham, con el Programador de tareas de Windows. Hasta ese día corría en GitHub Actions (`respaldo.yml`); GitHub dejó de arrancar trabajos por un cobro fallido y la decisión de Abraham fue **no pagar nada por ahora** (ni GitHub ni el plan Workers de Cloudflare, que habría permitido correrlo en un contenedor). Los workflows se borraron del repo; siguen en el historial de git.

- **Frecuencia**: cada 4 horas (00, 04, 08, 12, 16 y 20, hora de la PC) **mientras la sesión de Windows esté iniciada**. Si la PC estaba apagada o dormida a la hora, la tarea corre en cuanto se pueda (StartWhenAvailable), así que al prenderla se pone al corriente con un respaldo. **Límite aceptado:** con la PC apagada no hay respaldos; la alarma de §1.2 avisa si pasa más de un día.
- **Ubicación**: el bucket privado `ensoulve-brasa-respaldos` de **Cloudflare R2** (offsite, costo $0 por debajo de 10 GB).
- **Proceso**: `scripts/respaldo/respaldar.mjs` (tarea "Brasa - respaldo de la base") corre `pg_dump` 17 con gzip y sube el resultado con `wrangler r2 object put` (sesión OAuth de `wrangler login` de la cuenta de ENSOULVE). Bitácora: `.respaldos\respaldo.log` en la carpeta del repo.
- **Formato de archivo**: `respaldos/brasa_prod_YYYYMMDD_HHMMSS.sql.gz` y, junto a él, `respaldos/brasa_prod_YYYYMMDD_HHMMSS.permisos.txt` (la huella del candado, ver §3). La fecha del nombre es UTC.
- **Permisos incluidos**: el dump se genera con `--no-owner` pero **sin `--no-acl`**: trae los GRANT/REVOKE que dejan las tablas de dinero (`venta`, `pago`, `turno`, `movimiento_*`, `producto.existencia`…) escribibles solo por sus funciones. El script falla si el dump no trae el GRANT de `public.venta` (guardia contra regresar `--no-acl`).
- **Huella del candado**: el mismo script corre `scripts/respaldo/permisos.sql` contra la base y sube el resultado: privilegios por tabla y por columna, EXECUTE de funciones, SECURITY DEFINER + `search_path`, RLS, políticas, schemas y privilegios por defecto.
- **Simulacro semanal**: `scripts/respaldo/simulacro.mjs` (tarea "Brasa - simulacro de restauración", los lunes a las 09:00) baja el último respaldo que subió la PC, levanta un **Postgres 17 desechable** con los binarios de `PG_BIN` (carpeta temporal, puerto libre; nunca el piloto), le crea los roles de Supabase (`scripts/respaldo/roles-supabase.sql`: pg_dump no guarda roles y sin ellos los GRANT del candado truenan) y corre `scripts/restore-drill.sh`. Pasa solo si la huella del candado sale idéntica y si llegaron todas las filas de `public`, `brasa_migraciones`, `auth.users` y `auth.identities`. Ya no usa `supabase db start` (necesita Docker y la PC no lo tiene). Comprobado el 18-dic-2026 con un dump de la imagen `supabase/postgres` 17 restaurado en un Postgres 17 simple: huella idéntica; y sin los roles, la huella sale distinta y el simulacro falla (control negativo). Bitácora: `.respaldos\simulacro.log`.
- **Si algo falla**: sale una notificación de Windows (`scripts/respaldo/avisar.mjs`) y queda en la bitácora. Antes avisaba el correo de GitHub.

### 1.1 Instalación en la PC (ya hecha el 18-dic-2026)

1. Cliente y servidor de PostgreSQL 17 **sin instalador ni administrador**: el zip de binarios de EnterpriseDB para Windows x64, descomprimido en `C:\Users\jesus\pgsql17` (queda `...\pgsql\bin\pg_dump.exe`). Hoy: 17.12.
2. En `.env.local` del repo: `SUPABASE_DB_URL` (ya estaba), `R2_BUCKET_NAME=ensoulve-brasa-respaldos` y `PG_BIN=C:\Users\jesus\pgsql17\pgsql\bin`.
3. `npx wrangler login` con la cuenta de Cloudflare de ENSOULVE (wrangler renueva la sesión solo).
4. `powershell -ExecutionPolicy Bypass -File scripts\respaldo\instalar-tarea.ps1` (sin administrador; correrlo otra vez reemplaza las tareas). Para quitarlas: `Unregister-ScheduledTask -TaskName 'Brasa - respaldo de la base'` (y la del simulacro).
5. Probar: `Start-ScheduledTask -TaskName 'Brasa - respaldo de la base'` y revisar la última línea de `.respaldos\respaldo.log` ("OK: subido…").

Para mover el respaldo a otra PC se repiten los 5 pasos ahí y se quitan las tareas de la anterior (dos PC respaldando a la vez no rompen nada, solo duplican archivos).

### 1.2 Alarma si los respaldos se atrasan

Cada respaldo exitoso sube además `estado/respaldo.json` (solo `{"subido": "<fecha>"}`) al bucket **público** de descargas `ensoulve-brasa-descargas`. `GET https://brasa.ensoulve.com/api/salud/respaldos` lo lee por su URL pública y responde **503 si el último respaldo tiene más de 26 horas** (200 si no). Un monitor de UptimeRobot sobre esa URL avisa por correo. El límite es de 26 h y no de unas pocas horas porque la PC se apaga de noche: un umbral corto daría una falsa alarma diaria. Se lee por URL pública a propósito: la app no tiene binding al bucket de respaldos, así que un Worker comprometido no podría borrarlos.

### Versión del Motor PostgreSQL (v17)
Supabase corre **PostgreSQL 17**: el `pg_dump` debe ser 17 o se niega (`aborting because of server version mismatch`). `respaldar.mjs` revisa la versión de `pg_dump` y `psql` antes de empezar y truena si alguno es menor a 17.

### Prevención de Pausa en Supabase (Plan Free)
Supabase pausa automáticamente los proyectos del plan gratuito si no detecta actividad/conexiones en 7 días.
Cada `pg_dump` lee todas las tablas y mantiene el proyecto activo. Con el respaldo en la PC esto depende de que la PC se prenda al menos una vez por semana; la alarma de §1.2 avisaría mucho antes.

---

## 2. Credenciales

Ya no hay secretos en GitHub para el respaldo. Todo vive en la PC que respalda:

| Dato | Dónde | Notas |
|---|---|---|
| `SUPABASE_DB_URL` | `.env.local` del repo | Cadena del **Session Pooler (IPv4, puerto 5432)**. No usar la conexión directa (IPv6) ni el Transaction pooler (puerto 6543): `pg_dump` necesita mantener la sesión. |
| `R2_BUCKET_NAME` | `.env.local` | `ensoulve-brasa-respaldos` |
| `PG_BIN` | `.env.local` | Carpeta `bin` del PostgreSQL 17 sin instalador. |
| Acceso a R2 | sesión de `wrangler login` | No hay llaves S3 de R2 guardadas. `scripts/restore-drill.sh` todavía acepta `R2_*` + awscli para correrlo a mano en Linux. |

Los secrets viejos de GitHub (`SUPABASE_DB_URL`, `R2_*`) ya no los usa nada; conviene borrarlos de Settings → Secrets and variables → Actions.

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
