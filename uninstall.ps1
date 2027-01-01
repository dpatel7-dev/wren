# Takes Nerdium off this PC. Your history and saved pages stay, in case you change your mind; it says where they are.
# -Window is for Settings, Installed apps, where there's no terminal to read: it asks and answers in small windows instead.
param([switch]$Window)
$ErrorActionPreference = 'Stop'
function Tell([string]$t, [string]$buttons = 'OK') { Add-Type -AssemblyName System.Windows.Forms; [string][System.Windows.Forms.MessageBox]::Show($t, 'Nerdium', $buttons) }
if ($Window -and (Tell "Take Nerdium off this PC?`n`nYour history, saved pages and passwords stay, in case you change your mind." 'YesNo') -ne 'Yes') { exit }
trap { if ($Window) { [void](Tell $_.Exception.Message) } else { Write-Host "  $($_.Exception.Message)" }; exit 1 }
$dir = $PSScriptRoot; $exe = Join-Path $dir 'nerdium.exe'
if (-not (Test-Path $exe)) { throw "This isn't where Nerdium is installed." }
function Mine { @(Get-Process Nerdium -ErrorAction SilentlyContinue | Where-Object { $_.Path -eq $exe }) }
Mine | ForEach-Object { $null = $_.CloseMainWindow() }; for ($i = 0; $i -lt 40 -and (Mine); $i++) { Start-Sleep -Milliseconds 250 }
if (Mine) { throw 'Nerdium is still open. Close it, then try again.' }
$p = Start-Process $exe '--unsetup' -Wait -PassThru; if ($p.ExitCode) { throw "The shortcuts couldn't be taken away. Try again." }
Set-Location ([IO.Path]::GetTempPath())
foreach ($f in 'nerdium.exe', 'nerdium.exe.config', 'Microsoft.Web.WebView2.Core.dll', 'WebView2Loader.dll', 'WebView2-LICENSE.txt', 'LICENSE', 'VERSION', 'uninstall.ps1') { Remove-Item (Join-Path $dir $f) -Force -ErrorAction SilentlyContinue }
if (Test-Path "$dir\ui\nerdium.css") { Remove-Item "$dir\ui" -Recurse -Force }
if (-not (Get-ChildItem $dir -Force)) { Remove-Item $dir }
$bye = "Nerdium is gone. Your history, saved pages and passwords are still in $env:LOCALAPPDATA\nerdium; delete that folder if you don't want them."
if ($Window) { [void](Tell $bye) } else { Write-Host "  $bye" }
