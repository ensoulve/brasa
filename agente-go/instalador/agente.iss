; Instalador del Agente de Impresión ENSOULVE (Inno Setup 6).
;
; Qué hace:
;   1. Copia agente.exe a  C:\Program Files\ENSOULVE\Agente\  (el binario que
;      corresponda a la arquitectura: amd64 en Windows 64-bit, 386 en 32-bit).
;   2. Crea  %ProgramData%\ENSOULVE\agente\config.json  (si no existe) con los
;      orígenes de la app, transporte "red" por defecto y token "" (lo fija el
;      emparejamiento desde la app — botón "Conectar impresora").
;   3. Registra el servicio de Windows con auto-arranque y lo inicia
;      (agente.exe install  +  agente.exe start).
;   4. Al desinstalar: detiene y elimina el servicio y borra la config.
;
; Requisitos para compilar este instalador:
;   - Inno Setup 6:  https://jrsoftware.org/isdl.php
;   - Los binarios ya compilados en ..\dist\  (corre antes:  powershell -File ..\build.ps1)
; Compilar:
;   "C:\Program Files (x86)\Inno Setup 6\ISCC.exe" agente.iss
;   (o abre agente.iss en el IDE de Inno Setup y pulsa Compile)
; Salida:  Output\ensoulve-agente-impresion-setup.exe   (artefacto, fuera de git)

#define AppName "ENSOULVE Agente de Impresión"
#define AppVersion "1.0.0"
#define AppPublisher "ENSOULVE"
#define ServiceName "ENSOULVEAgente"

[Setup]
AppId={{7F3A9C21-4B8E-4D6A-9E2F-1C5B7A9D3E60}
AppName={#AppName}
AppVersion={#AppVersion}
AppPublisher={#AppPublisher}
DefaultDirName={autopf}\ENSOULVE\Agente
DisableProgramGroupPage=yes
DisableDirPage=yes
UninstallDisplayName={#AppName}
OutputDir=Output
OutputBaseFilename=ensoulve-agente-impresion-setup
Compression=lzma2
SolidCompression=yes
; Necesita admin para escribir en Program Files y registrar el servicio.
PrivilegesRequired=admin
; En Windows de 64 bits instala en modo 64-bit (Program Files real, no el (x86)).
ArchitecturesInstallIn64BitMode=x64compatible
WizardStyle=modern

[Languages]
Name: "es"; MessagesFile: "compiler:Languages\Spanish.isl"

[Files]
; agente.exe según la arquitectura del Windows destino.
Source: "..\dist\agente-impresion-amd64.exe"; DestDir: "{app}"; DestName: "agente.exe"; Flags: ignoreversion; Check: Is64BitInstallMode
Source: "..\dist\agente-impresion-386.exe";   DestDir: "{app}"; DestName: "agente.exe"; Flags: ignoreversion; Check: not Is64BitInstallMode
; config.json en ProgramData — SOLO si no existe (no pisar el token ya emparejado
; en una reinstalación/actualización).
Source: "config.default.json"; DestDir: "{commonappdata}\ENSOULVE\agente"; DestName: "config.json"; Flags: onlyifdoesntexist uninsneveruninstall

[Dirs]
Name: "{commonappdata}\ENSOULVE\agente"

[Run]
; Registrar e iniciar el servicio tras copiar los archivos.
Filename: "{app}\agente.exe"; Parameters: "install"; StatusMsg: "Registrando el servicio…"; Flags: runhidden waituntilterminated
Filename: "{app}\agente.exe"; Parameters: "start";   StatusMsg: "Iniciando el servicio…";  Flags: runhidden waituntilterminated

[UninstallRun]
; Detener y eliminar el servicio ANTES de borrar los archivos.
Filename: "{app}\agente.exe"; Parameters: "stop";      RunOnceId: "DetenerServicio";    Flags: runhidden waituntilterminated
Filename: "{app}\agente.exe"; Parameters: "uninstall"; RunOnceId: "DesinstalarServicio"; Flags: runhidden waituntilterminated

[UninstallDelete]
; Limpiar la config y su carpeta al desinstalar.
Type: files;          Name: "{commonappdata}\ENSOULVE\agente\config.json"
Type: dirifempty;     Name: "{commonappdata}\ENSOULVE\agente"
Type: dirifempty;     Name: "{commonappdata}\ENSOULVE"
