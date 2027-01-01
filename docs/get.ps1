# Gets Nerdium's code from GitHub and builds it on this PC, with a tool Windows already has. No administrator password.
#
#   powershell -c "curl.exe -fsSL https://raw.githubusercontent.com/dpatel7-dev/nerdium/main/docs/get.ps1 | Out-String | iex"
#
# It downloads one zip into a temporary folder, runs the install.ps1 inside it, and clears up after itself.
& {
  $ErrorActionPreference = 'Stop'; $ProgressPreference = 'SilentlyContinue'
  $temp = Join-Path ([IO.Path]::GetTempPath()) ('nerdium-get-' + [Guid]::NewGuid().ToString('N'))
  try {
    [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12
    New-Item -ItemType Directory $temp | Out-Null
    Write-Host '  > Getting the code'
    Invoke-WebRequest 'https://github.com/dpatel7-dev/nerdium/archive/refs/heads/main.zip' -OutFile "$temp\nerdium.zip" -UseBasicParsing
    Expand-Archive "$temp\nerdium.zip" $temp
    & powershell.exe -NoProfile -ExecutionPolicy Bypass -File (Join-Path (Get-ChildItem $temp -Directory | Select-Object -First 1).FullName 'install.ps1')
    if ($LASTEXITCODE) { Write-Host '  That did not work. The lines above say why.' -ForegroundColor Yellow }
  }
  catch { Write-Host "  That did not work: $($_.Exception.Message)" -ForegroundColor Yellow }
  finally { if (Test-Path $temp) { Remove-Item $temp -Recurse -Force -ErrorAction SilentlyContinue } }
}
