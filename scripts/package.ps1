# Build a ZIP for the Chrome Web Store / Edge Add-ons.
# Usage: powershell -ExecutionPolicy Bypass -File scripts\package.ps1
# Output: dist\cross-platform-assistant-v<version>.zip
#
# dist/ is the built extension (see scripts/build.mjs); this script only zips it.
# Run `npm run build` first, or use `npm run zip` which builds then packages.
#
# NOTE: keep this file ASCII-only. Windows PowerShell 5.1 reads BOM-less
# scripts as ANSI; non-ASCII comments can swallow the next line's newline
# and silently turn code into a comment (this broke packaging once).

$ErrorActionPreference = 'Stop'

# Compress-Archive writes progress; in redirected / CI hosts that can throw
# "ReadConsoleOutput: Access is denied". Progress is noise here anyway.
$ProgressPreference = 'SilentlyContinue'

$root = Split-Path -Parent $PSScriptRoot
$src = Join-Path $root 'dist'
$stage = Join-Path $src 'stage'

$manifestPath = Join-Path $src 'manifest.json'
if (-not (Test-Path $manifestPath)) {
  throw "dist/manifest.json not found. Run 'npm run build' first."
}

if (Test-Path $stage) { Remove-Item $stage -Recurse -Force }
New-Item -ItemType Directory -Path $stage -Force | Out-Null

# Ship the whole built extension, skipping the staging dir and previous archives.
Get-ChildItem $src -Force |
  Where-Object { $_.Name -ne 'stage' -and $_.Extension -ne '.zip' } |
  ForEach-Object { Copy-Item $_.FullName $stage -Recurse }

$manifest = Get-Content $manifestPath -Raw -Encoding UTF8 | ConvertFrom-Json
$zip = Join-Path $src ("cross-platform-assistant-v{0}.zip" -f $manifest.version)

# -Path ends with \*: the ZIP root contains manifest.json etc. directly.
Compress-Archive -Path (Join-Path $stage '*') -DestinationPath $zip -Force

if (-not (Test-Path $zip)) {
  throw "Packaging failed, archive not found: $zip"
}

Remove-Item $stage -Recurse -Force

Write-Host "Created: $zip"
