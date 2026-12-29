<#
.SYNOPSIS
  Opens a new terminal window running one Claude prompt (/ci-relay, /tickets finish RPI-n),
  as you would start it by hand. Same clean environment as Start-Ticket's launcher: leaked
  Claude variables are dropped and the user's own values restored.
#>
param(
    [Parameter(Mandatory)][ValidatePattern('^[\w.-]{1,40}$')][string] $Title,
    [Parameter(Mandatory)][ValidatePattern("^/[\w-]+( [\w./-]+)*$")][string] $Prompt,
    [Parameter(Mandatory)][string] $LaunchFile,
    [string] $DevRoot = 'C:\dev'
)
$ErrorActionPreference = 'Stop'

$text = @'
$leak = '^(ANTHROPIC_|CLAUDE|NO_COLOR$|FORCE_COLOR$)'
Get-ChildItem Env: | Where-Object { $_.Name -match $leak } | ForEach-Object { Remove-Item -LiteralPath "Env:$($_.Name)" }
foreach ($scope in 'Machine', 'User') {
    $vars = [Environment]::GetEnvironmentVariables($scope)
    foreach ($k in $vars.Keys) { if ($k -match $leak) { Set-Item -LiteralPath "Env:$k" -Value $vars[$k] } }
}
'@ + "`n`$Host.UI.RawUI.WindowTitle = '$Title'`nSet-Location '$DevRoot'`nclaude -n '$Title' '$Prompt'`n"
[System.IO.File]::WriteAllText($LaunchFile, $text, (New-Object System.Text.UTF8Encoding $true))

$psArgs = @('-NoExit', '-ExecutionPolicy', 'Bypass', '-File', $LaunchFile)
if (Get-Command wt.exe -ErrorAction SilentlyContinue) {
    & wt.exe -w new new-tab --title $Title --suppressApplicationTitle -d $DevRoot powershell.exe @psArgs
} else {
    Start-Process powershell.exe -ArgumentList $psArgs -WorkingDirectory $DevRoot
}
Write-Host "Opened a terminal window running $Prompt"
