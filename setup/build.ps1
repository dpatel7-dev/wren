# Makes nerdium-setup.exe, the one file people download: builds Nerdium, packs it, and puts it inside the installer.
#
#   .\setup\build.ps1          into out\nerdium-setup.exe
$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot; $out = Join-Path $root 'out'; $pack = Join-Path $out 'pack'; $zip = Join-Path $out 'nerdium.zip'
$net = Join-Path $env:windir 'Microsoft.NET\Framework64\v4.0.30319'
if (Test-Path "$pack\nerdium.exe") { Remove-Item $pack -Recurse -Force }
& "$root\build.ps1" -Out $pack; Copy-Item "$root\uninstall.ps1" $pack
if (Test-Path $zip) { Remove-Item $zip }
# written by hand and not by CreateFromDirectory, which on older Windows puts backslashes in the names
Add-Type -AssemblyName System.IO.Compression, System.IO.Compression.FileSystem
$z = [IO.Compression.ZipFile]::Open($zip, 'Create')
try { foreach ($f in Get-ChildItem $pack -Recurse -File) { [void][IO.Compression.ZipFileExtensions]::CreateEntryFromFile($z, $f.FullName, $f.FullName.Substring($pack.Length + 1).Replace('\', '/')) } } finally { $z.Dispose() }
$refs = 'System.dll', 'System.Core.dll', 'System.Drawing.dll', 'System.Windows.Forms.dll', 'System.IO.Compression.dll' | ForEach-Object { "/reference:$net\$_" }
& "$net\csc.exe" /nologo /optimize+ /warn:4 /platform:x64 /utf8output /codepage:65001 /target:winexe "/out:$out\nerdium-setup.exe" "/win32icon:$root\windows\nerdium.ico" "/win32manifest:$root\windows\app.manifest" "/resource:$zip,nerdium.zip" $refs "$PSScriptRoot\Setup.cs"
if ($LASTEXITCODE) { throw 'The installer could not be built.' }
Write-Host "  Built $out\nerdium-setup.exe ($([Math]::Round((Get-Item "$out\nerdium-setup.exe").Length / 1KB)) KB)"
