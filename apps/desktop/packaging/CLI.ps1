$CLIArgs=$args
$ErrorActionPreference='Stop'
# The approved gateway loads only its packaged entry and dependencies.
$env:NODE_OPTIONS=$null
$env:NODE_PATH=$null
$root=[IO.Path]::GetFullPath($PSScriptRoot).TrimEnd('\')
if ([IO.File]::ReadAllText((Join-Path $root '.acb-package')) -cne 'AI-Collaboration-Board managed package v1') {throw 'Application is not installed'}
$current=Get-Content -LiteralPath (Join-Path $root 'current.json') -Raw -Encoding UTF8 | ConvertFrom-Json
if ($current.version -notmatch '^[a-zA-Z0-9.-]+$') {throw 'Invalid installed version'}
$package=Join-Path (Join-Path $root 'versions') $current.version
$settings=Get-Content -LiteralPath (Join-Path $root 'installation.json') -Raw -Encoding UTF8 | ConvertFrom-Json
$env:WITCHUP_DATA_DIR=$settings.data_directory
$env:WITCHUP_INSTALL_ROOT=$root
& (Join-Path $package 'runtime/node.exe') (Join-Path $package 'apps/cli/dist/main.js') @CLIArgs
exit $LASTEXITCODE
