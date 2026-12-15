#!/usr/bin/env bash
# Run the compose stack integration suite, including the stopped-service case.
# Usage: bash scripts/integration.sh
set -euo pipefail

cd "$(dirname "$0")/.."

# The suite logs in four times (two full runs). Raise the demo rate limit for
# CI only so a retry cannot hit the 5-attempts/15-min demo guard.
export RATE_LIMIT_MAX=100
export UNIFLOW_BASE_URL="${UNIFLOW_BASE_URL:-http://localhost:${GATEWAY_PORT:-8080}}"

echo "==> Starting the compose stack"
docker compose up -d --build --wait

echo "==> Running integration tests against the gateway"
npm run test:integration

echo "==> Stopping notifications to verify gateway 502 / portal degradation"
docker compose stop notifications
UNIFLOW_STOPPED_SERVICE=notifications npm run test:integration -- -t 'gateway 502'
docker compose start notifications

echo "==> Integration suite passed"

