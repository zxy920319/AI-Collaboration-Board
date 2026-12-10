# Dot-sourced only after Manage.ps1 validates Root and takes its package lock.
function Get-WitchupStartupInfo {
 $sha=[Security.Cryptography.SHA256]::Create()
 try { $tag=([BitConverter]::ToString($sha.ComputeHash([Text.Encoding]::UTF8.GetBytes($Root.ToLowerInvariant())))).Replace('-','').ToLowerInvariant().Substring(0,12) } finally { $sha.Dispose() }
 $scriptFile=Join-Path $Root 'Background.vbs'
 $shell=Join-Path $env:SystemRoot 'System32/WindowsPowerShell/v1.0/powershell.exe'
 $launch='"'+$shell+'" -NoProfile -NonInteractive -ExecutionPolicy Bypass -File "'+(Join-Path $Root 'Manage.ps1')+'" -Action launch -Root "'+$Root+'"'
 $body='Set sh = CreateObject("WScript.Shell")'+"`r`n"+'mode = "-AutoStart"'+"`r`n"+'If WScript.Arguments.Count > 0 Then mode = ""'+"`r`n"+'sh.Run "'+$launch.Replace('"','""')+' " & mode, 0, False'+"`r`n"
 $bytes=[byte[]]([Text.Encoding]::Unicode.GetPreamble()+[Text.Encoding]::Unicode.GetBytes($body))
 $sha=[Security.Cryptography.SHA256]::Create()
 try { $hash=([BitConverter]::ToString($sha.ComputeHash($bytes))).Replace('-','').ToLowerInvariant() } finally { $sha.Dispose() }
 return @{name=('Witchup-'+$tag);command=('"'+(Join-Path $env:SystemRoot 'System32/wscript.exe')+'" "'+$scriptFile+'"');file=$scriptFile;body=$body;hash=$hash}
}
function Read-WitchupRunValue($Info) {
 $key=[Microsoft.Win32.Registry]::CurrentUser.OpenSubKey('Software\Microsoft\Windows\CurrentVersion\Run')
 if ($null -eq $key) { return $null }
 try { return $key.GetValue($Info.name,$null,[Microsoft.Win32.RegistryValueOptions]::DoNotExpandEnvironmentNames) } finally { $key.Dispose() }
}
function Get-WitchupStartupStatus {
 $info=Get-WitchupStartupInfo
 $entry=Read-WitchupRunValue $info
 $scriptOwned=(-not (Test-Path -LiteralPath $info.file)) -or ((FileHash $info.file) -eq $info.hash)
 $entryOwned=$null -eq $entry -or $entry -ceq $info.command
 $prefs=Get-Content -LiteralPath $settings -Raw -Encoding UTF8 | ConvertFrom-Json
 $material=(@{entry=$entry;script_owned=$scriptOwned;desired=$prefs.startup_enabled} | ConvertTo-Json -Compress)
 $sha=[Security.Cryptography.SHA256]::Create()
 try { $etag='"startup-'+([BitConverter]::ToString($sha.ComputeHash([Text.Encoding]::UTF8.GetBytes($material)))).Replace('-','').ToLowerInvariant()+'"' } finally { $sha.Dispose() }
 return @{id='startup';available=$true;enabled=($entry -ceq $info.command -and (Test-Path -LiteralPath $info.file));managed=($scriptOwned -and $entryOwned);reason=$(if ($scriptOwned -and $entryOwned) {$null} else {'STARTUP_CONFIGURATION_MODIFIED'});etag=$etag}
}
function Set-WitchupStartup([bool]$Enabled,[string]$ExpectedETag) {
 $info=Get-WitchupStartupInfo
 $status=Get-WitchupStartupStatus
 if ($ExpectedETag -and $status.etag -cne $ExpectedETag) { throw 'STARTUP_VERSION_MISMATCH' }
 if (-not $status.managed) { throw 'STARTUP_CONFIGURATION_MODIFIED' }
 if (-not (Test-Path -LiteralPath $info.file)) { [IO.File]::WriteAllText($info.file,$info.body,[Text.Encoding]::Unicode) }
 $prior=Read-WitchupRunValue $info
 $key=[Microsoft.Win32.Registry]::CurrentUser.CreateSubKey('Software\Microsoft\Windows\CurrentVersion\Run')
 $temporary=Join-Path $Root ('installation-'+[guid]::NewGuid()+'.tmp')
 try {
  if ($Enabled) { $key.SetValue($info.name,$info.command,[Microsoft.Win32.RegistryValueKind]::String) } else { $key.DeleteValue($info.name,$false) }
  $prefs=Get-Content -LiteralPath $settings -Raw -Encoding UTF8 | ConvertFrom-Json
  $prefs | Add-Member -NotePropertyName startup_enabled -NotePropertyValue $Enabled -Force
  $prefs | Add-Member -NotePropertyName startup_user_modified -NotePropertyValue $false -Force
  [IO.File]::WriteAllText($temporary,($prefs | ConvertTo-Json),[Text.UTF8Encoding]::new($false))
  [IO.File]::Replace($temporary,$settings,[System.Management.Automation.Language.NullString]::Value)
 } catch {
  $current=$key.GetValue($info.name,$null,[Microsoft.Win32.RegistryValueOptions]::DoNotExpandEnvironmentNames)
  if ($null -eq $current -or $current -ceq $info.command) { if ($null -eq $prior) {$key.DeleteValue($info.name,$false)} else {$key.SetValue($info.name,$prior,[Microsoft.Win32.RegistryValueKind]::String)} }
  throw
 } finally { $key.Dispose();if (Test-Path -LiteralPath $temporary) {Remove-Item -LiteralPath $temporary -Force} }
 return Get-WitchupStartupStatus
}
function Remove-WitchupStartup {
 $info=Get-WitchupStartupInfo
 $status=Get-WitchupStartupStatus
 if ($status.managed -and (Read-WitchupRunValue $info) -ceq $info.command) {
  $key=[Microsoft.Win32.Registry]::CurrentUser.OpenSubKey('Software\Microsoft\Windows\CurrentVersion\Run',$true)
  if ($null -ne $key) {try {$key.DeleteValue($info.name,$false)} finally {$key.Dispose()}}
 }
 return (-not $status.managed -and (Test-Path -LiteralPath $info.file) -and (FileHash $info.file) -ne $info.hash)
}
function Write-WitchupServiceEntry {
 $ancestor=$data
 while ($ancestor) {
  if ((Test-Path -LiteralPath $ancestor) -and ((Get-Item -LiteralPath $ancestor -Force).Attributes -band [IO.FileAttributes]::ReparsePoint)) {throw 'Data directory must not contain links'}
  $parent=[IO.Path]::GetDirectoryName($ancestor);if ($parent -eq $ancestor) {break};$ancestor=$parent
 }
 if (-not (Test-Path -LiteralPath $data)) {New-Item -ItemType Directory -Path $data | Out-Null}
 $marker=Join-Path $data '.acb-data'
 if (-not (Test-Path -LiteralPath $marker)) {if (@(Get-ChildItem -LiteralPath $data -Force).Count) {throw 'Existing data directory is not owned'};[IO.File]::WriteAllText($marker,"AI-Collaboration-Board local data`n",[Text.UTF8Encoding]::new($false))}
 if ([IO.File]::ReadAllText($marker) -cne "AI-Collaboration-Board local data`n") {throw 'Existing data directory is not owned'}
 $entry=@{executable=(Join-Path $env:SystemRoot 'System32/WindowsPowerShell/v1.0/powershell.exe');args=@('-NoProfile','-NonInteractive','-ExecutionPolicy','Bypass','-File',(Join-Path $Root 'Manage.ps1'),'-Action','launch','-Root',$Root,'-BackgroundOnly')}
 $file=Join-Path $data 'service.json';$temporary=Join-Path $data ('service-'+[guid]::NewGuid()+'.tmp')
 try {[IO.File]::WriteAllText($temporary,($entry | ConvertTo-Json -Depth 4),[Text.UTF8Encoding]::new($false));if (Test-Path -LiteralPath $file) {[IO.File]::Replace($temporary,$file,[System.Management.Automation.Language.NullString]::Value)} else {[IO.File]::Move($temporary,$file)}} finally {if (Test-Path -LiteralPath $temporary) {Remove-Item -LiteralPath $temporary -Force}}
}
