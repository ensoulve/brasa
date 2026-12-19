# ============================================================================
# ENSOULVE Brasa — Da de alta en el Programador de tareas de Windows los dos
# trabajos que antes hacía GitHub Actions (hasta el 18-dic-2026):
#   * "Brasa - respaldo de la base": cada 4 horas (respaldar.mjs).
#   * "Brasa - simulacro de restauración": los lunes a las 09:00
#     (simulacro.mjs; antes era mensual, pero tarda segundos).
#
# Uso (PowerShell normal, sin administrador, desde la raíz del repo):
#   powershell -ExecutionPolicy Bypass -File scripts\respaldo\instalar-tarea.ps1
#
# Correrlo otra vez reemplaza las tareas (sirve para cambiar la frecuencia).
#
# Cada tarea corre `node --env-file=.env.local scripts\respaldo\<script>.mjs`
# en la carpeta del repo. Corre solo con la sesión de Windows iniciada (así no
# hay que guardar la contraseña de Windows en la tarea). Si la PC estaba
# apagada o dormida a la hora, corre en cuanto se pueda (StartWhenAvailable),
# así que al prenderla se pone al corriente. Si una falla, sale una
# notificación de Windows (avisar.mjs) y queda en .respaldos\<trabajo>.log.
# ============================================================================
$ErrorActionPreference = "Stop"

$repo = (Resolve-Path (Join-Path $PSScriptRoot "..\..")).Path
$node = (Get-Command node -ErrorAction Stop).Source

$ajustes = New-ScheduledTaskSettingsSet `
  -StartWhenAvailable `
  -RunOnlyIfNetworkAvailable `
  -AllowStartIfOnBatteries `
  -DontStopIfGoingOnBatteries `
  -ExecutionTimeLimit (New-TimeSpan -Hours 1) `
  -MultipleInstances IgnoreNew

$usuario = New-ScheduledTaskPrincipal -UserId "$env:USERDOMAIN\$env:USERNAME" -LogonType Interactive -RunLevel Limited

function Registrar($nombre, $script, $disparador, $descripcion) {
  $accion = New-ScheduledTaskAction -Execute $node `
    -Argument "--env-file=.env.local scripts\respaldo\$script" `
    -WorkingDirectory $repo
  Register-ScheduledTask -TaskName $nombre -Action $accion -Trigger $disparador `
    -Settings $ajustes -Principal $usuario -Force -Description $descripcion | Out-Null
  Write-Host "Tarea '$nombre' lista."
}

# Empieza hoy a las 00:00 y se repite cada 4 h sin fin (00, 04, 08, 12, 16, 20).
Registrar "Brasa - respaldo de la base" "respaldar.mjs" `
  (New-ScheduledTaskTrigger -Once -At (Get-Date).Date -RepetitionInterval (New-TimeSpan -Hours 4)) `
  "Respaldo de Supabase a Cloudflare R2 (ENSOULVE Brasa). Ver scripts\respaldo\respaldar.mjs."

Registrar "Brasa - simulacro de restauración" "simulacro.mjs" `
  (New-ScheduledTaskTrigger -Weekly -DaysOfWeek Monday -At "09:00") `
  "Restaura el último respaldo en un Postgres desechable y comprueba candado y filas (ENSOULVE Brasa). Ver scripts\respaldo\simulacro.mjs."

Write-Host "Probar ya: Start-ScheduledTask -TaskName 'Brasa - respaldo de la base'"
