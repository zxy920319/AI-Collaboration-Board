param([Parameter(Mandatory=$true)][string]$CandidateDirectory,[switch]$UseApprovedFixtureRule,[switch]$ApproveModelReview,[switch]$NativeDialogs,[switch]$ResumeFixture,[switch]$FinishAfterCompletion)
$ErrorActionPreference='Stop'
if($UseApprovedFixtureRule -and -not $ApproveModelReview){throw 'Fixed gateway approval alone does not authorize automatic model review; explicit approval and -ApproveModelReview are required'}
if($ApproveModelReview -and -not $UseApprovedFixtureRule){throw 'Automatic model review requires the exact fixture gateway rule'}
$repository=[IO.Path]::GetFullPath((Join-Path $PSScriptRoot '../../..'))
$candidate=[IO.Path]::GetFullPath($CandidateDirectory)
$node=Join-Path $candidate 'runtime/node.exe'
if(-not (Test-Path -LiteralPath (Join-Path $candidate 'package-manifest.json')) -or -not (Test-Path -LiteralPath $node)){throw 'An extracted candidate package is required'}
$cli=Join-Path $repository '.superpowers/sdd/2026-12-09-background-codex-cli/real-client/installed/CLI.ps1'
$codexDirectory=if($env:CODEX_HOME){$env:CODEX_HOME}else{Join-Path $env:USERPROFILE '.codex'}
$rule=Join-Path $codexDirectory 'rules/witchup-isolated-7d4b465.rules'
$content=$null
try{
 if($UseApprovedFixtureRule){
  # This opt-in uses only the exact gateway the operator has explicitly approved.
  # No generic shell/Node rule, directory grant, model credential or persistent policy change.
  if(Test-Path -LiteralPath $rule){throw 'A fixture rule already exists; reconcile it instead of replacing it'}
  $shell=Join-Path $env:SystemRoot 'System32/WindowsPowerShell/v1.0/powershell.exe'
  $pattern=ConvertTo-Json -InputObject @($shell,'-NoProfile','-File',$cli) -Compress
  Write-Output ('Temporary exact CLI command prefix: '+$pattern)
  $content='prefix_rule(pattern='+$pattern+', decision="allow", justification="User-approved isolated Witchup CLI gateway only")' + "`n"
  New-Item -ItemType Directory -Force -Path (Split-Path -Parent $rule) | Out-Null
  $stream=[IO.File]::Open($rule,[IO.FileMode]::CreateNew,[IO.FileAccess]::Write,[IO.FileShare]::None)
  try{$bytes=[Text.UTF8Encoding]::new($false).GetBytes($content);$stream.Write($bytes,0,$bytes.Length)}finally{$stream.Dispose()}
 }
 $flags=@();if($NativeDialogs){$flags+='--native-dialogs'};if($UseApprovedFixtureRule){$flags+='--approved-fixed-cli-rule'};if($ApproveModelReview){$flags+='--approve-model-review'}
 if($FinishAfterCompletion -and ($ResumeFixture -or $NativeDialogs)){throw 'FinishAfterCompletion runs only independent release/revocation checks'}
 $entry=if($FinishAfterCompletion){'finish.mjs'}elseif($ResumeFixture){'resume.mjs'}else{'codex-cli.mjs'}
 & $node (Join-Path $PSScriptRoot $entry) $candidate @flags
 if($LASTEXITCODE){throw 'Real-client acceptance did not pass. Keep the private fixture report and diagnose the actual failure.'}
}finally{
 if($null -ne $content -and (Test-Path -LiteralPath $rule) -and [IO.File]::ReadAllText($rule) -ceq $content){Remove-Item -LiteralPath $rule -Force}
}
