# Installs Nerdium the way the README says to, looks at what that did, and takes it off again. Only for a PC nobody uses, like GitHub's.
$ErrorActionPreference = 'Stop'; if (-not $env:CI) { throw 'This is only for a test machine: it installs Nerdium and removes it again.' }
$line = (Get-Content "$PSScriptRoot\..\README.md" | Where-Object { $_ -like 'powershell -c "curl.exe*' } | Select-Object -First 1); Write-Host "  $line"
# first the version before the new name, with something worth keeping in it
$old = Join-Path $env:TEMP 'old-wren'; Invoke-WebRequest 'https://github.com/dpatel7-dev/nerdium/archive/4fd6919.zip' -OutFile "$old.zip" -UseBasicParsing; Expand-Archive "$old.zip" $old
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "$((Get-ChildItem $old -Directory | Select-Object -First 1).FullName)\install.ps1" | Out-Null; Start-Sleep -Seconds 6
$wren = Join-Path $env:LOCALAPPDATA 'Programs\wren\wren.exe'; $had = Test-Path $wren; Get-Process wren -ErrorAction SilentlyContinue | ForEach-Object { [void]$_.CloseMainWindow() }; Start-Sleep -Seconds 4; [IO.File]::WriteAllText("$env:LOCALAPPDATA\wren\data\saved.json", '[{"u":"https://example.com/kept","t":"Kept","at":1}]')
cmd /c $line; $dir = Join-Path $env:LOCALAPPDATA 'Programs\nerdium'; $exe = "$dir\nerdium.exe"; $bad = 0
function Is([string]$what, $yes) { if ($yes) { Write-Host "  ok: $what" } else { Write-Host "  NOT SO: $what"; $script:bad++ } }
$desk = Join-Path ([Environment]::GetFolderPath('DesktopDirectory')) 'Nerdium Lite.lnk'; $start = Join-Path ([Environment]::GetFolderPath('Programs')) 'Nerdium Lite.lnk'; $sh = New-Object -ComObject WScript.Shell
function Goes([string]$l) { (Test-Path $l) -and $sh.CreateShortcut($l).TargetPath -eq $exe }
Is 'it is installed' (Test-Path $exe); Is 'Wren was there before, and is gone now' ($had -and -not (Test-Path $wren)); Is 'a desktop shortcut that opens it' (Goes $desk); Is 'one in Start' (Goes $start)
Is 'Windows knows it as a browser' ((Get-ItemProperty 'HKCU:\Software\RegisteredApplications').nerdium); Is 'it is in Installed apps' (Test-Path 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\nerdium')
Start-Sleep -Seconds 6; $p = @(Get-Process Nerdium -ErrorAction SilentlyContinue | Where-Object { $_.Path -eq $exe }); Is 'it opened, and stays open' ($p.Count -ge 1); $kept = "$env:LOCALAPPDATA\nerdium\data\saved.json"; Is 'what Wren kept came along' ((Test-Path $kept) -and (Get-Content $kept -Raw) -like '*example.com/kept*')
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "$dir\uninstall.ps1"
Is 'and all of it goes again' (-not ((Test-Path $exe) -or (Test-Path $desk) -or (Test-Path $start) -or (Test-Path 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\nerdium')))
if ($bad) { exit 1 }
