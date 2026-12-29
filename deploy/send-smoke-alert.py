#!/usr/bin/env python3
"""PP-274: send a production smoke failure alert to Tylor only.

Runs on OVH. Reads Resend credentials from /opt/pantry-pal/.env.prod
and never prints secret values. Stdin is the tail of the smoke log.
argv[1] is the timestamp, argv[2] is the smoke exit code.
"""
import json
import os
import sys
import urllib.error
import urllib.request

ENV_PATH = "/opt/pantry-pal/.env.prod"


def load_env(path):
    env = {}
    with open(path, "r", encoding="utf-8") as handle:
        for line in handle:
            line = line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            key, value = line.split("=", 1)
            env[key.strip()] = value.strip().strip("'\"")
    return env


def main():
    timestamp = sys.argv[1] if len(sys.argv) > 1 else "unknown time"
    smoke_exit = sys.argv[2] if len(sys.argv) > 2 else "unknown"
    details = sys.stdin.read()[-4000:]
    env = load_env(ENV_PATH)
    api_key = env.get("RESEND_API_KEY", "")
    from_email = env.get("RESEND_FROM_EMAIL", "")
    admin_emails = [e.strip() for e in env.get("ADMIN_EMAILS", "").split(",") if e.strip()]
    if not api_key or not from_email or not admin_emails:
        print("Missing RESEND_API_KEY, RESEND_FROM_EMAIL, or ADMIN_EMAILS", file=sys.stderr)
        return 1
    recipient = admin_emails[0]
    subject = os.environ.get("SMOKE_ALERT_SUBJECT") or (
        "[Pantry Hub] Prod smoke check failed (" + timestamp + ")"
    )
    payload = json.dumps({
        "from": from_email,
        "to": [recipient],
        "subject": subject,
        "text": (
            "Production read-only smoke check failed at "
            + timestamp
            + " (exit "
            + smoke_exit
            + ").\n\nURL: https://www.mypantryhub.com\n\nLast output:\n"
            + details
        ),
    }).encode("utf-8")
    req = urllib.request.Request(
        "https://api.resend.com/emails",
        data=payload,
        headers={
            "Authorization": "Bearer " + api_key,
            "Content-Type": "application/json",
            # Cloudflare in front of api.resend.com rejects the default Python-urllib UA (403, error 1010).
            "User-Agent": "pantry-hub-smoke-alert/1.0",
        },
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=15) as resp:
            body = resp.read().decode("utf-8", errors="replace")
            message_id = ""
            if body:
                try:
                    message_id = str(json.loads(body).get("id") or "")
                except ValueError:
                    message_id = ""
            print("Alert sent (HTTP %s). Resend message id: %s" % (resp.status, message_id or "(none)"))
    except urllib.error.HTTPError as err:
        print("Resend API error: HTTP %s" % err.code, file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
