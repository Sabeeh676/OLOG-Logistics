#!/usr/bin/env sh
# Production first-boot helper (VPS / CI). Requires DATABASE_URL and IS_PRODUCTION=true.
set -eu

echo "[olog:prod-init] Validating production environment..."
npm run prod:validate

echo "[olog:prod-init] Syncing database schema..."
npx prisma db push

echo "[olog:prod-init] Verifying database is free of demo fixtures..."
npm run prod:verify-db

echo "[olog:prod-init] Done. Create the platform system admin once:"
echo "  npm run db:bootstrap-admin"
echo "See docs/production-cutover.md for the full cutover checklist."
