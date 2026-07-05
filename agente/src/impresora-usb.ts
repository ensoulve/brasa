// Transporte agente -> impresora por USB (impresora instalada de Windows, en
// modo RAW). Ver Arquitectura_de_Impresion.md §3.3: no peleamos con drivers
// de USB por marca — si la impresora tiene driver en esa PC, le mandamos el
// ESC-POS crudo por el spooler, y el driver NO lo re-renderiza.
//
// ── Método RAW elegido: spooler de Windows vía PowerShell + P/Invoke a
//    winspool.drv (OpenPrinter -> StartDocPrinter con datatype "RAW" ->
//    WritePrinter -> ...). Es el patrón "RawPrinterHelper" documentado por
//    Microsoft, portado a PowerShell.
//
//    ¿Por qué este y no un addon nativo (`printer`, `@thiagoelg/node-printer`)?
//    - **Empaqueta limpio.** El agente se empaquetará como binario de Windows
//      (Node SEA / pkg, ver §3.1). Un addon nativo (node-gyp / prebuilds) es
//      justo lo que rompe o complica ese empaquetado. Este método NO tiene
//      dependencias nativas: solo lanza `powershell.exe`, que está en TODO
//      Windows. El binario final no lleva nada extra que bundlear.
//    - **RAW de verdad.** El datatype "RAW" del spooler es la garantía de que
//      los bytes ESC-POS llegan VERBATIM a la impresora, sin pasar por el
//      renderizado de texto/gráficos del driver (que los destrozaría).
//    - **Sin drivers por marca.** Usa la impresora ya instalada en Windows por
//      su nombre; funciona con cualquiera que tenga driver en esa PC.
//    Costo aceptado: cada impresión lanza un proceso de PowerShell que compila
//    el P/Invoke con Add-Type (~200-400ms la primera vez en ese proceso). Para
//    un ticket de mostrador es imperceptible frente al spool físico.
//
//    Los bytes van a PowerShell en base64 por variable de entorno (no por
//    archivo temporal ni por la línea de comandos): un ticket pesa < 1 KB, muy
//    por debajo del límite de 32 KB de una variable de entorno en Windows, y
//    así no hay archivo que limpiar ni riesgo de inyección en el comando.
//
// Igual que impresora-red.ts: SOLO manda bytes ya renderizados por escpos.ts
// (no se duplica el render). Rechaza con un Error claro que el servidor
// traduce a 502.

import { execFile } from "node:child_process";
import { Buffer } from "node:buffer";

const TIMEOUT_DEFECTO_MS = 15_000; // incluye el arranque + compilación de PowerShell

// Script de PowerShell que hace el RAW por winspool. Lee el nombre de la
// impresora y los bytes (base64) de variables de entorno, para no meterlos en
// la línea de comandos (sin inyección, sin límite de longitud del comando).
// try/catch con [Console]::Error.WriteLine: escribe el mensaje de error como
// texto plano en stderr, NO como el CLIXML que PowerShell serializa cuando un
// error terminante llega sin capturar al host (eso ensucia el mensaje que la
// app termina viendo en el 502).
const SCRIPT_IMPRIMIR_RAW = String.raw`
$ErrorActionPreference = 'Stop'
# Sin barra de progreso: con stderr redirigido, PowerShell serializa el stream
# de progreso ("Preparando módulos…") como CLIXML a stderr y ensucia el mensaje.
$ProgressPreference = 'SilentlyContinue'
try {
  $printerName = $env:ENSOULVE_RAW_PRINTER
  $dataB64 = $env:ENSOULVE_RAW_DATA_B64
  if ([string]::IsNullOrEmpty($printerName)) { throw 'Falta el nombre de la impresora.' }
  $bytes = [System.Convert]::FromBase64String($dataB64)

  Add-Type -Namespace EnsoulveRaw -Name Spool -MemberDefinition @'
[StructLayout(LayoutKind.Sequential, CharSet = CharSet.Ansi)]
public struct DOCINFOA {
  [MarshalAs(UnmanagedType.LPStr)] public string pDocName;
  [MarshalAs(UnmanagedType.LPStr)] public string pOutputFile;
  [MarshalAs(UnmanagedType.LPStr)] public string pDataType;
}
[DllImport("winspool.Drv", EntryPoint="OpenPrinterA", SetLastError=true, CharSet=CharSet.Ansi)]
public static extern bool OpenPrinter(string src, out IntPtr hPrinter, IntPtr pd);
[DllImport("winspool.Drv", EntryPoint="ClosePrinter", SetLastError=true)]
public static extern bool ClosePrinter(IntPtr hPrinter);
[DllImport("winspool.Drv", EntryPoint="StartDocPrinterA", SetLastError=true, CharSet=CharSet.Ansi)]
public static extern bool StartDocPrinter(IntPtr hPrinter, Int32 level, ref DOCINFOA di);
[DllImport("winspool.Drv", EntryPoint="EndDocPrinter", SetLastError=true)]
public static extern bool EndDocPrinter(IntPtr hPrinter);
[DllImport("winspool.Drv", EntryPoint="StartPagePrinter", SetLastError=true)]
public static extern bool StartPagePrinter(IntPtr hPrinter);
[DllImport("winspool.Drv", EntryPoint="EndPagePrinter", SetLastError=true)]
public static extern bool EndPagePrinter(IntPtr hPrinter);
[DllImport("winspool.Drv", EntryPoint="WritePrinter", SetLastError=true)]
public static extern bool WritePrinter(IntPtr hPrinter, IntPtr pBytes, Int32 dwCount, out Int32 dwWritten);
'@

  $h = [IntPtr]::Zero
  if (-not [EnsoulveRaw.Spool]::OpenPrinter($printerName, [ref]$h, [IntPtr]::Zero)) {
    throw "No se pudo abrir la impresora '$printerName' (revisa el nombre y que esté instalada)."
  }
  try {
    $di = New-Object EnsoulveRaw.Spool+DOCINFOA
    $di.pDocName = 'ENSOULVE Ticket'
    $di.pDataType = 'RAW'
    if (-not [EnsoulveRaw.Spool]::StartDocPrinter($h, 1, [ref]$di)) { throw 'StartDocPrinter falló.' }
    try {
      [void][EnsoulveRaw.Spool]::StartPagePrinter($h)
      $ptr = [System.Runtime.InteropServices.Marshal]::AllocHGlobal($bytes.Length)
      try {
        [System.Runtime.InteropServices.Marshal]::Copy($bytes, 0, $ptr, $bytes.Length)
        $written = 0
        if (-not [EnsoulveRaw.Spool]::WritePrinter($h, $ptr, $bytes.Length, [ref]$written)) { throw 'WritePrinter falló.' }
        if ($written -ne $bytes.Length) { throw "Solo se escribieron $written de $($bytes.Length) bytes." }
      } finally {
        [System.Runtime.InteropServices.Marshal]::FreeHGlobal($ptr)
      }
      [void][EnsoulveRaw.Spool]::EndPagePrinter($h)
    } finally {
      [void][EnsoulveRaw.Spool]::EndDocPrinter($h)
    }
  } finally {
    [void][EnsoulveRaw.Spool]::ClosePrinter($h)
  }
  Write-Output 'OK'
} catch {
  [Console]::Error.WriteLine($_.Exception.Message)
  exit 1
}
`;

