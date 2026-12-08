$ErrorActionPreference='Stop'
$repository='D:\Personal Projects\AI-Collaboration-Board'
$identity=Get-Content -LiteralPath (Join-Path $repository 'tmp\clean-windows-vm\identity.json') -Raw | ConvertFrom-Json
$vmName='ACB-Acceptance-20261207'
$vm=Get-VM -Name $vmName
if ($vm.Id.ToString() -ne $identity.vm_id) { throw 'VM identity mismatch' }
$credential=Import-Clixml -LiteralPath (Join-Path $repository 'tmp\clean-windows-vm\guest-credential.xml')
$oldHelpers=@(Get-CimInstance Win32_Process | Where-Object { $_.Name -eq 'powershell.exe' -and $_.CommandLine -like '*tmp\manage-clean-vm-runner.ps1*' })
if($oldHelpers.Count -gt 1){throw 'Ambiguous old helper identity'}
foreach($oldHelper in $oldHelpers){Stop-Process -Id $oldHelper.ProcessId}
$statePath=Join-Path $repository 'tmp\clean-vm-operator-status.json'
function SaveStatus([string]$Phase,[string]$ErrorText='') { @{phase=$Phase;updated_at=[DateTime]::UtcNow.ToString('o');error=$ErrorText} | ConvertTo-Json | Set-Content -LiteralPath $statePath -Encoding UTF8 }
function InspectGuest {
 $current=Get-VM -Name $vmName
 $observation=@{vm_state=$current.State.ToString();vm_uptime=$current.Uptime.TotalSeconds;vm_id=$current.Id.ToString()}
 if ($current.State -eq 'Running') {
  try {
   $observation.guest=Invoke-Command -VMName $vmName -Credential $credential -ScriptBlock {
    $os=Get-CimInstance Win32_OperatingSystem
    $task=Get-ScheduledTask -TaskName 'ACB-Clean-Acceptance' -ErrorAction SilentlyContinue
    $info=Get-ScheduledTaskInfo -TaskName 'ACB-Clean-Acceptance' -ErrorAction SilentlyContinue
    $files=@(Get-ChildItem -LiteralPath 'C:\ACBAcceptance' -File -ErrorAction SilentlyContinue | Select-Object Name,Length,LastWriteTime)
    $result=if(Test-Path -LiteralPath 'C:\ACBAcceptance\result.json'){Get-Content -LiteralPath 'C:\ACBAcceptance\result.json' -Raw}else{$null}
    @{logged_in_user=(Get-CimInstance Win32_ComputerSystem).UserName;owner_profile_exists=(Test-Path -LiteralPath 'C:\Users\ACBOwner');autologon=(Get-ItemProperty 'HKLM:\SOFTWARE\Microsoft\Windows NT\CurrentVersion\Winlogon' | Select-Object AutoAdminLogon,AutoLogonCount,DefaultUserName,DefaultDomainName);boot=$os.LastBootUpTime.ToUniversalTime().ToString('o');task_state=$task.State.ToString();last_task_result=$info.LastTaskResult;files=$files;result=$result;processes=@(Get-CimInstance Win32_Process | Where-Object { $_.CommandLine -like '*ACBAcceptance*' -or $_.CommandLine -like '*AI-Collaboration-Board*' } | Select-Object Name,ProcessId,ParentProcessId)}
   }
  } catch { $observation.guest_error=$_.Exception.Message }
 }
 $observation | ConvertTo-Json -Depth 15 | Set-Content -LiteralPath (Join-Path $repository 'tmp\clean-vm-inspection.json') -Encoding UTF8
}
function CollectEvidence {
 $tag=if($command.tag -match '^[a-z0-9-]{1,60}$'){$command.tag}else{'search-performance'}
 $session=New-PSSession -VMName $vmName -Credential $credential
 try {
  $report=Invoke-Command -Session $session -ScriptBlock {Get-Content -LiteralPath 'C:\ACBAcceptance\result.json' -Raw}
  [IO.File]::WriteAllText((Join-Path $repository ('experiments\dev-32\evidence\'+$tag+'-clean-windows-2026-12-07.json')),$report,[Text.UTF8Encoding]::new($false))
  foreach($entry in @(@('installed-task.png','clean-installed-task-2026-12-07.png'),@('performance.log','clean-performance-2026-12-07.log'),@('performance-evidence\scale-results.json','clean-scale-2026-12-07.json'),@('lifecycle-progress.json','clean-lifecycle-progress-2026-12-07.json'))) {
   $source='C:\ACBAcceptance\'+$entry[0]
   if(Invoke-Command -Session $session -ScriptBlock {param($Path)Test-Path -LiteralPath $Path} -ArgumentList $source){Copy-Item -LiteralPath $source -FromSession $session -Destination (Join-Path $repository ('experiments\dev-32\evidence\'+$tag+'-'+$entry[1]))}
  }
 } finally { Remove-PSSession -Session $session }
}
try {
 SaveStatus 'inspecting'
 InspectGuest
 SaveStatus 'waiting_for_followup_command'
 $deadline=[DateTime]::UtcNow.AddHours(2)
 $commandPath=Join-Path $repository 'tmp\clean-vm-operator-command.json'
 while([DateTime]::UtcNow -lt $deadline) {
  if(Test-Path -LiteralPath $commandPath){
   $command=Get-Content -LiteralPath $commandPath -Raw | ConvertFrom-Json
   Remove-Item -LiteralPath $commandPath
   try {
    switch($command.action){
     'inspect' { SaveStatus 'inspecting';InspectGuest }
     {$_ -in @('run','profile')} {
      SaveStatus 'running_verifier'
      $job=Get-Content -LiteralPath (Join-Path $repository 'tmp\clean-vm-job.json') -Raw | ConvertFrom-Json
      if(-not ([IO.Path]::GetFullPath($job.package_zip)).StartsWith((Join-Path $repository 'dist\packages\'),[StringComparison]::OrdinalIgnoreCase) -or (Get-FileHash -LiteralPath $job.package_zip -Algorithm SHA256).Hash.ToLowerInvariant() -ne $job.package_sha256){throw 'Candidate identity differs'}
      $session=New-PSSession -VMName $vmName -Credential $credential
      try {
       $running=Invoke-Command -Session $session -ScriptBlock { (Get-ScheduledTask -TaskName 'ACB-Clean-Acceptance' -ErrorAction SilentlyContinue).State -eq 'Running' }
       if($running){throw 'Existing guest verifier is still active'}
       Copy-Item -LiteralPath $job.package_zip -Destination 'C:\ACBAcceptance\package.zip' -ToSession $session
       foreach($name in @('verify-clean-guest.ps1','lifecycle-child.mjs')) {Copy-Item -LiteralPath (Join-Path $repository ('experiments\dev-32\'+$name)) -Destination ('C:\ACBAcceptance\'+$name) -ToSession $session}
       Invoke-Command -Session $session -ScriptBlock {param($Hash,$Measure);Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass -Force;& 'C:\ACBAcceptance\verify-clean-guest.ps1' -ExpectedZipSha256 $Hash -MeasureOnly:$Measure} -ArgumentList $job.package_sha256,($command.action -eq 'profile')
      }finally{Remove-PSSession -Session $session}
      CollectEvidence
      InspectGuest
     }
     'collect' { SaveStatus 'collecting';CollectEvidence }
     'shutdown' { SaveStatus 'shutting_down';Stop-VM -Name $vmName;SaveStatus 'stopped';return }
     default { throw 'Unsupported bounded followup action' }
    }
    SaveStatus ('completed_'+$command.action)
   }catch{SaveStatus ('failed_'+$command.action) $_.Exception.Message}
  }
  Start-Sleep -Seconds 5
 }
 SaveStatus 'followup_wait_expired'
}catch{SaveStatus 'failed' $_.Exception.Message}
