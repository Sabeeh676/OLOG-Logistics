# Local production pilot — fresh PostgreSQL database, no seed data.
# Creates .env.pilot from template, provisions olog_pilot DB, syncs schema,
# verifies demo-free, and bootstraps the platform system administrator.
$ErrorActionPreference = "Stop"
Set-Location $PSScriptRoot\..

$pilotEnv = ".env.pilot"
$pilotExample = ".env.pilot.example"

if (-not (Test-Path $pilotEnv)) {
  if (-not (Test-Path $pilotExample)) {
    Write-Error "Missing $pilotExample"
  }
  Copy-Item $pilotExample $pilotEnv
  Write-Host "Created $pilotEnv from template."
}

Write-Host "Starting Docker Postgres..."
docker compose up -d postgres | Out-Host

$container = "olog-logistics-saas-postgres-1"
Write-Host "Waiting for Postgres..."
$ready = $false
for ($i = 0; $i -lt 30; $i++) {
  docker exec $container pg_isready -U olog -d olog_logistics 2>$null
  if ($LASTEXITCODE -eq 0) {
    $ready = $true
    break
  }
  Start-Sleep -Seconds 1
}
if (-not $ready) {
  Write-Error "Postgres did not become ready. Check: docker compose logs postgres"
}

Write-Host "Creating pilot database (olog_pilot) if needed..."
docker exec $container psql -U olog -d olog_logistics -tc "SELECT 1 FROM pg_database WHERE datname = 'olog_pilot'" | Out-Null
$exists = docker exec $container psql -U olog -d olog_logistics -tAc "SELECT 1 FROM pg_database WHERE datname = 'olog_pilot'"
if ($exists -ne "1") {
  docker exec $container psql -U olog -d olog_logistics -c "CREATE DATABASE olog_pilot;"
  Write-Host "Created database olog_pilot."
} else {
  Write-Host "Database olog_pilot already exists."
}

Write-Host "Validating pilot environment..."
npx tsx scripts/run-with-env.ts .env.pilot npx tsx scripts/validate-production-env.ts
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

Write-Host "Syncing schema to pilot database..."
npx tsx scripts/run-with-env.ts .env.pilot npm run db:push:dev
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

Write-Host "Verifying pilot database is demo-free..."
npx tsx scripts/pilot-verify.ts
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

Write-Host "Bootstrapping platform system administrator..."
npx tsx scripts/run-with-env.ts .env.pilot npm run db:bootstrap-admin
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

Write-Host ""
Write-Host "Pilot database ready (no seed data)."
Write-Host "  1. npm run pilot:dev"
Write-Host "  2. Open http://localhost:3000/login"
Write-Host "  3. Activate system admin via URL printed above"
Write-Host "  4. Provision customer tenant at /admin/tenants"
Write-Host ""
