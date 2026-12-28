# Build the pinned MIT engine into the Windows package.
$ErrorActionPreference = 'Stop'
$root = (Resolve-Path (Join-Path $PSScriptRoot '../..')).Path
$project = Join-Path $root 'apps/desktop'
$source = Join-Path $root 'engine-source'
if (!(Test-Path (Join-Path $source 'src/FAPI/__init__.py'))) {
  throw 'Checkout do motor ausente em engine-source'
}

Push-Location $project
try {
  python -m pip install --disable-pip-version-check pyinstaller pymem pywin32 pydirectinput requests pyperclip psutil zstandard websocket-client
  if ($LASTEXITCODE -ne 0) { throw 'Falha nas dependências do motor' }
  python (Join-Path $PSScriptRoot 'prepare.py') $source
  if ($LASTEXITCODE -ne 0) { throw 'Falha ao preparar motor' }
  python -m PyInstaller --onefile --console --name sol_worker --paths (Join-Path $source 'src') --add-data "$(Join-Path $source 'src/FAPI/luau');FAPI/luau" (Join-Path $PSScriptRoot 'worker.py')
  if ($LASTEXITCODE -ne 0) { throw 'Falha ao empacotar motor' }

  $resources = 'src-tauri/resources'
  New-Item -ItemType Directory -Force $resources | Out-Null
  Copy-Item 'dist/sol_worker.exe' (Join-Path $resources 'sol_worker.exe')
  Copy-Item (Join-Path $source 'LICENSE') (Join-Path $resources 'SOL-LICENSE.txt')
  Copy-Item (Join-Path $source 'src/FAPI/fvm/LICENSE') (Join-Path $resources 'FIU-LICENSE.txt')
  $config = @{ bundle = @{ resources = @{
    'resources/sol_worker.exe' = 'sol_worker.exe'
    'resources/SOL-LICENSE.txt' = 'SOL-LICENSE.txt'
    'resources/FIU-LICENSE.txt' = 'FIU-LICENSE.txt'
  } } } | ConvertTo-Json -Depth 4
  [System.IO.File]::WriteAllText('src-tauri/tauri.engine.conf.json', $config, (New-Object System.Text.UTF8Encoding($false)))
} finally {
  Pop-Location
}
