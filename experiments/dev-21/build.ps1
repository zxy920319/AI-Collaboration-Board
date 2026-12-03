param([string]$Version = '0.2.0-spike')
$ErrorActionPreference = 'Stop'
$source = $PSScriptRoot
$output = Join-Path $source 'dist'
New-Item -ItemType Directory -Force $output | Out-Null
[IO.File]::WriteAllText((Join-Path $output 'version.txt'),$Version)
$compiler = 'C:\Windows\Microsoft.NET\Framework64\v4.0.30319\csc.exe'
$nodePath = (Get-Command node.exe).Source
& $compiler /nologo /target:winexe /platform:x64 /reference:System.Windows.Forms.dll "/out:$output\Board.exe" "$source\Shell.cs"
if ($LASTEXITCODE) { throw 'Shell compile failed' }
& $compiler /nologo /target:winexe /platform:x64 /define:SETUP /reference:System.Windows.Forms.dll "/out:$output\Board-Setup.exe" "/resource:$nodePath,node.exe" "/resource:$output\Board.exe,Board.exe" "/resource:$source\service.cjs,service.cjs" "/resource:$output\version.txt,version.txt" "$source\Shell.cs"
if ($LASTEXITCODE) { throw 'Installer compile failed' }
Get-FileHash "$output\Board-Setup.exe" -Algorithm SHA256
