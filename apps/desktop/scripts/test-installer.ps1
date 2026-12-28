param([Parameter(Mandatory = $true)][string]$Installer)
$ErrorActionPreference = 'Stop'
$installerPath = (Resolve-Path -LiteralPath $Installer).Path
$app = Join-Path $env:LOCALAPPDATA 'Exodus Executor'
# Silent mode is only used by this CI test; normal downloads open the installer.
$process = Start-Process -FilePath $installerPath -ArgumentList '/S' -PassThru
if (!$process.WaitForExit(180000)) {
    Stop-Process -Id $process.Id -Force
    throw 'Instalador não terminou em 180 segundos'
}
if ($process.ExitCode -ne 0) { throw "Instalador falhou: $($process.ExitCode)" }
foreach ($name in @('sol_worker.exe', 'exodus-desktop.exe')) {
    if (!(Test-Path -LiteralPath (Join-Path $app $name) -PathType Leaf)) { throw "Arquivo ausente: $name" }
}
$installed = (Get-ChildItem $app -Recurse -File | Measure-Object -Property Length -Sum).Sum
"Instalador: $((Get-Item $installerPath).Length) bytes; instalado: $installed bytes" >> $env:GITHUB_STEP_SUMMARY
