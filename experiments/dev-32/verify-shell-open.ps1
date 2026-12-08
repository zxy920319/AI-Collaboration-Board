param([Parameter(Mandatory)][string]$Candidate,[Parameter(Mandatory)][string]$Evidence)
$ErrorActionPreference='Stop'
$case=Join-Path ([IO.Path]::GetTempPath()) ('acb-shell-open-'+[guid]::NewGuid().ToString('N'))
[IO.Directory]::CreateDirectory($case) | Out-Null
$env:LOCALAPPDATA=Join-Path $case 'local'
$env:ACB_SHELL_PROBE=Join-Path $case 'observed.txt'
[IO.Directory]::CreateDirectory($env:LOCALAPPDATA) | Out-Null
$probe=Join-Path $case 'probe.cmd'
[IO.File]::WriteAllText($probe,"@echo off`r`nset LOCALAPPDATA > `"%ACB_SHELL_PROBE%`"`r`n")
function Open-ShellFile([string]$file) {
 $start=[Diagnostics.ProcessStartInfo]::new()
 $start.FileName=$file
 $start.WorkingDirectory=[IO.Path]::GetDirectoryName($file)
 $start.UseShellExecute=$true
 $start.Verb='open'
 $start.WindowStyle=[Diagnostics.ProcessWindowStyle]::Hidden
 return [Diagnostics.Process]::Start($start)
}
$child=Open-ShellFile $probe
if(-not $child.WaitForExit(10000) -or ([IO.File]::ReadAllText($env:ACB_SHELL_PROBE)).Trim() -ne ('LOCALAPPDATA='+$env:LOCALAPPDATA)){throw 'Shell did not inherit isolated default directories'}
$program=Join-Path $env:LOCALAPPDATA 'Programs/AI-Collaboration-Board'
$private=Join-Path $env:LOCALAPPDATA 'AI-Collaboration-Board'
if(Test-Path -LiteralPath $program){throw 'Isolated default destination already exists'}
$installer=Open-ShellFile (Resolve-Path (Join-Path $Candidate 'Install.cmd')).Path
try{
 $deadline=[DateTime]::UtcNow.AddMinutes(3)
 do{
  Start-Sleep -Seconds 2
  $processes=Get-CimInstance Win32_Process
  $service=@($processes | Where-Object {$_.Name -eq 'node.exe' -and $_.ExecutablePath -and $_.ExecutablePath.StartsWith($program+'\',[StringComparison]::OrdinalIgnoreCase) -and $_.CommandLine -match 'server\.js'})
  $browser=@($processes | Where-Object {$_.Name -in 'msedge.exe','chrome.exe' -and $_.CommandLine -like "*$private\browser-*" -and $_.CommandLine -notmatch '--type='})
 }until(($service.Count -eq 1 -and $browser.Count -eq 1) -or [DateTime]::UtcNow -gt $deadline)
 if($service.Count -ne 1 -or $browser.Count -ne 1){throw 'Installed service and isolated business browser not observed'}
 $settings=Get-Content -Raw (Join-Path $program 'installation.json') | ConvertFrom-Json
 if($settings.data_directory -ne (Join-Path $private 'data')){throw 'Wrong default data location'}
 @{result='pass';date='2026-12-08';shell_verb='open';isolated_default_paths=$true;service_pid=$service[0].ProcessId;browser_pid=$browser[0].ProcessId;physical_mouse_click='not_run';vm='not_run';candidate=(Resolve-Path $Candidate).Path} | ConvertTo-Json | Set-Content -Encoding utf8 $Evidence
}finally{
 if(-not $installer.HasExited){$installer.Kill()}
 $owned=Get-CimInstance Win32_Process | Where-Object {($_.Name -in 'msedge.exe','chrome.exe' -and $_.CommandLine -like "*$private\browser-*" -and $_.CommandLine -notmatch '--type=') -or ($_.Name -eq 'node.exe' -and $_.ExecutablePath -and $_.ExecutablePath.StartsWith($program+'\',[StringComparison]::OrdinalIgnoreCase))}
 foreach($item in $owned){Stop-Process -Id $item.ProcessId -ErrorAction SilentlyContinue}
}
