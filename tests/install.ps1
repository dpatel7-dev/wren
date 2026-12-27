# Installs wren the way the README says to, looks at what that did, and takes it off again. Only for a PC nobody uses, like GitHub's.
$ErrorActionPreference = 'Stop'; if (-not $env:CI) { throw 'This is only for a test machine: it installs wren and removes it again.' }
$line = (Get-Content "$PSScriptRoot\..\README.md" | Where-Object { $_ -like 'powershell -c "curl.exe*' } | Select-Object -First 1); Write-Host "  $line"
cmd /c $line; $dir = Join-Path $env:LOCALAPPDATA 'Programs\wren'; $exe = "$dir\wren.exe"; $bad = 0
function Is([string]$what, $yes) { if ($yes) { Write-Host "  ok: $what" } else { Write-Host "  NOT SO: $what"; $script:bad++ } }
$desk = Join-Path ([Environment]::GetFolderPath('DesktopDirectory')) 'wren.lnk'; $start = Join-Path ([Environment]::GetFolderPath('Programs')) 'wren.lnk'; $sh = New-Object -ComObject WScript.Shell
function Goes([string]$l) { (Test-Path $l) -and $sh.CreateShortcut($l).TargetPath -eq $exe }
Is 'it is installed' (Test-Path $exe); Is 'a desktop shortcut that opens it' (Goes $desk); Is 'one in Start' (Goes $start)
Is 'Windows knows it as a browser' ((Get-ItemProperty 'HKCU:\Software\RegisteredApplications').wren); Is 'it is in Installed apps' (Test-Path 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\wren')
Start-Sleep -Seconds 6; $p = @(Get-Process wren -ErrorAction SilentlyContinue | Where-Object { $_.Path -eq $exe }); Is 'it opened, and stays open' ($p.Count -ge 1)
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "$dir\uninstall.ps1"
Is 'and all of it goes again' (-not ((Test-Path $exe) -or (Test-Path $desk) -or (Test-Path $start) -or (Test-Path 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\wren')))
if ($bad) { exit 1 }
