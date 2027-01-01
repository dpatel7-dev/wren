# Runs Nerdium's tests in Nerdium itself: off the screen, in a folder of its own, so your real one is never touched.
#   .\tests\run.ps1            everything (needs the internet)
#   .\tests\run.ps1 -Only brain
param([string]$Only, [int]$Port = 9371)
$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot; $exe = Join-Path $root 'out\nerdium\nerdium.exe'; if (-not (Test-Path $exe)) { & "$root\build.ps1" }
$env:NERDIUM_HOME = Join-Path $root ('out\test-' + (Get-Date -Format 'HHmmss') + "-$Port"); $env:NERDIUM_TEST_PORT = $Port
$nerdium = Start-Process $exe -PassThru; $none = (New-Object Threading.CancellationTokenSource 200000).Token; $failed = $false
try {
  $page = $null; $end = (Get-Date).AddSeconds(20); while (-not $page -and (Get-Date) -lt $end) { Start-Sleep -Milliseconds 250; try { $page = (Invoke-RestMethod "http://127.0.0.1:$Port/json") | Where-Object { $_.url -like 'https://nerdium.example/*' -and $_.type -eq 'page' } | Select-Object -First 1 } catch { } }
  if (-not $page) { throw 'Nerdium did not start.' }; Start-Sleep -Milliseconds 900
  $ws = New-Object Net.WebSockets.ClientWebSocket; $ws.ConnectAsync([Uri]$page.webSocketDebuggerUrl, $none).Wait(); $buf = New-Object byte[] 65536; $n = 0
  $site = Start-Process powershell.exe -ArgumentList '-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', "`"$PSScriptRoot\site.ps1`"" -WindowStyle Hidden -PassThru   # a few pages to sign in to, on this PC only
  foreach ($f in 'brain', 'live', 'safe') {
    if ($Only -and $f -ne $Only) { continue }; $n++
    $ask = @{ id = $n; method = 'Runtime.evaluate'; params = @{ expression = [IO.File]::ReadAllText("$PSScriptRoot\$f.js"); awaitPromise = $true; returnByValue = $true; userGesture = $true } } | ConvertTo-Json -Depth 5 -Compress
    $b = [Text.Encoding]::UTF8.GetBytes($ask); $ws.SendAsync((New-Object ArraySegment[byte] (, $b)), 'Text', $true, $none).Wait()
    do { $s = New-Object IO.MemoryStream; do { $r = $ws.ReceiveAsync((New-Object ArraySegment[byte] (, $buf)), $none).Result; if ($r.MessageType -eq "Close" -or $ws.State -ne "Open") { throw "Nerdium went away in the middle of $f" }; $s.Write($buf, 0, $r.Count) } while (-not $r.EndOfMessage); $o = [Text.Encoding]::UTF8.GetString($s.ToArray()) } while ($o -notmatch "`"id`":$n[,}]")
    $j = ($o | ConvertFrom-Json).result; $said = if ($j.exceptionDetails) { 'broke: ' + $j.exceptionDetails.exception.description } else { $j.result.value }
    Write-Host "  ${f}: $said"; if ($said -notmatch '^(\d+) of \1 passed') { $failed = $true; if (Test-Path "$env:NERDIUM_HOME\errors.txt") { Write-Host '  what went wrong behind it (some of it on purpose):'; Get-Content "$env:NERDIUM_HOME\errors.txt" -Tail 60 | ForEach-Object { Write-Host "    $_" } } }
  }
} finally { try { [void](Invoke-WebRequest 'http://localhost:9380/stop' -UseBasicParsing -TimeoutSec 3) } catch { }; if ($site -and -not $site.WaitForExit(2000)) { Stop-Process -Id $site.Id -Confirm:$false }; [void]$nerdium.CloseMainWindow(); if (-not $nerdium.WaitForExit(5000)) { Stop-Process -Id $nerdium.Id -Confirm:$false }; Start-Sleep -Milliseconds 700; if ($env:NERDIUM_HOME -like "$root\out\test-*") { Remove-Item $env:NERDIUM_HOME -Recurse -Force -ErrorAction SilentlyContinue } }
if ($failed) { exit 1 }
