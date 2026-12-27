param(
    [Parameter(Mandatory = $true)] [string] $ZipPath
)

$ErrorActionPreference = 'Stop'
$repo = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
$zip = (Resolve-Path $ZipPath).Path
$vswhere = "${env:ProgramFiles(x86)}\Microsoft Visual Studio\Installer\vswhere.exe"
if (!(Test-Path $vswhere)) { throw 'Visual Studio Build Tools C++ não encontrado.' }
$vs = & $vswhere -latest -products '*' -requires Microsoft.VisualStudio.Component.VC.Tools.x86.x64 -property installationPath
if (!$vs) { throw 'Instale o workload Desktop development with C++ do Visual Studio.' }
$msbuild = Join-Path $vs 'MSBuild\Current\Bin\MSBuild.exe'
$stage = Join-Path $env:TEMP ('exodus-alpen-' + [guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $stage | Out-Null
Expand-Archive -LiteralPath $zip -DestinationPath $stage
$source = Join-Path $stage 'RobloxExecutor-main'
if (!(Test-Path (Join-Path $source 'Alpen.vcxproj'))) { throw 'Alpen.vcxproj não está no ZIP.' }
Push-Location $source
try {
    & git apply (Join-Path $PSScriptRoot 'per-client-file.patch')
    if ($LASTEXITCODE -ne 0) { throw 'Falha ao aplicar o patch por PID.' }
    & git apply (Join-Path $PSScriptRoot 'msvc-build.patch')
    if ($LASTEXITCODE -ne 0) { throw 'Falha ao aplicar o patch MSVC.' }
    $out = Join-Path $stage 'build'
    New-Item -ItemType Directory -Path $out | Out-Null
    & $msbuild 'Alpen.vcxproj' '/m' '/p:Configuration=Release' '/p:Platform=x64' '/p:PlatformToolset=v143' "/p:OutDir=$out\"
    if ($LASTEXITCODE -ne 0) { throw 'Falha ao compilar o payload Alpen.' }
} finally { Pop-Location }
$module = Join-Path $out 'module.dll'
if (!(Test-Path $module)) { throw 'A compilação não gerou module.dll.' }
$resources = Join-Path $repo 'apps\desktop\src-tauri\resources'
New-Item -ItemType Directory -Path $resources -Force | Out-Null
Copy-Item $module (Join-Path $resources 'module.dll')
& $msbuild (Join-Path $repo 'integrations\injector\ExodusInjector.vcxproj') '/p:Configuration=Release' '/p:Platform=x64' "/p:OutDir=$resources\"
if ($LASTEXITCODE -ne 0) { throw 'Falha ao compilar o injetor Exodus.' }
$config = @{ bundle = @{ resources = @{
    'resources/module.dll' = 'module.dll'
    'resources/exodus_injector.exe' = 'exodus_injector.exe'
} } } | ConvertTo-Json -Depth 4
$configPath = Join-Path $repo 'apps\desktop\src-tauri\tauri.private.conf.json'
[System.IO.File]::WriteAllText($configPath, $config, (New-Object System.Text.UTF8Encoding($false)))
Push-Location (Join-Path $repo 'apps\desktop')
try {
    & npm.cmd ci
    if ($LASTEXITCODE -ne 0) { throw 'Falha no npm ci.' }
    & npx.cmd tauri build --bundles nsis --config src-tauri/tauri.private.conf.json
    if ($LASTEXITCODE -ne 0) { throw 'Falha no empacotamento NSIS.' }
} finally { Pop-Location }
Write-Host "Instalador privado: $repo\apps\desktop\src-tauri\target\release\bundle\nsis"
