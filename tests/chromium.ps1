# The same tests, in the Chromium edition, on Windows. First: cd chromium; npm install
$root = Split-Path $PSScriptRoot; $exe = "$root\chromium\node_modules\electron\dist\electron.exe"; $bad = $false; $site = Start-Process python -ArgumentList "`"$PSScriptRoot\site.py`"" -WindowStyle Hidden -PassThru
foreach ($t in 'brain', 'live', 'safe') {
  $d = Join-Path $env:TEMP ("nerdium-$t-" + (Get-Random)); $env:NERDIUM_HOME = $d; $env:NERDIUM_RUN = "$PSScriptRoot\$t.js"; $env:NERDIUM_OUT = "$d.txt"; $p = Start-Process $exe "`"$root\chromium`"" -PassThru; if (-not $p.WaitForExit(120000)) { Stop-Process -Id $p.Id -Confirm:$false }
  $said = if (Test-Path "$d.txt") { Get-Content "$d.txt" -Raw } else { 'it never finished' }; Write-Host "  chromium ${t}: $said"; if ($said -notmatch '^(\d+) of \1 passed') { $bad = $true }
}
Stop-Process -Id $site.Id -Confirm:$false; if ($bad) { exit 1 }
