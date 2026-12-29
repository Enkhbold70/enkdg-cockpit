# Registers (or replaces) the "EnkDG Cockpit" scheduled task: starts the dashboard at logon, hidden, restarts on failure.
# Remove with: Unregister-ScheduledTask -TaskName 'EnkDG Cockpit' -Confirm:$false
$ErrorActionPreference = 'Stop'
$name = 'EnkDG Cockpit'
$root = Split-Path $PSScriptRoot -Parent
$node = (Get-Command node.exe).Source
New-Item -ItemType Directory -Force (Join-Path $root 'data') | Out-Null

$cmd = "Set-Location -LiteralPath '$root'; & '$node' server\main.ts *>> data\server.log"
$action = New-ScheduledTaskAction -Execute 'powershell.exe' -WorkingDirectory $root `
  -Argument "-NoProfile -NonInteractive -WindowStyle Hidden -ExecutionPolicy Bypass -Command `"$cmd`""
$trigger = New-ScheduledTaskTrigger -AtLogOn -User "$env:USERDOMAIN\$env:USERNAME"
$settings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries `
  -ExecutionTimeLimit ([TimeSpan]::Zero) -RestartCount 5 -RestartInterval (New-TimeSpan -Minutes 1) -MultipleInstances IgnoreNew
Register-ScheduledTask -TaskName $name -Description 'EnkDG Cockpit local dashboard (http://localhost:4520)' `
  -Action $action -Trigger $trigger -Settings $settings -Force | Out-Null
"Registered scheduled task '$name' (at logon). Start now: Start-ScheduledTask -TaskName '$name'"
