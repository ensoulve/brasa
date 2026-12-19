// Aviso visible en la PC cuando falla un trabajo programado (respaldo o
// simulacro). Sustituye al correo que mandaba GitHub Actions al fallar un
// workflow. En Windows muestra una notificación del sistema; en otro sistema
// solo deja el mensaje en la consola (la bitácora ya lo guarda).
//
// Nunca truena: un aviso que falla no debe tapar el error original.
import { spawnSync } from "node:child_process";

export function avisar(titulo, mensaje) {
  if (process.platform !== "win32") return;
  // Texto como variables de entorno, no dentro del script: así no hay que
  // escapar comillas y un mensaje de error no puede inyectar PowerShell.
  const ps = `
$ErrorActionPreference = 'Stop'
[Windows.UI.Notifications.ToastNotificationManager, Windows.UI.Notifications, ContentType = WindowsRuntime] | Out-Null
[Windows.Data.Xml.Dom.XmlDocument, Windows.Data.Xml.Dom.XmlDocument, ContentType = WindowsRuntime] | Out-Null
$xml = [Windows.UI.Notifications.ToastNotificationManager]::GetTemplateContent([Windows.UI.Notifications.ToastTemplateType]::ToastText02)
$textos = $xml.GetElementsByTagName('text')
$textos.Item(0).AppendChild($xml.CreateTextNode($env:AVISO_TITULO)) | Out-Null
$textos.Item(1).AppendChild($xml.CreateTextNode($env:AVISO_MENSAJE)) | Out-Null
$app = '{1AC14E77-02E7-4E5D-B744-2EB1AE5198B7}\\WindowsPowerShell\\v1.0\\powershell.exe'
[Windows.UI.Notifications.ToastNotificationManager]::CreateToastNotifier($app).Show([Windows.UI.Notifications.ToastNotification]::new($xml))
`;
  try {
    spawnSync("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", ps], {
      env: { ...process.env, AVISO_TITULO: titulo, AVISO_MENSAJE: mensaje.slice(0, 250) },
      windowsHide: true,
      timeout: 15_000,
    });
  } catch {
    // sin aviso; el error ya quedó en la bitácora
  }
}
