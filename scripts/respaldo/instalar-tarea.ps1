# ============================================================================
# ENSOULVE Brasa — Da de alta el respaldo automático en el Programador de
# tareas de Windows (cada 4 horas). Sustituye al cron de GitHub Actions.
#
# Uso (PowerShell normal, sin administrador, desde la raíz del repo):
#   powershell -ExecutionPolicy Bypass -File scripts\respaldo\instalar-tarea.ps1
#
# Correrlo otra vez reemplaza la tarea (sirve para cambiar la frecuencia).
#
# Qué hace la tarea: `node --env-file=.env.local scripts\respaldo\respaldar.mjs`
# en la carpeta del repo. Corre solo con la sesión de Windows iniciada (así no
# hay que guardar la contraseña de Windows en la tarea). Si la PC estaba
# apagada o dormida a la hora, corre en cuanto se pueda (StartWhenAvailable),
# así que al prenderla se pone al corriente con un respaldo.
# Bitácora: .respaldos\respaldo.log
# ============================================================================
$ErrorActionPreference = "Stop"

$repo = (Resolve-Path (Join-Path $PSScriptRoot "..\..")).Path
$node = (Get-Command node -ErrorAction Stop).Source
$nombre = "Brasa - respaldo de la base"

$accion = New-ScheduledTaskAction -Execute $node `
  -Argument "--env-file=.env.local scripts\respaldo\respaldar.mjs" `
  -WorkingDirectory $repo

# Empieza hoy a las 00:00 y se repite cada 4 h sin fin (00, 04, 08, 12, 16, 20).
$disparador = New-ScheduledTaskTrigger -Once -At (Get-Date).Date -RepetitionInterval (New-TimeSpan -Hours 4)

$ajustes = New-ScheduledTaskSettingsSet `
  -StartWhenAvailable `
  -RunOnlyIfNetworkAvailable `
  -AllowStartIfOnBatteries `
  -DontStopIfGoingOnBatteries `
  -ExecutionTimeLimit (New-TimeSpan -Hours 1) `
  -MultipleInstances IgnoreNew

$usuario = New-ScheduledTaskPrincipal -UserId "$env:USERDOMAIN\$env:USERNAME" -LogonType Interactive -RunLevel Limited

Register-ScheduledTask -TaskName $nombre -Action $accion -Trigger $disparador `
  -Settings $ajustes -Principal $usuario -Force `
  -Description "Respaldo de Supabase a Cloudflare R2 (ENSOULVE Brasa). Ver scripts\respaldo\respaldar.mjs." | Out-Null

Write-Host "Tarea '$nombre' lista. Corre cada 4 h desde $repo."
Write-Host "Probarla ya: Start-ScheduledTask -TaskName '$nombre'"
