<#
.SYNOPSIS
  Read-only Jira lookups for the cockpit: -Probe checks the sign-in; -Keys returns status, Failed QA count
  and the latest comment per ticket as JSON; -Assigned lists my unfinished RPI issues. Credentials come from Set-JiraToken.ps1; never printed.
#>
param(
    [Parameter(Mandatory)][ValidatePattern('^https://[\w.-]+$')][string] $Site,
    [ValidatePattern('^([A-Z]+-\d+)(,[A-Z]+-\d+)*$')][string] $Keys,
    [switch] $Assigned,
    [switch] $Probe
)
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding $false
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
$file = Join-Path $env:LOCALAPPDATA 'EnkDG\jira.xml'
if (-not (Test-Path $file)) { '{"setup":false}'; exit 0 }
$cred = Import-Clixml $file
$pair = '{0}:{1}' -f $cred.UserName, $cred.GetNetworkCredential().Password
$headers = @{ Authorization = 'Basic ' + [Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes($pair)); Accept = 'application/json' }
$pair = $null

function Get-AdfText($node) {
    if ($null -eq $node) { return '' }
    $t = if ($node.text) { $node.text } else { '' }
    foreach ($c in @($node.content)) { if ($c) { $t += Get-AdfText $c } }
    if ($node.type -in 'paragraph', 'heading', 'listItem') { $t += ' ' }
    $t
}

if ($Probe) {
    $me = Invoke-RestMethod -Uri "$Site/rest/api/3/myself" -Headers $headers -TimeoutSec 20
    @{ setup = $true; ok = $true; user = $me.displayName } | ConvertTo-Json -Compress
    exit 0
}

# Jira answers 404 to an unauthenticated issue read, so check the sign-in first or every ticket reads "not found".
try { $null = Invoke-RestMethod -Uri "$Site/rest/api/3/myself" -Headers $headers -TimeoutSec 20 }
catch { throw "Jira refused the saved token; run scripts\Set-JiraToken.ps1 again." }
if ($Assigned) {
    $jql = [uri]::EscapeDataString('project = RPI AND assignee = currentUser() AND statusCategory != Done ORDER BY updated DESC')
    $list = @(); $next = $null
    do {
        $uri = "$Site/rest/api/3/search/jql?jql=$jql&fields=summary,status,priority,issuetype,fixVersions,updated&maxResults=100"
        if ($next) { $uri += '&nextPageToken=' + [uri]::EscapeDataString($next) }
        $r = Invoke-RestMethod -Uri $uri -Headers $headers -TimeoutSec 30
        foreach ($i in $r.issues) {
            $list += @{
                key = $i.key; summary = $i.fields.summary; status = $i.fields.status.name; category = $i.fields.status.statusCategory.key
                type = $i.fields.issuetype.name; priority = $i.fields.priority.name; updated = $i.fields.updated
                fixVersions = @($i.fields.fixVersions | ForEach-Object { $_.name })
            }
        }
        $next = $r.nextPageToken
    } while ($next -and $list.Count -lt 500)
    @{ setup = $true; items = $list } | ConvertTo-Json -Depth 5 -Compress
    exit 0
}
$items = @{}
foreach ($key in ($Keys -split ',')) {
    try {
        $i = Invoke-RestMethod -Uri "$Site/rest/api/3/issue/$($key)?fields=status,comment,summary&expand=changelog" -Headers $headers -TimeoutSec 30
    } catch {
        $code = $_.Exception.Response.StatusCode.value__
        if ($code -eq 404) { $items[$key] = @{ error = 'not found or no access' }; continue }
        throw
    }
    $failed = @($i.changelog.histories | Where-Object { $_.items | Where-Object { $_.field -eq 'status' -and $_.toString -eq 'Failed QA' } })
    $last = @($i.fields.comment.comments) | Select-Object -Last 1
    $text = if ($last) { ((Get-AdfText $last.body) -replace '\s+', ' ').Trim() } else { '' }
    $items[$key] = @{
        status = $i.fields.status.name; category = $i.fields.status.statusCategory.key; summary = $i.fields.summary
        failedQa = $failed.Count; lastFailedQa = ($failed | ForEach-Object { $_.created } | Sort-Object | Select-Object -Last 1)
        comment = if ($last) { @{ author = $last.author.displayName; at = $last.created; text = $text.Substring(0, [Math]::Min(400, $text.Length)) } } else { $null }
    }
}
@{ setup = $true; items = $items } | ConvertTo-Json -Depth 5 -Compress
