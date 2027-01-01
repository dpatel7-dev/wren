# Builds Nerdium for Windows with the C# compiler that's already in Windows. Nothing to install first.
#
#   .\build.ps1          build it into out\nerdium
#   .\build.ps1 -Run     ...and open it
param([switch]$Run, [string]$Out)
$ErrorActionPreference = 'Stop'
$here = $PSScriptRoot
if (-not $Out) { $Out = Join-Path $here 'out\nerdium' }
$csc = Join-Path $env:windir 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
if (-not (Test-Path $csc)) { throw 'This needs 64-bit Windows with .NET Framework 4.8 (every Windows 10 and 11 has it).' }

New-Item -ItemType Directory -Force $Out | Out-Null
$lib = Join-Path $here 'windows\lib'
$refs = 'System.dll', 'System.Core.dll', 'System.Drawing.dll', 'System.Windows.Forms.dll', 'System.Security.dll', "$lib\Microsoft.Web.WebView2.Core.dll" | ForEach-Object { "/reference:$_" }
# Windows Hello, when this Windows has what's needed to ask it
$net = Join-Path $env:windir 'Microsoft.NET\Framework64\v4.0.30319'; $meta = Join-Path $env:windir 'System32\WinMetadata'; $hello = "$meta\Windows.Foundation.winmd", "$meta\Windows.Security.winmd", "$net\System.Runtime.dll", "$net\System.Runtime.WindowsRuntime.dll", "$net\System.Runtime.InteropServices.WindowsRuntime.dll"
if (-not ($hello | Where-Object { -not (Test-Path $_) })) { $refs = @($refs) + ($hello | ForEach-Object { "/reference:$_" }) + '/define:HELLO' }
$src = Get-ChildItem (Join-Path $here 'windows\*.cs') | ForEach-Object { $_.FullName }
$icon = if (Test-Path "$here\windows\nerdium.ico") { "/win32icon:$here\windows\nerdium.ico" }
& $csc /nologo /optimize+ /warn:4 /platform:x64 /utf8output /codepage:65001 /target:winexe "/out:$Out\nerdium.exe" $icon "/win32manifest:$here\windows\app.manifest" $refs $src
if ($LASTEXITCODE) { throw 'The build failed.' }

Copy-Item "$lib\Microsoft.Web.WebView2.Core.dll", "$lib\WebView2Loader.dll", "$here\windows\nerdium.exe.config", "$here\VERSION", "$here\LICENSE" $Out -Force
Copy-Item "$lib\LICENSE.txt" "$Out\WebView2-LICENSE.txt" -Force
$ui = Join-Path $Out 'ui'
if (Test-Path $ui) { Remove-Item $ui -Recurse -Force }
Copy-Item (Join-Path $here 'ui') $ui -Recurse
if (Test-Path "$ui\dev") { Remove-Item "$ui\dev" -Recurse -Force }
Write-Host "  Built $Out\nerdium.exe ($((Get-Content "$here\VERSION" -Raw).Trim()))"
if ($Run) { Start-Process "$Out\nerdium.exe" }
