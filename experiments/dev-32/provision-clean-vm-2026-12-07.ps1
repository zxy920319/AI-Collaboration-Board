$ErrorActionPreference='Stop'
$ProgressPreference='SilentlyContinue'
$repository='D:\Personal Projects\AI-Collaboration-Board'
$area=Join-Path $repository 'tmp\clean-windows-vm'
$vmName='ACB-Acceptance-20261207'
$diskPath=Join-Path $area 'windows.vhdx'
$isoPath=Join-Path $repository 'tmp\windows-11-enterprise-evaluation.iso'
$isoProof=Join-Path $repository 'tmp\windows-evaluation-source.json'
$reportPath=Join-Path $repository 'tmp\clean-vm-progress.json'
$identityPath=Join-Path $area 'identity.json'
$credentialPath=Join-Path $area 'guest-credential.xml'
$expectedSha='1573a94603148e468fb0d8036376283265cd23f3681757895eb80d165b292040'
$report=@{date='2026-12-07';vm_name=$vmName;area=$area;processors=4;memory_bytes=8GB;disk_capacity_bytes=80GB;phase='initializing'}
function Progress([string]$Phase) { $report.phase=$Phase;$report.updated_at=[DateTime]::UtcNow.ToString('o');$report | ConvertTo-Json -Depth 6 | Set-Content -LiteralPath $reportPath -Encoding UTF8 }
function FileHash([string]$Path) { $stream=[IO.File]::OpenRead($Path);$sha=[Security.Cryptography.SHA256]::Create();try{return ([BitConverter]::ToString($sha.ComputeHash($stream))).Replace('-','').ToLowerInvariant()}finally{$sha.Dispose();$stream.Dispose()} }
$mountedVhd=$false;$mountedIso=$false;$password=$null
try {
 if (-not ([Security.Principal.WindowsPrincipal]::new([Security.Principal.WindowsIdentity]::GetCurrent())).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) { throw 'Administrator authorization required' }
 if ([IO.Path]::GetFullPath($area) -ne [IO.Path]::GetFullPath((Join-Path $repository 'tmp\clean-windows-vm'))) { throw 'Unexpected VM storage path' }
 New-Item -ItemType Directory -Force -Path $area | Out-Null
 if (Test-Path -LiteralPath $identityPath) {
  $identity=Get-Content -LiteralPath $identityPath -Raw | ConvertFrom-Json
  $vm=Get-VM -Name $vmName -ErrorAction Stop
  if ($vm.Id.ToString() -ne $identity.vm_id) { throw 'Existing VM identity differs' }
  if ((Get-VMHardDiskDrive -VMName $vmName | Select-Object -First 1).Path -ne $diskPath) { throw 'Existing VM disk differs' }
 } else {
  if (Get-VM -Name $vmName -ErrorAction SilentlyContinue) { throw 'An unrelated VM already uses the test name' }
  if (Test-Path -LiteralPath $diskPath) { throw 'Unowned virtual disk exists' }
  New-VHD -Path $diskPath -Dynamic -SizeBytes 80GB | Out-Null
  $vm=New-VM -Name $vmName -Generation 2 -MemoryStartupBytes 8GB -VHDPath $diskPath -Path $area
  Set-VMProcessor -VMName $vmName -Count 4
  Set-VMMemory -VMName $vmName -DynamicMemoryEnabled $false
  Set-VM -VMName $vmName -AutomaticStartAction Nothing -AutomaticStopAction ShutDown -AutomaticCheckpointsEnabled $false
  Set-VMFirmware -VMName $vmName -EnableSecureBoot On -SecureBootTemplate MicrosoftWindows
  Set-VMKeyProtector -VMName $vmName -NewLocalKeyProtector
  Enable-VMTPM -VMName $vmName
  $defaultSwitch=Get-VMSwitch -Name 'Default Switch' -ErrorAction SilentlyContinue
  if ($defaultSwitch) { Connect-VMNetworkAdapter -VMName $vmName -SwitchName $defaultSwitch.Name }
  @{vm_id=$vm.Id.ToString();vm_name=$vmName;disk_path=$diskPath;image_applied=$false} | ConvertTo-Json | Set-Content -LiteralPath $identityPath -Encoding UTF8
 }
 $identity=Get-Content -LiteralPath $identityPath -Raw | ConvertFrom-Json
 if (-not $identity.image_applied) {
  Progress 'waiting_for_verified_official_iso'
  $deadline=[DateTime]::UtcNow.AddHours(4)
  while (-not (Test-Path -LiteralPath $isoProof)) { if ([DateTime]::UtcNow -gt $deadline) { throw 'ISO wait exceeded four hours' };Start-Sleep -Seconds 10 }
  $proof=Get-Content -LiteralPath $isoProof -Raw | ConvertFrom-Json
  if (-not $proof.official_sha256_match -or $proof.sha256 -ne $expectedSha) { throw 'Official ISO verification is missing' }
  Progress 'verifying_iso_before_deployment'
  if ((FileHash $isoPath) -ne $expectedSha) { throw 'ISO bytes changed after verification' }
  if ((Get-VM -Name $vmName).State -ne 'Off') { throw 'Test VM must be off for offline deployment' }
  $media=Mount-DiskImage -ImagePath $isoPath -StorageType ISO -PassThru;$mountedIso=$true
  $mediaRoot=((Get-Volume -DiskImage $media | Select-Object -First 1).DriveLetter)+':\'
  $imagePath=Join-Path $mediaRoot 'sources\install.wim'
  if (-not (Test-Path -LiteralPath $imagePath)) { $imagePath=Join-Path $mediaRoot 'sources\install.esd' }
  $image=Get-WindowsImage -ImagePath $imagePath | Where-Object { $_.ImageName -match 'Enterprise' } | Select-Object -First 1
  if (-not $image) { throw 'Expected Enterprise evaluation image not found' }
  $report.image_name=$image.ImageName;$report.image_index=$image.ImageIndex
  $vhd=Mount-VHD -Path $diskPath -PassThru;$mountedVhd=$true
  $disk=Get-Disk -Number $vhd.DiskNumber
  # Only the newly created, attached 80 GiB VHD may be initialized or formatted.
  if ($disk.IsBoot -or $disk.IsSystem -or $disk.Size -ne 80GB -or $disk.PartitionStyle -ne 'RAW') { throw 'Virtual disk safety check failed' }
  Initialize-Disk -Number $disk.Number -PartitionStyle GPT | Out-Null
  $efi=New-Partition -DiskNumber $disk.Number -Size 260MB -GptType '{c12a7328-f81f-11d2-ba4b-00a0c93ec93b}' -AssignDriveLetter
  $efi | Format-Volume -FileSystem FAT32 -NewFileSystemLabel 'ACB-EFI' -Confirm:$false -Force | Out-Null
  New-Partition -DiskNumber $disk.Number -Size 16MB -GptType '{e3c9e316-0b5c-4db8-817d-f92df00215ae}' | Out-Null
  $windows=New-Partition -DiskNumber $disk.Number -UseMaximumSize -AssignDriveLetter
  $windows | Format-Volume -FileSystem NTFS -NewFileSystemLabel 'ACB-Windows' -Confirm:$false -Force | Out-Null
  $systemRoot=$efi.DriveLetter+':\';$windowsRoot=$windows.DriveLetter+':\'
  Progress 'applying_official_windows_image_to_new_vhd'
  Expand-WindowsImage -ImagePath $imagePath -Index $image.ImageIndex -ApplyPath $windowsRoot -CheckIntegrity -Verify -LogPath (Join-Path $area 'dism.log') | Out-Null
  $password='Acb!'+[guid]::NewGuid().ToString('N')+'9x'
  $ownerPassword='Owner!'+[guid]::NewGuid().ToString('N')+'9x'
  $secure=ConvertTo-SecureString $password -AsPlainText -Force
  [pscredential]::new('ACBTest',$secure) | Export-Clixml -LiteralPath $credentialPath
  $answer=@"
<?xml version="1.0" encoding="utf-8"?>
<unattend xmlns="urn:schemas-microsoft-com:unattend">
 <settings pass="specialize"><component name="Microsoft-Windows-Shell-Setup" processorArchitecture="amd64" publicKeyToken="31bf3856ad364e35" language="neutral" versionScope="nonSxS"><ComputerName>ACB-CLEAN-TEST</ComputerName><TimeZone>GMT Standard Time</TimeZone></component></settings>
 <settings pass="oobeSystem">
  <component name="Microsoft-Windows-International-Core" processorArchitecture="amd64" publicKeyToken="31bf3856ad364e35" language="neutral" versionScope="nonSxS"><InputLocale>0809:00000809</InputLocale><SystemLocale>en-GB</SystemLocale><UILanguage>en-GB</UILanguage><UserLocale>en-GB</UserLocale></component>
  <component name="Microsoft-Windows-Shell-Setup" processorArchitecture="amd64" publicKeyToken="31bf3856ad364e35" language="neutral" versionScope="nonSxS">
   <OOBE><HideEULAPage>true</HideEULAPage><HideOnlineAccountScreens>true</HideOnlineAccountScreens><HideWirelessSetupInOOBE>true</HideWirelessSetupInOOBE><ProtectYourPC>3</ProtectYourPC></OOBE>
   <UserAccounts><LocalAccounts><LocalAccount xmlns:wcm="http://schemas.microsoft.com/WMIConfig/2002/State" wcm:action="add"><Name>ACBTest</Name><DisplayName>ACB acceptance account</DisplayName><Group>Administrators</Group><Password><Value>$password</Value><PlainText>true</PlainText></Password></LocalAccount><LocalAccount xmlns:wcm="http://schemas.microsoft.com/WMIConfig/2002/State" wcm:action="add"><Name>ACBOwner</Name><DisplayName>ACB standard acceptance owner</DisplayName><Group>Users</Group><Password><Value>$ownerPassword</Value><PlainText>true</PlainText></Password></LocalAccount></LocalAccounts></UserAccounts>
   <AutoLogon><Username>ACBOwner</Username><Domain>.</Domain><Enabled>true</Enabled><LogonCount>2</LogonCount><Password><Value>$ownerPassword</Value><PlainText>true</PlainText></Password></AutoLogon>
  </component>
 </settings>
</unattend>
"@
  $panther=Join-Path $windowsRoot 'Windows\Panther';New-Item -ItemType Directory -Force -Path $panther | Out-Null
  $answer | Set-Content -LiteralPath (Join-Path $panther 'Unattend.xml') -Encoding UTF8
  # Explicit /s targets this VHD's EFI partition and does not add a host NVRAM entry.
  & "$env:SystemRoot\System32\bcdboot.exe" (Join-Path $windowsRoot 'Windows') /s $systemRoot /f UEFI /l en-GB
  if ($LASTEXITCODE) { throw 'Guest boot file creation failed' }
  Dismount-VHD -Path $diskPath;$mountedVhd=$false;Dismount-DiskImage -ImagePath $isoPath;$mountedIso=$false
  $identity.image_applied=$true;$identity | ConvertTo-Json | Set-Content -LiteralPath $identityPath -Encoding UTF8
 }
 Progress 'booting_clean_guest'
 $credential=Import-Clixml -LiteralPath $credentialPath
 if ((Get-VM -Name $vmName).State -eq 'Off') { Start-VM -Name $vmName | Out-Null }
 $deadline=[DateTime]::UtcNow.AddMinutes(25);$ready=$false
 while ([DateTime]::UtcNow -lt $deadline) {
  try { $os=Invoke-Command -VMName $vmName -Credential $credential -ScriptBlock { Get-CimInstance Win32_OperatingSystem | Select-Object Caption,Version,BuildNumber };$ready=$true;break } catch { Start-Sleep -Seconds 10 }
 }
 if (-not $ready) { throw 'Guest did not reach PowerShell Direct readiness' }
 $report.os=@{caption=$os.Caption;version=$os.Version;build=$os.BuildNumber};Progress 'clean_guest_ready_waiting_for_candidate_job'
 $jobPath=Join-Path $repository 'tmp\clean-vm-job.json';$deadline=[DateTime]::UtcNow.AddHours(2)
 while (-not (Test-Path -LiteralPath $jobPath)) { if ([DateTime]::UtcNow -gt $deadline) { throw 'Candidate job wait exceeded two hours' };Start-Sleep -Seconds 10 }
 $job=Get-Content -LiteralPath $jobPath -Raw | ConvertFrom-Json
 $zip=[IO.Path]::GetFullPath($job.package_zip)
 if (-not $zip.StartsWith((Join-Path $repository 'dist\packages\'),[StringComparison]::OrdinalIgnoreCase) -or (FileHash $zip) -ne $job.package_sha256) { throw 'Candidate job source is not the expected verified package' }
 Progress 'transferring_verified_candidate_to_clean_guest'
 $session=New-PSSession -VMName $vmName -Credential $credential
 try {
  Invoke-Command -Session $session -ScriptBlock { New-Item -ItemType Directory -Force -Path 'C:\ACBAcceptance' | Out-Null }
  Copy-Item -LiteralPath $zip -Destination 'C:\ACBAcceptance\package.zip' -ToSession $session
  foreach ($name in @('verify-clean-guest.ps1','lifecycle-child.mjs')) { Copy-Item -LiteralPath (Join-Path $repository ('experiments\dev-32\'+$name)) -Destination ('C:\ACBAcceptance\'+$name) -ToSession $session }
  Progress 'running_clean_guest_acceptance'
  Invoke-Command -Session $session -ScriptBlock { param($Hash); Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass -Force; & 'C:\ACBAcceptance\verify-clean-guest.ps1' -ExpectedZipSha256 $Hash } -ArgumentList $job.package_sha256
  $guestReport=Invoke-Command -Session $session -ScriptBlock { Get-Content -LiteralPath 'C:\ACBAcceptance\result.json' -Raw }
  [IO.File]::WriteAllText((Join-Path $repository 'experiments\dev-32\evidence\clean-windows-2026-12-07.json'),$guestReport,[Text.UTF8Encoding]::new($false))
  $report.guest_result=($guestReport | ConvertFrom-Json).result
 } finally { Remove-PSSession -Session $session }
 Progress 'completed'
} catch { $message=$_.Exception.Message;if($password){$message=$message.Replace($password,'[redacted]')};if($ownerPassword){$message=$message.Replace($ownerPassword,'[redacted]')};$report.error=$message;Progress 'failed' }
finally { if($mountedVhd){Dismount-VHD -Path $diskPath -ErrorAction SilentlyContinue};if($mountedIso){Dismount-DiskImage -ImagePath $isoPath -ErrorAction SilentlyContinue} }