// Lista los nombres de las impresoras instaladas del SO, una por línea (más
// robusto que ConvertTo-Json, que colapsa un arreglo de un solo elemento).
// Win32_Printer por CIM/WMI existe en todo Windows con WMI (es decir, todos).
const SCRIPT_LISTAR = String.raw`
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
try {
  Get-CimInstance -ClassName Win32_Printer | Select-Object -ExpandProperty Name
} catch {
  [Console]::Error.WriteLine($_.Exception.Message)
  exit 1
}
`;

function esWindows(): boolean {
  return process.platform === "win32";
}

// PowerShell -EncodedCommand espera base64 de UTF-16LE — así el script viaja
// sin problemas de comillas ni de longitud de la línea de comandos.
function codificarComando(script: string): string {
  return Buffer.from(script, "utf16le").toString("base64");
}

// PowerShell puede envolver stderr en CLIXML (marcador "#< CLIXML" + bloques
// <Objs>…</Objs>) cuando serializa streams no-salida. Ya lo evitamos con
// $ProgressPreference, pero por si acaso limpiamos el ruido y dejamos solo el
// texto legible del error.
function limpiarMensaje(texto: string): string {
  return texto
    .replace(/#< CLIXML/g, "")
    .replace(/<Objs[\s\S]*?<\/Objs>/g, "")
    .replace(/_x000D__x000A_/g, " ")
    .trim();
}

function correrPowerShell(
  script: string,
  env: NodeJS.ProcessEnv,
  timeoutMs: number,
): Promise<string> {
  return new Promise((resolve, reject) => {
    execFile(
      "powershell.exe",
      ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-EncodedCommand", codificarComando(script)],
      { env, timeout: timeoutMs, windowsHide: true, maxBuffer: 1024 * 1024 },
      (error, stdout, stderr) => {
        if (error) {
          const detalle = limpiarMensaje(stderr || stdout || error.message);
          reject(new Error(detalle || "PowerShell falló sin mensaje."));
          return;
        }
        resolve(stdout);
      },
    );
  });
}

/**
 * Manda los bytes ESC-POS a una impresora instalada de Windows POR NOMBRE, en
 * modo RAW (verbatim, sin re-render del driver). Resuelve cuando el trabajo se
 * encoló en el spooler; rechaza con un Error claro si el nombre no existe o el
 * spooler falla.
 */
export function enviarPorUsb(
  bytes: Buffer,
  nombreImpresora: string,
  timeoutMs: number = TIMEOUT_DEFECTO_MS,
): Promise<void> {
  if (!esWindows()) {
    return Promise.reject(new Error("El transporte USB (spooler RAW) solo está soportado en Windows."));
  }
  if (!nombreImpresora) {
    return Promise.reject(new Error("Falta el nombre de la impresora USB (config.impresoraUsb)."));
  }
  const env: NodeJS.ProcessEnv = {
    ...process.env,
    ENSOULVE_RAW_PRINTER: nombreImpresora,
    ENSOULVE_RAW_DATA_B64: bytes.toString("base64"),
  };
  return correrPowerShell(SCRIPT_IMPRIMIR_RAW, env, timeoutMs).then(() => undefined);
}

/**
 * Lista los nombres de las impresoras instaladas en el SO, para que el setup
 * muestre de dónde elegir la impresora USB. Solo Windows.
 */
export async function listarImpresorasInstaladas(timeoutMs: number = TIMEOUT_DEFECTO_MS): Promise<string[]> {
  if (!esWindows()) {
    throw new Error("Listar impresoras instaladas solo está soportado en Windows.");
  }
  const salida = await correrPowerShell(SCRIPT_LISTAR, process.env, timeoutMs);
  return salida
    .split(/\r?\n/)
    .map((n) => n.trim())
    .filter((n) => n.length > 0);
}
