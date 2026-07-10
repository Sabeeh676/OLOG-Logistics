#!/usr/bin/env sh
# Invoke a single OLOG cron endpoint (for system crontab / CI smoke tests).
# Usage:
#   CRON_SECRET=... APP_URL=https://app.example.com ./scripts/cron-invoke.sh missed-clock-in
#   CRON_SECRET=... APP_URL=https://app.example.com ./scripts/cron-invoke.sh license-compliance
#   CRON_SECRET=... APP_URL=https://app.example.com ./scripts/cron-invoke.sh document-expiry
#   CRON_SECRET=... APP_URL=https://app.example.com ./scripts/cron-invoke.sh vehicle-maintenance
#   CRON_SECRET=... APP_URL=https://app.example.com ./scripts/cron-invoke.sh recurring-tasks

set -eu

JOB="${1:-}"
APP_URL="${APP_URL:?APP_URL is required}"
CRON_SECRET="${CRON_SECRET:?CRON_SECRET is required}"

case "$JOB" in
  missed-clock-in)
    PATH="/api/v1/cron/missed-clock-in"
    ;;
  license-compliance)
    PATH="/api/v1/cron/license-compliance"
    ;;
  document-expiry)
    PATH="/api/v1/cron/document-expiry"
    ;;
  vehicle-maintenance)
    PATH="/api/v1/cron/vehicle-maintenance"
    ;;
  recurring-tasks)
    PATH="/api/v1/cron/recurring-tasks"
    ;;
  *)
    echo "Usage: $0 {missed-clock-in|license-compliance|document-expiry|vehicle-maintenance|recurring-tasks}"
    exit 1
    ;;
esac

curl -fsS -X POST \
  -H "Authorization: Bearer ${CRON_SECRET}" \
  -H "x-cron-secret: ${CRON_SECRET}" \
  "${APP_URL}${PATH}"

echo ""
