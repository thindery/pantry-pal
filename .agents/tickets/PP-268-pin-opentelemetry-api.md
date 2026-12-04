# PP-268: Pin opentelemetry-api (main CI + Deploy Pipeline red)

Priority: P0
Status: Done (Dec 4, live build 0ffa86b, PR #208; main CI run 47438669536 green; prod otel-api 1.45.3 before/after, backend healthy, no get_logger errors)

## Problem
Main CI and Deploy Pipeline red since Dec 4, 2:46 PM CT (docs-only commits 1ecbe00, 618f951). Backend contract tests: 162 failures, `TypeError: get_logger() takes 1 positional argument`, from FastAPI's OpenTelemetry instrumentation.

## Root cause (verified from CI logs)
fastapi==0.165.0 requires opentelemetry-api>=1.44 (unpinned). Green run 47360122786 resolved 1.45.3; red run 47423925463 resolved 1.46.0. No other package drifted. Prod (OVH) had 1.45.3.

## Fix
Pin `opentelemetry-api==1.45.3` in requirements.txt (used by CI, deploy workflow and Dockerfile.backend).

## Verify
Clean py3.11 venv on Mini: pinned 739 passed / 63 skipped; with 1.46.0: 162 failed (reproduced).
