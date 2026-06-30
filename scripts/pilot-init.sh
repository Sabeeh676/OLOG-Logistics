#!/usr/bin/env sh
# Local production pilot — fresh PostgreSQL database, no seed data.
set -eu

cd "$(dirname "$0")/.."

PILOT_ENV=".env.pilot"
PILOT_EXAMPLE=".env.pilot.example"

if [ ! -f "$PILOT_ENV" ]; then
  cp "$PILOT_EXAMPLE" "$PILOT_ENV"
  echo "Created $PILOT_ENV from template."
fi

echo "[pilot:init] Starting Docker Postgres..."
docker compose up -d postgres

CONTAINER="olog-logistics-saas-postgres-1"
echo "[pilot:init] Waiting for Postgres..."
for i in $(seq 1 30); do
  if docker exec "$CONTAINER" pg_isready -U olog -d olog_logistics >/dev/null 2>&1; then
    break
  fi
  sleep 1
done

echo "[pilot:init] Creating pilot database (olog_pilot) if needed..."
EXISTS=$(docker exec "$CONTAINER" psql -U olog -d olog_logistics -tAc "SELECT 1 FROM pg_database WHERE datname = 'olog_pilot'" || true)
if [ "$EXISTS" != "1" ]; then
  docker exec "$CONTAINER" psql -U olog -d olog_logistics -c "CREATE DATABASE olog_pilot;"
  echo "Created database olog_pilot."
else
  echo "Database olog_pilot already exists."
fi

npx tsx scripts/run-with-env.ts .env.pilot npx tsx scripts/validate-production-env.ts
npx tsx scripts/run-with-env.ts .env.pilot npm run db:push:dev
npx tsx scripts/pilot-verify.ts
npx tsx scripts/run-with-env.ts .env.pilot npm run db:bootstrap-admin

echo ""
echo "Pilot database ready (no seed data)."
echo "  npm run pilot:dev"
echo "  http://localhost:3000/login"
