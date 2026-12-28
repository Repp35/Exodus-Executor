# Distribute the standard NSIS installer without a second download/execute layer.
$ErrorActionPreference = 'Stop'
$project = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$installers = @(Get-ChildItem (Join-Path $project 'src-tauri/target/release/bundle/nsis') -Filter '*-setup.exe' -File)
if ($installers.Count -ne 1) { throw 'Esperado exatamente um instalador NSIS' }
$out = Join-Path $project 'dist'
New-Item -ItemType Directory -Force $out | Out-Null
$target = Join-Path $out 'Exodus.exe'
Copy-Item -LiteralPath $installers[0].FullName -Destination $target
$hash = (Get-FileHash -LiteralPath $target -Algorithm SHA256).Hash.ToLowerInvariant()
[System.IO.File]::WriteAllText((Join-Path $out 'SHA256SUMS.txt'), "$hash  Exodus.exe`n", (New-Object System.Text.UTF8Encoding($false)))
$signature = Get-AuthenticodeSignature -LiteralPath $target
if ($env:WINDOWS_CERTIFICATE -and $signature.Status -ne 'Valid') {
    throw "A assinatura Authenticode do instalador não é válida: $($signature.Status)"
}
Write-Host "Instalador: $target; Authenticode: $($signature.Status)"
