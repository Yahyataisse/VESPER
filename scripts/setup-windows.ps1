$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root
if (-not (Test-Path '.env')) {
    Copy-Item '.env.example' '.env'
    Write-Host 'Created .env from the example.' -ForegroundColor Green
}
$content = Get-Content '.env' -Raw
$match = [regex]::Match($content, '(?m)^JWT_SECRET=(.*)$')
if (-not $match.Success -or $match.Groups[1].Value.Trim().Length -lt 32 -or $match.Groups[1].Value.Trim() -eq 'replace-with-at-least-32-random-characters') {
    $bytes = [byte[]]::new(32)
    $rng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
    $rng.GetBytes($bytes)
    $secret = [BitConverter]::ToString($bytes).Replace('-', '').ToLowerInvariant()
    if ($match.Success) {
        $content = [regex]::Replace($content, '(?m)^JWT_SECRET=.*$', "JWT_SECRET=$secret")
    } else {
        $content = $content.TrimEnd() + [Environment]::NewLine + "JWT_SECRET=$secret" + [Environment]::NewLine
    }
    Set-Content '.env' $content -NoNewline
    Write-Host 'Configured .env with a fresh JWT secret.' -ForegroundColor Green
} else {
    Write-Host 'Existing JWT secret preserved.' -ForegroundColor Yellow
}
foreach ($key in @('VESPER_ADMIN_NAME', 'VESPER_ADMIN_EMAIL', 'VESPER_ADMIN_PASSWORD')) {
    if (-not [regex]::IsMatch($content, "(?m)^$key=")) {
        $content = $content.TrimEnd() + [Environment]::NewLine + "$key=" + [Environment]::NewLine
        Set-Content '.env' $content -NoNewline
    }
}
npm install
if ($LASTEXITCODE -ne 0) { throw 'Dependency installation failed.' }
Write-Host 'Setup complete. Start development with: npm run dev' -ForegroundColor Green
