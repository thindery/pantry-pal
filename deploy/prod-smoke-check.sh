#!/bin/bash
# PP-274: Post-deploy / scheduled production read-only smoke check.
# The Mac Mini public IP is challenged by Cloudflare, so this checks the
# deployed origin on OVH through an SSH tunnel (still the live app).
# On failure, emails Tylor only via Resend, using deploy/send-smoke-alert.py.
# Secrets stay in /opt/pantry-pal/.env.prod.

set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
LOG_FILE="$(mktemp -t pantry-pal-prod-smoke.XXXXXX.log)"
TUNNEL_PORT="${E2E_ORIGIN_TUNNEL_PORT:-18443}"
TUNNEL_PID=""

cleanup() {
  if [ -n "${TUNNEL_PID}" ] && kill -0 "${TUNNEL_PID}" 2>/dev/null; then
    kill "${TUNNEL_PID}" 2>/dev/null || true
  fi
  rm -f "${LOG_FILE}"
}
trap cleanup EXIT

start_tunnel() {
  local attempt
  for attempt in 1 2 3; do
    if ssh -o BatchMode=yes -o ConnectTimeout=15 -o ExitOnForwardFailure=yes \
      -f -N -L "${TUNNEL_PORT}:127.0.0.1:443" ovh; then
      TUNNEL_PID="$(lsof -nP -iTCP:"${TUNNEL_PORT}" -sTCP:LISTEN -t | head -n 1 || true)"
      if [ -n "${TUNNEL_PID}" ]; then
        return 0
      fi
    fi
    sleep 3
  done
  return 1
}

echo "Opening SSH tunnel to the OVH origin..."
if ! start_tunnel; then
  echo "Could not open SSH tunnel to OVH origin." >&2
  exit 1
fi

echo "Running production read-only smoke check against the deployed origin..."
set +e
(
  cd "${REPO_ROOT}" &&
  E2E_ORIGIN_TUNNEL_PORT="${TUNNEL_PORT}" npm run test:e2e:prod-smoke
) 2>&1 | tee "${LOG_FILE}"
SMOKE_EXIT=${PIPESTATUS[0]}
set -e

if [ "${SMOKE_EXIT}" = "0" ]; then
  echo "Production smoke check passed."
  exit 0
fi

echo "Production smoke check failed (exit ${SMOKE_EXIT}). Sending alert to primary admin..." >&2

TAIL_SUMMARY="$(tail -n 60 "${LOG_FILE}" 2>/dev/null || echo 'No output captured.')"
TIMESTAMP="$(date '+%Y-%m-%d %H:%M:%S %Z')"

ALERT_SENT=0
for attempt in 1 2 3; do
  if ssh -o BatchMode=yes -o ConnectTimeout=15 ovh 'cat > /tmp/pantry-send-smoke-alert.py' < "${REPO_ROOT}/deploy/send-smoke-alert.py" \
    && printf '%s\n' "${TAIL_SUMMARY}" | ssh -o BatchMode=yes -o ConnectTimeout=15 ovh \
      python3 /tmp/pantry-send-smoke-alert.py "${TIMESTAMP}" "${SMOKE_EXIT}"; then
    ALERT_SENT=1
    break
  fi
  sleep 3
done

if [ "${ALERT_SENT}" != "1" ]; then
  echo "Warning: failed to send alert email over ssh ovh." >&2
fi

exit "${SMOKE_EXIT}"
