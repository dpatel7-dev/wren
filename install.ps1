# Installs wren for you, on Windows 10 or 11. No administrator password, and nothing outside your own user folder.
#
#   powershell -ExecutionPolicy Bypass -File install.ps1
#
# It builds wren here, with the C# compiler that's already in Windows, puts it in %LOCALAPPDATA%\Programs\wren, adds it
# to Start and your desktop, and tells Windows it's a browser, so you can choose it as your usual one. Run it again to update.
# To remove it: Settings, Apps, Installed apps, wren, Uninstall.
#
# For testing: WREN_DIR (another place to put it), WREN_PLAIN=1 (only the files: no Start menu, nothing told to Windows).
$ErrorActionPreference = 'Stop'
$dir = if ($env:WREN_DIR) { [IO.Path]::GetFullPath($env:WREN_DIR) } else { Join-Path $env:LOCALAPPDATA 'Programs\wren' }
$exe = Join-Path $dir 'wren.exe'
function Say([string]$t) { Write-Host "  > $t" }
Write-Host ''; Write-Host '  wren'; Write-Host ''
if (-not [Environment]::Is64BitOperatingSystem) { throw 'wren needs 64-bit Windows.' }
# an existing folder is only ever replaced when it's wren's own
if ((Test-Path $dir) -and -not (Test-Path $exe) -and (Get-ChildItem $dir -Force | Select-Object -First 1)) { throw "There's something else in $dir already, so nothing was changed." }
function Mine { @(Get-Process wren -ErrorAction SilentlyContinue | Where-Object { $_.Path -eq $exe }) }

$new = Join-Path ([IO.Path]::GetTempPath()) ('wren-' + [Guid]::NewGuid().ToString('N'))
try {
  Say 'Building it (a few seconds)'
  & (Join-Path $PSScriptRoot 'build.ps1') -Out $new | Out-Null
  Copy-Item (Join-Path $PSScriptRoot 'uninstall.ps1') $new
  if (Mine) { Say 'Closing wren'; Mine | ForEach-Object { $null = $_.CloseMainWindow() }; for ($i = 0; $i -lt 40 -and (Mine); $i++) { Start-Sleep -Milliseconds 250 } }
  if (Mine) { throw 'wren is still open. Close it, then run this again.' }

  Say 'Putting it in place'
  $old = "$dir.old"; New-Item -ItemType Directory -Force (Split-Path $dir) | Out-Null
  if (Test-Path "$old\wren.exe") { Remove-Item $old -Recurse -Force }
  if (Test-Path $dir) { try { Move-Item $dir $old } catch { throw "Windows is still using wren's files. Restart the PC, then run this again." } }
  try { Copy-Item $new $dir -Recurse } catch { if (Test-Path "$old\wren.exe") { if (Test-Path $exe) { Remove-Item $dir -Recurse -Force }; Move-Item $old $dir }; throw }
  if (Test-Path "$old\wren.exe") { Remove-Item $old -Recurse -Force -ErrorAction SilentlyContinue }
} finally { if (Test-Path "$new\wren.exe") { Remove-Item $new -Recurse -Force -ErrorAction SilentlyContinue } }

if ($env:WREN_PLAIN -ne '1') {
  Say 'Adding it to Start and your desktop'   # and telling Windows it's a browser: windows\Reach.cs does all of that
  $p = Start-Process $exe '--setup', 'start,desktop' -Wait -PassThru
  if ($p.ExitCode) { throw "wren is in $dir, but its shortcuts couldn't be made. Open wren.exe there." }
}
Write-Host ''; Write-Host "  Done. wren $((Get-Content "$dir\VERSION" -Raw).Trim()) is in $dir" -ForegroundColor Green
if ($env:WREN_PLAIN -ne '1') { Write-Host "  It's in Start and on your desktop. To make it your usual browser: wren, Settings, Make it wren."; Start-Process $exe }
Write-Host ''
