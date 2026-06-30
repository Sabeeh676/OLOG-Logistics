# One-time: sync Neon schema + bootstrap system admin for Netlify pilot.
# Requires .env.netlify (copy from .env.netlify.example).

$ErrorActionPreference = "Stop"
$root = Split-Path $PSScriptRoot -Parent
$envFile = Join-Path $root ".env.netlify"

if (-not (Test-Path $envFile)) {
    Write-Host "Missing .env.netlify — copy .env.netlify.example and fill Neon + Netlify values." -ForegroundColor Red
    exit 1
}

Write-Host "[netlify:init] Pushing schema to Neon..."
npx tsx scripts/run-with-env.ts .env.netlify npx prisma db push
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

Write-Host "[netlify:init] Bootstrapping system administrator..."
npx tsx scripts/run-with-env.ts .env.netlify npm run db:bootstrap-admin
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

Write-Host "[netlify:init] Done. Open the activation URL printed above, then log in at your APP_URL." -ForegroundColor Green
