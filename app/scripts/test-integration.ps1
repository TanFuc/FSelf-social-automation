$ErrorActionPreference = 'Stop'
$appDir = Split-Path -Parent $PSScriptRoot
$containerName = "social-hub-pg-test-$PID"
$testUrl = 'postgres://social:test-only-password@127.0.0.1:55432/social'

Push-Location $appDir
try {
  $created = & wsl -d Ubuntu -- docker run --rm -d --name $containerName `
    -e POSTGRES_USER=social -e POSTGRES_PASSWORD=test-only-password -e POSTGRES_DB=social `
    -p 127.0.0.1:55432:5432 `
    postgres@sha256:721873c34ceb9f8d8fc265984940dc982404c105f19ad51be9fdc5970a6080ea
  if ($LASTEXITCODE -ne 0) { throw 'Could not start isolated test PostgreSQL' }
  try {
    $ready = $false
    for ($i = 0; $i -lt 30; $i++) {
      & wsl -d Ubuntu -- docker exec $containerName pg_isready -U social -d social *> $null
      if ($LASTEXITCODE -eq 0) { $ready = $true; break }
      Start-Sleep -Seconds 1
    }
    if (-not $ready) { throw 'Test PostgreSQL did not become ready' }
    $env:DATABASE_URL = $testUrl
    $env:TEST_DATABASE_URL = $testUrl
    & corepack pnpm migrate
    if ($LASTEXITCODE -ne 0) { throw 'Migration failed' }
    & corepack pnpm test:integration
    if ($LASTEXITCODE -ne 0) { throw 'Integration tests failed' }
  }
  finally {
    Remove-Item Env:DATABASE_URL, Env:TEST_DATABASE_URL -ErrorAction SilentlyContinue
    & wsl -d Ubuntu -- docker stop $containerName *> $null
  }
}
finally { Pop-Location }
