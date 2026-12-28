# Optional Authenticode identity. Updater signing keys are a separate mechanism.
$ErrorActionPreference = 'Stop'
$project = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$config = @{ bundle = @{ windows = @{} } }
if ($env:WINDOWS_CERTIFICATE) {
    if (!$env:WINDOWS_CERTIFICATE_PASSWORD) { throw 'Senha do certificado Windows ausente' }
    $temporary = Join-Path $env:RUNNER_TEMP ('exodus-' + [guid]::NewGuid().ToString('N') + '.pfx')
    try {
        [System.IO.File]::WriteAllBytes($temporary, [Convert]::FromBase64String($env:WINDOWS_CERTIFICATE))
        $password = ConvertTo-SecureString -String $env:WINDOWS_CERTIFICATE_PASSWORD -AsPlainText -Force
        $certificates = @(Import-PfxCertificate -FilePath $temporary -CertStoreLocation Cert:\CurrentUser\My -Password $password)
        $certificate = $certificates | Where-Object HasPrivateKey | Select-Object -First 1
        if (!$certificate -or $certificate.NotAfter -le (Get-Date)) { throw 'Certificado inválido ou expirado' }
        $timestamp = if ($env:WINDOWS_TIMESTAMP_URL) { $env:WINDOWS_TIMESTAMP_URL } else { 'http://timestamp.digicert.com' }
        $config.bundle.windows = @{
            certificateThumbprint = $certificate.Thumbprint
            digestAlgorithm = 'sha256'
            timestampUrl = $timestamp
        }
    } finally {
        if (Test-Path -LiteralPath $temporary) { Remove-Item -LiteralPath $temporary -Force }
    }
} else {
    Write-Warning 'Sem certificado Authenticode: esta build não tem publicador Windows verificado.'
}
$configPath = Join-Path $project 'src-tauri/tauri.signing.conf.json'
[System.IO.File]::WriteAllText($configPath, ($config | ConvertTo-Json -Depth 5), (New-Object System.Text.UTF8Encoding($false)))
