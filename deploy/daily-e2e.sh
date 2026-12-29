#!/usr/bin/env bash
# PP-275: daily local E2E run on the Mac Mini (public + signed-in suite).
# Writes a JSON report and a readable failing-test summary under
# ~/Library/Logs/pantry-pal/ and exits non-zero when the suite fails.
set -uo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
LOG_DIR="$HOME/Library/Logs/pantry-pal"
JSON_REPORT="$LOG_DIR/e2e-daily.json"
SUMMARY="$LOG_DIR/e2e-daily-summary.txt"

mkdir -p "$LOG_DIR"
cd "$REPO_ROOT" || exit 1

rm -f "$JSON_REPORT"

E2E_GATE=1 PLAYWRIGHT_JSON_OUTPUT_NAME="$JSON_REPORT" \
  npx playwright test --grep-invert @prod-smoke --reporter=list,json
SUITE_EXIT=$?

python3 - "$JSON_REPORT" "$SUMMARY" <<'PY'
import json
import sys

json_path, summary_path = sys.argv[1], sys.argv[2]
lines = []

if not __import__("os").path.exists(json_path):
    lines.append("No Playwright JSON report was written (suite likely failed before tests ran).")
else:
    with open(json_path, "r", encoding="utf-8") as handle:
        report = json.load(handle)

    stats = report.get("stats", {})
    totals = {k: stats.get(k, 0) for k in ("expected", "unexpected", "flaky", "skipped")}
    lines.append(
        "Totals: passed=%s failed=%s flaky=%s skipped=%s"
        % (totals["expected"], totals["unexpected"], totals["flaky"], totals["skipped"])
    )
    lines.append("")

    failures = []

    def first_error_line(result):
        error = result.get("error") or {}
        message = error.get("message") or ""
        if not message:
            for item in result.get("errors") or []:
                message = item.get("message") or ""
                if message:
                    break
        for raw in message.splitlines():
            text = raw.strip()
            if text:
                return text
        return "(no error message)"

    def walk(suite, project=""):
        current_project = suite.get("projectName") or project
        for spec in suite.get("specs", []) or []:
            for test in spec.get("tests", []) or []:
                proj = test.get("projectName") or current_project or "(unknown project)"
                results = test.get("results", []) or []
                status = test.get("status")
                if status not in ("unexpected", "failed") and all(
                    r.get("status") in ("passed", "skipped", "expected") for r in results
                ):
                    continue
                failing = [r for r in results if r.get("status") not in ("passed", "skipped", "expected")]
                if status in ("expected", "skipped") and not failing:
                    continue
                error_line = first_error_line(failing[-1]) if failing else "(no result)"
                failures.append(
                    {
                        "project": proj,
                        "file": spec.get("file", ""),
                        "title": spec.get("title", ""),
                        "error": error_line,
                    }
                )
        for child in suite.get("suites", []) or []:
            walk(child, current_project)

    for root in report.get("suites", []) or []:
        walk(root)

    if failures:
        lines.append("Failing tests (%d):" % len(failures))
        for item in failures:
            lines.append(
                "- project=%s | file=%s | title=%s | error=%s"
                % (item["project"], item["file"], item["title"], item["error"])
            )
    else:
        lines.append("No failing tests.")

with open(summary_path, "w", encoding="utf-8") as handle:
    handle.write("\n".join(lines) + "\n")
print("\n".join(lines))
PY

echo "E2E daily summary: $SUMMARY"
exit "$SUITE_EXIT"
