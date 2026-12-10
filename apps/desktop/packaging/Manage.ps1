param(
 [ValidateSet('install','launch','uninstall','rollback','mcp-login','startup-status','startup-enable','startup-disable')][string]$Action='install',
 [switch]$NoLaunch,
 [switch]$NoStartup,
 [switch]$AutoStart,
 [switch]$BackgroundOnly,
 [string]$ExpectedStartupETag,
 [switch]$DeleteData,
 [switch]$ConfirmDeleteData,
 [string]$DataDirectory,
 [string]$Root=(Join-Path $env:LOCALAPPDATA 'Programs/witchup')
)
$ErrorActionPreference='Stop'
# Existing installations retain their verified location and package identity.
$legacyRoot=Join-Path $env:LOCALAPPDATA 'Programs/AI-Collaboration-Board'
if (-not $PSBoundParameters.ContainsKey('Root') -and -not (Test-Path -LiteralPath $Root) -and (Test-Path -LiteralPath (Join-Path $legacyRoot '.acb-package'))) { $Root=$legacyRoot }
# Windows PowerShell 5.1 can truncate deep package paths in its filesystem provider.
# Both source and destination here are fully qualified, validated package paths.
function PackageFilePath([string]$Path) {
 $absolute=[IO.Path]::GetFullPath($Path).Replace('/','\')
 if ($absolute.StartsWith('\\')) { return '\\?\UNC\'+$absolute.Substring(2) }
 return '\\?\'+$absolute
}
function Remove-OwnedPackagePath([string]$Path) {
 $absolute=[IO.Path]::GetFullPath($Path)
 if (-not $absolute.StartsWith($Root+'\',[StringComparison]::OrdinalIgnoreCase)) { throw 'Removal outside owned installation' }
 $extended=PackageFilePath $absolute
 $attributes=[IO.File]::GetAttributes($extended)
 if (($attributes -band [IO.FileAttributes]::ReparsePoint) -ne 0) { throw 'Package links are forbidden' }
 if (($attributes -band [IO.FileAttributes]::Directory) -ne 0) {
  foreach ($child in [IO.Directory]::EnumerateFileSystemEntries($extended)) {
   $plain=if ($child.StartsWith('\\?\UNC\')) { '\\'+$child.Substring(8) } else { $child.Substring(4) }
   Remove-OwnedPackagePath $plain
  }
  [IO.Directory]::Delete($extended,$false)
 } else { [IO.File]::Delete($extended) }
}
function FileHash([string]$Path) {
 $stream=[IO.File]::OpenRead((PackageFilePath $Path))
 $sha=[Security.Cryptography.SHA256]::Create()
 try { return ([BitConverter]::ToString($sha.ComputeHash($stream))).Replace('-','').ToLowerInvariant() }
 finally { $sha.Dispose(); $stream.Dispose() }
}
$Root=[IO.Path]::GetFullPath($Root).TrimEnd('\')
$settings=Join-Path $Root 'installation.json'
if (Test-Path -LiteralPath $settings) {
 $storedDirectory=(Get-Content -LiteralPath $settings -Raw | ConvertFrom-Json).data_directory
 if ($DataDirectory -and [IO.Path]::GetFullPath($DataDirectory).TrimEnd('\') -ne [IO.Path]::GetFullPath($storedDirectory).TrimEnd('\')) { throw 'Installed data directory differs. Keep the existing location for this installation.' }
 $DataDirectory=$storedDirectory
}
if (-not $DataDirectory) {
 $DataDirectory=Join-Path $env:LOCALAPPDATA 'witchup/data'
 $legacyData=Join-Path $env:LOCALAPPDATA 'AI-Collaboration-Board/data'
 if (-not (Test-Path -LiteralPath (Join-Path $env:LOCALAPPDATA 'witchup')) -and (Test-Path -LiteralPath (Join-Path $legacyData '.acb-data'))) { $DataDirectory=$legacyData }
}
$data=[IO.Path]::GetFullPath($DataDirectory).TrimEnd('\')
if ($data -eq [IO.Path]::GetPathRoot($data) -or $data -eq $env:USERPROFILE -or $data -eq $env:LOCALAPPDATA) { throw 'Unsafe data directory' }
if ($DeleteData -and $Action -ne 'uninstall') { throw 'Data removal requires uninstall' }
if ($Root -eq [IO.Path]::GetPathRoot($Root) -or $Root -eq $env:USERPROFILE -or $data.StartsWith($Root+'\',[StringComparison]::OrdinalIgnoreCase) -or $Root.StartsWith($data,[StringComparison]::OrdinalIgnoreCase)) { throw 'Unsafe application directory' }
# Refuse junctions anywhere along the destination path before writing or deleting.
$ancestor=$Root
while ($ancestor) {
 if (Test-Path -LiteralPath $ancestor) {
  if ((Get-Item -LiteralPath $ancestor -Force).Attributes -band [IO.FileAttributes]::ReparsePoint) { throw 'Application directory must not contain links' }
 }
 $parent=[IO.Path]::GetDirectoryName($ancestor)
 if ($parent -eq $ancestor) { break }
 $ancestor=$parent
}
$marker=Join-Path $Root '.acb-package'
$identity='AI-Collaboration-Board managed package v1'
if (Test-Path -LiteralPath $Root) {
 if (-not (Test-Path -LiteralPath $marker) -or [IO.File]::ReadAllText($marker) -ne $identity) { throw 'Directory is not an owned application installation' }
} elseif ($Action -eq 'install') {
 New-Item -ItemType Directory -Path $Root | Out-Null
 [IO.File]::WriteAllText($marker,$identity)
} else { throw 'Application is not installed' }
function Update-OwnedCodexIntegration([string]$Mode) {
 $selection=Join-Path $Root 'current.json'
 if (-not (Test-Path -LiteralPath $selection)) { return }
 $selected=(Get-Content -LiteralPath $selection -Raw | ConvertFrom-Json).version
 if ($selected -notmatch '^[a-zA-Z0-9.-]+$') { throw 'Invalid installed version' }
 $selectedPackage=Join-Path (Join-Path $Root 'versions') $selected
 $helper=Join-Path $selectedPackage 'apps/desktop/manage-codex-integration.mjs'
 if (Test-Path -LiteralPath $helper) {
  & (Join-Path $selectedPackage 'runtime/node.exe') $helper $Mode $Root
  if ($LASTEXITCODE) { throw 'Owned Codex integration update failed' }
 }
}
$lock=$null
$dataLock=$null
$databaseLock=$null
try {
 $lock=[IO.File]::Open((Join-Path $Root '.package-lock'),[IO.FileMode]::OpenOrCreate,[IO.FileAccess]::ReadWrite,[IO.FileShare]::None)
 if ($Action -in @('install','rollback','uninstall') -and (Test-Path -LiteralPath $data)) {
  $dataMarker=Join-Path $data '.acb-data'
  if (-not (Test-Path -LiteralPath $dataMarker) -or [IO.File]::ReadAllText($dataMarker) -ne "AI-Collaboration-Board local data`n") { throw 'Existing data directory is not owned by this application' }
  $dataLock=[IO.File]::Open((Join-Path $data '.acb-runtime-lock'),[IO.FileMode]::OpenOrCreate,[IO.FileAccess]::ReadWrite,[IO.FileShare]::None)
  if (Test-Path -LiteralPath (Join-Path $data 'board.sqlite')) { $databaseLock=[IO.File]::Open((Join-Path $data 'board.sqlite'),[IO.FileMode]::Open,[IO.FileAccess]::ReadWrite,[IO.FileShare]::None) }
 }

 if ($Action -eq 'install') {
  $manifestPath=Join-Path $PSScriptRoot 'package-manifest.json'
  $manifest=Get-Content -LiteralPath $manifestPath -Raw | ConvertFrom-Json
  if ($manifest.platform -ne 'win32' -or $manifest.arch -ne 'x64' -or $manifest.version -notmatch '^[a-zA-Z0-9.-]+$') { throw 'Unsupported package' }
  $manifestHash=(FileHash $manifestPath)
  $version=$manifest.version+'-'+$manifestHash.Substring(0,12)
  $versions=Join-Path $Root 'versions'
  New-Item -ItemType Directory -Force -Path $versions | Out-Null
  $destination=Join-Path $versions $version
  if (Test-Path -LiteralPath $destination) {
   # A previous attempt may have finished staging but failed before selecting this version.
   if ((FileHash (Join-Path $destination 'package-manifest.json')) -ne $manifestHash) { throw 'Existing candidate identity differs' }
   foreach ($file in $manifest.files) {
    if ([IO.Path]::IsPathRooted($file.path) -or $file.path -match '(^|[\\/])\.\.([\\/]|$)' -or $file.path -match ':') { throw 'Invalid package path' }
    if ((FileHash (Join-Path $destination $file.path)) -ne $file.sha256) { throw 'Existing candidate checksum differs' }
   }
  } else {
   $stage=Join-Path $versions ('.staging-'+[guid]::NewGuid())
   New-Item -ItemType Directory -Path $stage | Out-Null
   try {
    foreach ($file in $manifest.files) {
     if ([IO.Path]::IsPathRooted($file.path) -or $file.path -match '(^|[\\/])\.\.([\\/]|$)' -or $file.path -match ':') { throw 'Invalid package path' }
     $source=Join-Path $PSScriptRoot $file.path
     $target=Join-Path $stage $file.path
     if ([IO.File]::GetAttributes((PackageFilePath $source)) -band [IO.FileAttributes]::ReparsePoint) { throw 'Package links are forbidden' }
     [IO.Directory]::CreateDirectory((PackageFilePath ([IO.Path]::GetDirectoryName($target)))) | Out-Null
     [IO.File]::Copy((PackageFilePath $source),(PackageFilePath $target))
     if ((FileHash $target) -ne $file.sha256) { throw ('Package checksum mismatch: '+$file.path) }
    }
    Copy-Item -LiteralPath $manifestPath -Destination (Join-Path $stage 'package-manifest.json')
    if ((FileHash (Join-Path $stage 'package-manifest.json')) -ne $manifestHash) { throw 'Package manifest changed during installation' }
    Move-Item -LiteralPath $stage -Destination $destination
   } finally {
    if ([IO.Directory]::Exists((PackageFilePath $stage))) { Remove-OwnedPackagePath $stage }
   }
  }
  foreach ($name in @('Manage.ps1','Launch.cmd','Rollback.cmd','Uninstall.cmd','Uninstall-And-Delete-Data.cmd','CLI.ps1','Startup.ps1')) { Copy-Item -LiteralPath (Join-Path $destination $name) -Destination (Join-Path $Root $name) -Force }
  if (Test-Path -LiteralPath (Join-Path $destination 'MCP-Login.cmd')) { Copy-Item -LiteralPath (Join-Path $destination 'MCP-Login.cmd') -Destination (Join-Path $Root 'MCP-Login.cmd') -Force }
  if (-not (Test-Path -LiteralPath $settings)) {
   $settingsTemporary=Join-Path $Root ('installation-'+[guid]::NewGuid()+'.tmp')
   try { [IO.File]::WriteAllText($settingsTemporary,(@{data_directory=$data} | ConvertTo-Json)); [IO.File]::Move($settingsTemporary,$settings) }
   finally { if (Test-Path -LiteralPath $settingsTemporary) { Remove-Item -LiteralPath $settingsTemporary -Force } }
  }
  $pointer=Join-Path $Root 'current.json'
  $temporary=Join-Path $Root ('current-'+[guid]::NewGuid()+'.tmp')
  try {
   [IO.File]::WriteAllText($temporary,(@{version=$version} | ConvertTo-Json))
   if (Test-Path -LiteralPath $pointer) {
    $selected=Get-Content -LiteralPath $pointer -Raw | ConvertFrom-Json
    if ($selected.version -ne $version) { [IO.File]::Replace($temporary,$pointer,(Join-Path $Root 'previous.json')) }
   } else { [IO.File]::Move($temporary,$pointer) }
  } finally { if (Test-Path -LiteralPath $temporary) { Remove-Item -LiteralPath $temporary -Force } }
  . (Join-Path $Root 'Startup.ps1')
  Write-WitchupServiceEntry
  $prefs=Get-Content -LiteralPath $settings -Raw -Encoding UTF8 | ConvertFrom-Json
  $enabled=if ($NoStartup) {$false} elseif ($null -ne $prefs.startup_enabled) {[bool]$prefs.startup_enabled} else {$true}
  if ((Get-WitchupStartupStatus).managed) {Set-WitchupStartup $enabled $null | Out-Null}
  Update-OwnedCodexIntegration 'refresh'
  Write-Output ('Installed '+$version+'. Run '+(Join-Path $Root 'Launch.cmd'))
 } elseif ($Action -eq 'rollback') {
  $previous=Get-Content -LiteralPath (Join-Path $Root 'previous.json') -Raw | ConvertFrom-Json
  if ($previous.version -notmatch '^[a-zA-Z0-9.-]+$') { throw 'Invalid previous version' }
  $package=Join-Path (Join-Path $Root 'versions') $previous.version
  $manifestPath=Join-Path $package 'package-manifest.json'
  $manifest=Get-Content -LiteralPath $manifestPath -Raw | ConvertFrom-Json
  if ($previous.version -ne ($manifest.version+'-'+(FileHash $manifestPath).Substring(0,12))) { throw 'Previous package identity differs' }
  foreach ($file in $manifest.files) {
   if ([IO.Path]::IsPathRooted($file.path) -or $file.path -match '(^|[\\/])\.\.([\\/]|$)' -or $file.path -match ':') { throw 'Invalid previous package path' }
   if ((FileHash (Join-Path $package $file.path)) -ne $file.sha256) { throw 'Previous package checksum mismatch' }
  }
  $temporary=Join-Path $Root ('current-'+[guid]::NewGuid()+'.tmp')
  [IO.File]::WriteAllText($temporary,(@{version=$previous.version} | ConvertTo-Json))
  [IO.File]::Replace($temporary,(Join-Path $Root 'current.json'),(Join-Path $Root 'previous.json'))
  Update-OwnedCodexIntegration 'refresh'
  Write-Output 'Previous application version selected. Application data is preserved; newer data may require its matching application or an isolated recovery copy.'
 } elseif ($Action -in @('startup-status','startup-enable','startup-disable')) {
  . (Join-Path $Root 'Startup.ps1')
  $status=if ($Action -eq 'startup-status') {Get-WitchupStartupStatus} else {Set-WitchupStartup ($Action -eq 'startup-enable') $ExpectedStartupETag}
  $status | ConvertTo-Json -Compress
 } elseif ($Action -in @('launch','mcp-login')) {
  $current=Get-Content -LiteralPath (Join-Path $Root 'current.json') -Raw | ConvertFrom-Json
  if ($current.version -notmatch '^[a-zA-Z0-9.-]+$') { throw 'Invalid installed version' }
  $package=Join-Path (Join-Path $Root 'versions') $current.version
  $env:ACB_INSTALLATION='installer'
  $env:WITCHUP_INSTALLATION='installer'
  $env:WITCHUP_INSTALL_ROOT=$Root
  $env:ACB_DATA_DIR=$data
  $env:WITCHUP_DATA_DIR=$data
  $env:DATABASE_URL=$null
  $env:HOST='127.0.0.1'
  $env:PORT='0'
  $env:ACB_CODEX_BINARY=$null
  $env:WITCHUP_CODEX_BINARY=$null
  $entry=if ($Action -eq 'mcp-login') { 'apps/desktop/mcp-login.mjs' } else { 'apps/desktop/launch.mjs' }
  # Runtime owns the data lease; leave the package lock available to user startup settings.
  $lock.Dispose();$lock=$null
  $launchArgs=@();if ($AutoStart) {$launchArgs+='--autostart'};if ($BackgroundOnly) {$launchArgs+='--background-only'}
  & (Join-Path $package 'runtime/node.exe') (Join-Path $package $entry) @launchArgs
  if ($LASTEXITCODE) { throw 'Workbench failed to start. Keep its startup message for review.' }
 } else {
  if ($DeleteData -and (Test-Path -LiteralPath $data)) {
   # Validate ownership and every child before any destructive operation.
   $dataMarker=Join-Path $data '.acb-data'
   if (-not (Test-Path -LiteralPath $dataMarker) -or [IO.File]::ReadAllText($dataMarker) -ne "AI-Collaboration-Board local data`n") { throw 'Data directory is not owned by this application' }
   $pending=New-Object 'System.Collections.Generic.Queue[string]'
   $ancestor=$data
   while ($ancestor) {
    if ((Get-Item -LiteralPath $ancestor -Force).Attributes -band [IO.FileAttributes]::ReparsePoint) { throw 'Data directory must not contain links' }
    $parent=[IO.Path]::GetDirectoryName($ancestor); if ($parent -eq $ancestor) { break }; $ancestor=$parent
   }
   $pending.Enqueue($data)
   while ($pending.Count) {
    foreach ($entry in Get-ChildItem -LiteralPath $pending.Dequeue() -Force) {
     if ($entry.Attributes -band [IO.FileAttributes]::ReparsePoint) { throw 'Data directory must not contain links' }
     if ($entry.PSIsContainer) { $pending.Enqueue($entry.FullName) }
    }
   }
   if (-not $ConfirmDeleteData) {
    Add-Type -AssemblyName System.Windows.Forms
    $answer=[Windows.Forms.MessageBox]::Show("Permanently delete the business data, drafts, credentials and recovery material in this exact directory? Sibling browser profiles and caches are retained.`n$data`nKeep an independent backup before continuing.",'Delete application data',[Windows.Forms.MessageBoxButtons]::YesNoCancel,[Windows.Forms.MessageBoxIcon]::Warning,[Windows.Forms.MessageBoxDefaultButton]::Button2)
    if ($answer -eq [Windows.Forms.DialogResult]::Cancel) { return }
    $DeleteData=$answer -eq [Windows.Forms.DialogResult]::Yes
   }
  }
  if ($DeleteData -and $null -eq $dataLock -and (Test-Path -LiteralPath $data)) { $dataLock=[IO.File]::Open((Join-Path $data '.acb-runtime-lock'),[IO.FileMode]::OpenOrCreate,[IO.FileAccess]::ReadWrite,[IO.FileShare]::None) }
  if ($DeleteData -and $null -eq $databaseLock -and (Test-Path -LiteralPath (Join-Path $data 'board.sqlite'))) { $databaseLock=[IO.File]::Open((Join-Path $data 'board.sqlite'),[IO.FileMode]::Open,[IO.FileAccess]::ReadWrite,[IO.FileShare]::None) }
  $preserveStartup=[bool](Get-Content -LiteralPath $settings -Raw -Encoding UTF8 | ConvertFrom-Json).startup_user_modified
  if (Test-Path -LiteralPath (Join-Path $Root 'Startup.ps1')) {. (Join-Path $Root 'Startup.ps1');$preserveStartup=Remove-WitchupStartup;if ($preserveStartup) {$prefs=Get-Content -LiteralPath $settings -Raw -Encoding UTF8 | ConvertFrom-Json;$prefs | Add-Member -NotePropertyName startup_user_modified -NotePropertyValue $true -Force;[IO.File]::WriteAllText($settings,($prefs|ConvertTo-Json),[Text.UTF8Encoding]::new($false))}}
  Update-OwnedCodexIntegration 'remove'
  # The verified installation root is separate from application data. Remove only package files.
  Get-ChildItem -LiteralPath $Root -Force | Where-Object { $_.Name -notin @('.package-lock','.acb-package','installation.json') -and -not ($preserveStartup -and $_.Name -eq 'Background.vbs') } | ForEach-Object { Remove-OwnedPackagePath $_.FullName }
  if ($DeleteData -and (Test-Path -LiteralPath $data)) { if ($null -ne $databaseLock) { $databaseLock.Dispose(); $databaseLock=$null }; Get-ChildItem -LiteralPath $data -Force | Where-Object { $_.Name -ne '.acb-runtime-lock' } | ForEach-Object { Remove-Item -LiteralPath $_.FullName -Recurse -Force }; $dataLock.Dispose(); $dataLock=$null; Remove-Item -LiteralPath (Join-Path $data '.acb-runtime-lock') -Force; [IO.Directory]::Delete($data,$false); Write-Output 'Application files and explicitly selected data removed.' } else { Write-Output ('Application files removed. Data retained at '+$data) }
 }
} finally { if ($null -ne $databaseLock) { $databaseLock.Dispose() }; if ($null -ne $dataLock) { $dataLock.Dispose() }; if ($null -ne $lock) { $lock.Dispose() } }

if ($Action -in @('install','rollback') -and -not $NoLaunch) {
 $shell=Join-Path $env:SystemRoot 'System32/WindowsPowerShell/v1.0/powershell.exe'
 $arguments='-NoProfile -ExecutionPolicy Bypass -File "'+(Join-Path $Root 'Manage.ps1')+'" -Action launch -Root "'+$Root+'"'
 Start-Process -FilePath $shell -ArgumentList $arguments -WindowStyle Hidden | Out-Null
}
