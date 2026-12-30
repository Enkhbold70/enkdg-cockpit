<#
.SYNOPSIS
  Saves your Atlassian email and API token for the cockpit's read-only Jira view.
  Run it yourself in a terminal; the token is typed at a hidden prompt and stored with Windows DPAPI
  (Export-Clixml), readable only by your Windows account on this machine. Nothing goes to the repo.
  Create a token at https://id.atlassian.com/manage-profile/security/api-tokens
#>
param([string] $Email)
$ErrorActionPreference = 'Stop'
if (-not $Email) { $Email = Read-Host 'Atlassian account email' }
$token = Read-Host 'API token (hidden)' -AsSecureString
if ($token.Length -eq 0) { throw 'No token entered.' }
$dir = Join-Path $env:LOCALAPPDATA 'EnkDG'
New-Item -ItemType Directory -Force -Path $dir | Out-Null
New-Object System.Management.Automation.PSCredential($Email, $token) | Export-Clixml -Path (Join-Path $dir 'jira.xml')
Write-Host "Saved to $dir\jira.xml (encrypted for this Windows user). The cockpit reads Jira within 5 minutes."
