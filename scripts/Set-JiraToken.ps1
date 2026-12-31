<#
.SYNOPSIS
  Saves your Atlassian email and API token for the cockpit's read-only Jira view.
  Run it yourself in a terminal; the token is typed at a hidden prompt and stored with Windows DPAPI
  (Export-Clixml), readable only by your Windows account on this machine. Nothing goes to the repo.
  Create a token at https://id.atlassian.com/manage-profile/security/api-tokens
#>
param([string] $Email, [string] $Site)
$ErrorActionPreference = 'Stop'
if (-not $Site) {
  # The site the cockpit uses, from config.local.json (or config.json).
  foreach ($f in 'config.local.json', 'config.json') {
    $p = Join-Path (Split-Path $PSScriptRoot -Parent) $f
    if (-not $Site -and (Test-Path $p)) { $Site = (Get-Content $p -Raw | ConvertFrom-Json).jiraSite }
  }
}
if (-not $Email) { $Email = Read-Host 'Atlassian account email' }
Write-Host 'Paste the token with right-click or Ctrl+Shift+V; nothing is shown while you paste.'
$token = Read-Host 'API token (hidden)' -AsSecureString
# An Atlassian API token is about 190 characters; a few characters means the paste did not go through.
if ($token.Length -lt 20) { throw "The token is only $($token.Length) characters: the paste did not go through. Run this again and paste with right-click." }
$cred = New-Object System.Management.Automation.PSCredential($Email, $token)
if ($Site) {
  $pair = "{0}:{1}" -f $cred.UserName, $cred.GetNetworkCredential().Password
  $headers = @{ Authorization = 'Basic ' + [Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes($pair)); Accept = 'application/json' }
  try { $me = Invoke-RestMethod -Uri "$Site/rest/api/3/myself" -Headers $headers -TimeoutSec 20 }
  catch { throw "Jira at $Site refused this email and token, so nothing was saved: $($_.Exception.Message)" }
  Write-Host "Jira accepted the token: signed in as $($me.displayName)."
}
$dir = Join-Path $env:LOCALAPPDATA 'EnkDG'
New-Item -ItemType Directory -Force -Path $dir | Out-Null
$cred | Export-Clixml -Path (Join-Path $dir 'jira.xml')
Write-Host "Saved to $dir\jira.xml (encrypted for this Windows user). The cockpit reads Jira within 5 minutes."
