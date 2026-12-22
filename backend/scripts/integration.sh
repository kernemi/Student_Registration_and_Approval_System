#!/usr/bin/env bash
# Run the compose stack integration suite, including the stopped-service case.
# Usage: bash scripts/integration.sh
set -euo pipefail

cd "$(dirname "$0")/../.."

# The suite logs in four times (two full runs). Raise the demo rate limit for
# CI only so a retry cannot hit the 5-attempts/15-min demo guard.
export RATE_LIMIT_MAX=100
export UNIFLOW_BASE_URL="${UNIFLOW_BASE_URL:-http://localhost:${GATEWAY_PORT:-8080}}"

echo "==> Starting the compose stack"
docker compose up -d --build

echo "==> Waiting for gateway healthcheck (${UNIFLOW_BASE_URL}/healthz)"
for i in $(seq 1 60); do
  if curl -fsS "${UNIFLOW_BASE_URL}/healthz" >/dev/null 2>&1; then
    break
  fi
  if [ "$i" -eq 60 ]; then
    echo "Timed out waiting for gateway" >&2
    docker compose ps
    docker compose logs --tail=50
    exit 1
  fi
  sleep 2
done

echo "==> Running integration tests against the gateway"
npm run test:integration

echo "==> Stopping notifications to verify gateway 502 / portal degradation"
docker compose stop notifications
sleep 2
UNIFLOW_STOPPED_SERVICE=notifications npm run test:integration -- -t 'gateway 502'
docker compose start notifications

echo "==> Integration suite passed"

