# Resumen de Auditoría (Codex) - Correcciones Implementadas

Este documento detalla las acciones correctivas aplicadas a partir de los hallazgos de seguridad, configuración y arquitectura detectados en la auditoría de Codex.

## 1. Backup de producción versionado en Git
* **Hallazgo**: El archivo `respaldos_brasa_prod_20260706_212711.sql.gz` fue trackeado por error y subido al repositorio en el commit `ddc6570`.
* **Rama**: `fix/remove-prod-backup`
* **Acciones**:
  - Se eliminó el archivo del índice de Git.
  - Se agregó `*.sql.gz` y `respaldos*.sql.gz` a `.gitignore`.
  - Se ejecutó una **purga completa de historial** en todas las ramas (`git filter-branch`) para eliminar cualquier rastro del archivo en los commits anteriores.
  - Se forzó el push (`git push --force --all`) al remoto para reflejar la purga.
  - Se inspeccionó el archivo internamente y se comprobó que era un volcado *solo de esquema* (sin datos reales de usuarios, ni contraseñas, ni secretos), reduciendo drásticamente la severidad del impacto.
  - Se eliminó físicamente el archivo del disco local.

## 2. Bypass de rol en Panel por Server Actions
* **Hallazgo**: Las funciones `resumenHoy()` y `turnoActual()` de `src/lib/panel/actions.ts` no validaban activamente el rol de quien las invocaba, asumiendo que la página del panel ya estaba protegida. Esto permitía a un `cajero` saltarse la interfaz e invocar las acciones directo por red para ver métricas restringidas.
* **Rama**: `fix/panel-action-role-bypass`
* **Acciones**:
  - Se importó `requireRol` desde el Data Access Layer de autorización.
  - Se inyectó `await requireRol("dueno_admin")` al inicio de ambas Server Actions para bloquear la ejecución y forzar que el backend valide el rol en cada invocación.

## 3. Fallo en `next build` por tipos stale (rutas eliminadas)
* **Hallazgo**: La configuración de Typescript incluía el directorio `.next/dev/types/**/*.ts`, lo que causaba que `next build` cargara tipos huérfanos/residuales de sesiones previas de `dev` (como rutas de `/clientes` ya eliminadas), haciendo fallar el chequeo de tipos estricto.
* **Rama**: `fix/tsconfig-stale-types`
* **Acciones**:
  - Se eliminó la ruta `".next/dev/types/**/*.ts"` del arreglo `include` en `tsconfig.json`.

## 4. ESLint escaneando directorios de Worktrees generados
* **Hallazgo**: El comando `npm run lint` estaba analizando los builds residuales (`.next/`) dentro del directorio oculto `.claude/worktrees/`, provocando falsos positivos en el CI/CLI.
* **Rama**: `fix/eslint-ignore-worktrees`
* **Acciones**:
  - Se actualizó `eslint.config.mjs` para añadir la regla de exclusión `".claude/**"` al arreglo `globalIgnores`.

## 5. Seed con credenciales conocidas y riesgo de ejecución en producción
* **Hallazgo**: El script `scripts/seed-users.mjs` tenía usuarios y contraseñas fijadas (`BrasaPiloto#2026`). Adicionalmente, si el archivo `.env.local` estaba apuntando a producción, ejecutar accidentalmente `npm run db:seed` habría recreado cuentas y sobrescrito las contraseñas en el entorno real.
* **Rama**: `fix/seed-prod-protection`
* **Acciones**:
  - Se eliminaron las credenciales quemadas en código. El script ahora toma la contraseña obligatoriamente desde `process.env.SEED_ADMIN_PASSWORD`.
  - Se añadió una guarda de seguridad que interrumpe la ejecución con `process.exit(1)` si la URL apunta a `.supabase.co` (nube), a menos que se invoque pasando una confirmación explícita mediante la variable de entorno `I_KNOW_THIS_IS_PROD=true`.

## 6. Prefijo responsive prohibido en componente Input
* **Hallazgo**: El componente base `Input` usaba la clase responsiva `md:text-sm`, lo que viola la regla del proyecto de no utilizar prefijos responsivos en Tailwind (`AGENTS.md`).
* **Rama**: `fix/input-responsive-prefix`
* **Acciones**:
  - Se eliminó el prefijo `md:text-sm` del archivo `src/components/ui/input.tsx`.
  - Se dejó el tamaño fijo en `text-base` de forma global para prevenir la falla del compilador con clases responsivas y para evitar el zoom automático en los dispositivos iOS al interactuar con el campo de texto.

## 7. Falta validación explícita de rol en RPC `abrir_turno`
* **Hallazgo**: La función SQL `abrir_turno` exigía el tenant pero no validaba que el usuario activo tuviera el rol operativo necesario (`cajero` o `dueno_admin`), permitiendo a usuarios con otros roles (o sin rol válido) abrir un turno.
* **Rama**: `fix/rpc-abrir-turno-rol`
* **Acciones**:
  - Se creó una nueva migración `20260707000001_abrir_turno_rol.sql` que inyecta la validación de rol `has_rol('cajero') or has_rol('dueno_admin')` lanzando `insufficient_privilege` si falla.
  - Se actualizaron las pruebas automatizadas en `rls_isolation.sql` para poblar correctamente las tablas `auth.users`, `perfil`, `rol` y `usuario_rol` de prueba.
  - Se agregó una prueba negativa automatizada garantizando que si un usuario autenticado pero sin rol intenta invocar `abrir_turno`, recibe el error esperado (`insufficient_privilege`).
  - Se verificó que todas las aserciones de aislamiento pasan exitosamente localmente.

## 8. Fallo en tests de `agente-go` por Go ausente en el PATH
* **Hallazgo**: El comando `go test ./...` en `agente-go` fallaba porque el ejecutable de Go no estaba configurado globalmente en el PATH del sistema (usando en su lugar un toolchain portable para compilar).
* **Rama**: `fix/agente-go-test-path`
* **Acciones**:
  - Se creó un script de PowerShell (`agente-go/test.ps1`) que replica la lógica de resolución del toolchain portable (`C:\Users\jesus\go-sdk\go\bin\go.exe`) utilizada por `build.ps1`.
  - Se agregó el script `test:agente` al `package.json` raíz (`"test:agente": "powershell -ExecutionPolicy Bypass -File agente-go/test.ps1"`).
  - Se verificó que `npm run test:agente` ejecuta exitosamente todas las pruebas (incluidas `mock-impresora` y `agente`) sin depender de configuración global adicional.
