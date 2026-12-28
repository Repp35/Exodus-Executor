param([switch]$TestMode)
$ErrorActionPreference = 'Stop'
$root = (Resolve-Path (Join-Path $PSScriptRoot '../..')).Path
$desktop = Join-Path $root 'apps/desktop'
$bundle = Join-Path $desktop 'src-tauri/target/release/bundle/nsis'
$installers = @(Get-ChildItem $bundle -Filter '*-setup.exe' -File)
if ($installers.Count -ne 1) { throw "Esperado um instalador NSIS em $bundle" }
$installer = $installers[0].FullName
$sha = (Get-FileHash $installer -Algorithm SHA256).Hash.ToLowerInvariant()
$version = (Get-Content (Join-Path $desktop 'src-tauri/tauri.conf.json') -Raw | ConvertFrom-Json).version
if ($version -notmatch '^(\d+)\.(\d+)\.(\d+)$') { throw 'Versão inválida' }
$stage = Join-Path $PSScriptRoot '.build'
$out = Join-Path $PSScriptRoot 'dist'
New-Item -ItemType Directory -Force $stage, $out | Out-Null
$asset = $installers[0].Name.Replace(' ', '.')
$url = "https://github.com/Repp35/Exodus-Executor/releases/download/v$version/$asset"
$header = "#define EXODUS_VERSION_MAJOR $($Matches[1])`n#define EXODUS_VERSION_MINOR $($Matches[2])`n#define EXODUS_VERSION_PATCH $($Matches[3])`n#define EXODUS_INSTALLER_SHA256 L`"$sha`"`n#define EXODUS_INSTALLER_URL L`"$url`"`n"
[System.IO.File]::WriteAllText((Join-Path $stage 'version.h'), $header)
$iconPath = (Join-Path $desktop 'src-tauri/icons/icon.ico').Replace('\', '\\')
[System.IO.File]::WriteAllText((Join-Path $stage 'exodus.rc'), "1 ICON `"$iconPath`"`n")
$vswhere = Join-Path ${env:ProgramFiles(x86)} 'Microsoft Visual Studio/Installer/vswhere.exe'
$vs = & $vswhere -latest -products '*' -requires Microsoft.VisualStudio.Component.VC.Tools.x86.x64 -property installationPath
if (!$vs) { throw 'Visual Studio C++ não encontrado' }
$vcvars = Join-Path $vs 'VC/Auxiliary/Build/vcvars64.bat'
$testDefine = if ($TestMode) { '/DEXODUS_TEST_BUILD' } else { '' }
$commands = @(
  "@echo off",
  "call `"$vcvars`" >nul || exit /b 1",
  "rc.exe /nologo /fo`"$(Join-Path $stage 'exodus.res')`" `"$(Join-Path $stage 'exodus.rc')`" || exit /b 1",
  "cl.exe /nologo /O2 /MT /EHsc /utf-8 /std:c++17 $testDefine /I`"$stage`" `"$(Join-Path $PSScriptRoot 'exodus.cpp')`" `"$(Join-Path $stage 'exodus.res')`" /Fo`"$(Join-Path $stage 'exodus.obj')`" /Fe:`"$(Join-Path $out 'Exodus.exe')`" /link /SUBSYSTEM:WINDOWS shell32.lib user32.lib version.lib urlmon.lib bcrypt.lib || exit /b 1"
)
[System.IO.File]::WriteAllLines((Join-Path $stage 'compile.cmd'), $commands)
& cmd.exe /d /c (Join-Path $stage 'compile.cmd')
if ($LASTEXITCODE -ne 0) { throw 'Falha ao compilar Exodus.exe' }
Write-Host "Bootstrapper pronto: $(Join-Path $out 'Exodus.exe')"
