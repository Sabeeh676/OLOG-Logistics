# Stop anything on port 3000/3001, ensure Postgres is up, sync DB, start dev server.
$ErrorActionPreference = "Stop"
Set-Location $PSScriptRoot\..

$ports = 3000, 3001
foreach ($port in $ports) {
  $connections = Get-NetTCPConnection -LocalPort $port -ErrorAction SilentlyContinue
  foreach ($conn in $connections) {
    $pid = $conn.OwningProcess
    if ($pid) {
      Write-Host "Stopping process $pid on port $port"
      Stop-Process -Id $pid -Force -ErrorAction SilentlyContinue
    }
  }
}

Write-Host "Starting Docker Postgres (host port 5433)..."
docker compose up -d postgres | Out-Host

Write-Host "Waiting for Postgres..."
$ready = $false
for ($i = 0; $i -lt 30; $i++) {
  docker exec olog-logistics-saas-postgres-1 pg_isready -U olog -d olog_logistics 2>$null
  if ($LASTEXITCODE -eq 0) {
    $ready = $true
    break
  }
  Start-Sleep -Seconds 1
}

if (-not $ready) {
  Write-Error "Postgres did not become ready. Check: docker compose logs postgres"
}

Write-Host "Syncing Prisma schema..."
npm run db:push:dev

Write-Host "Starting Next.js dev server..."
npm run dev:app
