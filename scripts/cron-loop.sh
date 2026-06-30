#!/bin/sh
set -eu

echo "[olog:cron] Starting scheduler against ${APP_URL}"

invoke() {
  path="$1"
  echo "[olog:cron] POST ${path}"
  curl -fsS -X POST \
    -H "Authorization: Bearer ${CRON_SECRET}" \
    -H "x-cron-secret: ${CRON_SECRET}" \
    "${APP_URL}${path}" \
    || echo "[olog:cron] Warning: ${path} failed"
}

# Initial delay so the app finishes booting
sleep 20

minute_counter=0

while true; do
  # Every 10 minutes — missed clock-in scan
  if [ $((minute_counter % 10)) -eq 0 ]; then
    invoke "/api/v1/cron/missed-clock-in"
  fi

  # Daily at 00:00 UTC — license compliance scan
  current_hour=$(date -u +%H)
  current_minute=$(date -u +%M)
  if [ "$current_hour" = "00" ] && [ "$current_minute" = "00" ]; then
    invoke "/api/v1/cron/license-compliance"
    sleep 60
  fi

  minute_counter=$((minute_counter + 1))
  sleep 60
done
