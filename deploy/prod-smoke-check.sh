#!/bin/bash
# PP-274: Post-deploy / scheduled production read-only smoke check.
# Runs `npm run test:e2e:prod-smoke` against https://www.mypantryhub.com.
# On failure, sends an alert email to Tylor ONLY (first entry in ADMIN_EMAILS)
# via Resend using secrets read directly from /opt/pantry-pal/.env.prod over
# `ssh ovh`, then exits non-zero.

set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
LOG_FILE="$(mktemp -t pantry-pal-prod-smoke.XXXXXX.log)"
trap 'rm -f "$LOG_FILE"' EXIT

echo "Running production read-only smoke check..."
if (cd "$REPO_ROOT" && npm run test:e2e:prod-smoke) 2>&1 | tee "$LOG_FILE"; then
  echo "✅ Production smoke check passed."
  exit 0
fi

SMOKE_EXIT=${PIPESTATUS[0]}
echo "❌ Production smoke check failed (exit $SMOKE_EXIT). Sending alert to primary admin..." >&2

TAIL_SUMMARY="$(tail -n 60 "$LOG_FILE" 2>/dev/null || echo 'No output captured.')"
TIMESTAMP="$(date -u '+%Y-%m-%d %H:%M:%S UTC')"

# Read RESEND_API_KEY, RESEND_FROM_EMAIL, ADMIN_EMAILS directly on OVH so
# secrets are never copied locally or committed to git.
ALERT_SENT=0
for attempt in 1 2; do
  if printf '%s\n' "$TAIL_SUMMARY" | ssh -o BatchMode=yes -o ConnectTimeout=15 ovh \
  "python3 -c '
import json, sys, urllib.request, urllib.error

env = {}
with open(\"/opt/pantry-pal/.env.prod\", \"r\", encoding=\"utf-8\") as f:
    for line in f:
        line = line.strip()
        if not line or line.startswith(\"#\") or \"=\" not in line:
            continue
        k, v = line.split(\"=\", 1)
        env[k.strip()] = v.strip().strip(\"\\x27\\x22\")

api_key = env.get(\"RESEND_API_KEY\", \"\")
from_email = env.get(\"RESEND_FROM_EMAIL\", \"\")
admin_emails = [e.strip() for e in env.get(\"ADMIN_EMAILS\", \"\").split(\",\") if e.strip()]

if not api_key or not from_email or not admin_emails:
    print(\"Missing RESEND_API_KEY, RESEND_FROM_EMAIL, or ADMIN_EMAILS in /opt/pantry-pal/.env.prod\", file=sys.stderr)
    sys.exit(1)

recipient = admin_emails[0]
details = sys.stdin.read()[-4000:]
payload = json.dumps({
    \"from\": from_email,
    \"to\": [recipient],
    \"subject\": \"[Pantry Hub] Prod smoke check failed (${TIMESTAMP})\",
    \"text\": f\"Production read-only smoke check failed at ${TIMESTAMP} (exit ${SMOKE_EXIT}).\\n\\nURL: https://www.mypantryhub.com\\n\\nLast output:\\n{details}\",
}).encode(\"utf-8\")

req = urllib.request.Request(
    \"https://api.resend.com/emails\",
    data=payload,
    headers={
        \"Authorization\": f\"Bearer {api_key}\",
        \"Content-Type\": \"application/json\",
    },
    method=\"POST\",
)
try:
    with urllib.request.urlopen(req, timeout=15) as resp:
        print(f\"Alert sent (HTTP {resp.status}).\")
except urllib.error.HTTPError as e:
    print(f\"Resend API error: HTTP {e.code} {e.read().decode(errors=\\\"replace\\\")}\", file=sys.stderr)
    sys.exit(1)
'"; then
    ALERT_SENT=1
    break
  fi
  sleep 3
done
if [ "$ALERT_SENT" != "1" ]; then
  echo "⚠️  Warning: failed to send alert email over ssh ovh." >&2
fi
exit "$SMOKE_EXIT"
