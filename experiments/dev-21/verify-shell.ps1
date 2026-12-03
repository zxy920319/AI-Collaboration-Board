$ErrorActionPreference = 'Stop'
$target = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot 'dist\ui-install'))
if (-not $target.StartsWith([IO.Path]::GetFullPath($PSScriptRoot) + '\')) { throw 'Target outside experiment' }
$setup = Join-Path $PSScriptRoot 'dist\Board-Setup.exe'
$events = "$target-data\shell-evidence.txt"
$results = [Collections.Generic.List[object]]::new()
function OwnedProcesses {
  @(Get-CimInstance Win32_Process -Filter "Name='Board.exe' OR Name='node.exe'" | Where-Object { $_.ExecutablePath -and $_.ExecutablePath.StartsWith($target + '\',[StringComparison]::OrdinalIgnoreCase) })
}
function Record($name, $ok, $observation) {
  $results.Add(@{scenario=$name;status=$(if($ok){'pass'}else{'fail'});observed=$observation})
  if(-not $ok) { throw "$name failed: $observation" }
}
try {
  OwnedProcesses | ForEach-Object { Stop-Process -Id $_.ProcessId -ErrorAction SilentlyContinue }
  $install = Start-Process $setup -ArgumentList @('--root',('"'+$target+'"'),'--no-launch') -PassThru -WindowStyle Hidden
  $install.WaitForExit()
  Record 'install for UI' ($install.ExitCode -eq 0) $install.ExitCode
  if(Test-Path $events) { Remove-Item -LiteralPath $events }
  # The visible window is the UI under test, explicitly requested by DEV-21.
  $first = Start-Process "$target\Board.exe" -PassThru
  $deadline=(Get-Date).AddSeconds(20)
  do { Start-Sleep -Milliseconds 250; $rendered=(Test-Path $events) -and ((Get-Content $events -Raw) -match 'protected-workbench-rendered') } until($rendered -or (Get-Date) -gt $deadline)
  Record 'automatic protected workbench rendered' $rendered $(if(Test-Path $events){[string](Get-Content $events -Raw)}else{'no events'})
  $second = Start-Process "$target\Board.exe" -PassThru
  Record 'duplicate launch exits' ($second.WaitForExit(5000) -and $second.ExitCode -eq 0) 'second launch bounded to 5 seconds'
  Record 'single shell and service' ((OwnedProcesses).Count -eq 2) ((OwnedProcesses | Select-Object ProcessId,Name) | ConvertTo-Json -Compress)
  $oldNode = OwnedProcesses | Where-Object Name -eq 'node.exe'
  Stop-Process -Id $oldNode.ProcessId
  $deadline=(Get-Date).AddSeconds(15)
  do { Start-Sleep -Milliseconds 250; $newNode=OwnedProcesses | Where-Object { $_.Name -eq 'node.exe' -and $_.ProcessId -ne $oldNode.ProcessId } } until($newNode -or (Get-Date) -gt $deadline)
  Record 'service crash restarts' ([bool]$newNode) @{oldPid=$oldNode.ProcessId;newPid=$newNode.ProcessId}
  $runningUpgrade = Start-Process $setup -ArgumentList @('--root',('"'+$target+'"'),'--no-launch') -PassThru -WindowStyle Hidden
  $runningUpgrade.WaitForExit()
  Record 'running upgrade rejected' ($runningUpgrade.ExitCode -eq 1) 'installer lock rejects replacement of running binaries'
  OwnedProcesses | ForEach-Object { Stop-Process -Id $_.ProcessId -ErrorAction SilentlyContinue }
  $normalExit = Start-Process "$target\Board.exe" -ArgumentList '--smoke-close' -PassThru
  $closed = $normalExit.WaitForExit(10000)
  Record 'normal FormClosed cleans service' ($closed -and $normalExit.ExitCode -eq 0 -and (OwnedProcesses).Count -eq 0) 'real authenticated render triggers Form.Close, then no owned shell or service remains'
} finally {
  OwnedProcesses | ForEach-Object { Stop-Process -Id $_.ProcessId -ErrorAction SilentlyContinue }
  $results | ConvertTo-Json -Depth 6 | Set-Content (Join-Path $PSScriptRoot 'evidence\shell.json') -Encoding utf8
  $results | ConvertTo-Json -Depth 6
}
