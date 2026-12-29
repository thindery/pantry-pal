# Deploy — mypantryhub.com on OVH

See [CUTOVER.md](./CUTOVER.md) for the full production checklist.

```bash
./deploy/deploy-docker.sh <tag>
```

Needs SSH `ovh`, shared `app-network`, and the central nginx stack at `/opt/nginx/`.

## Compose project (shared-host safety)

OVH runs many apps on one Docker host. Always use project name **`pantry-pal`**:

- `name: pantry-pal` in the repo-root `docker-compose.yml`
- `docker compose -p pantry-pal …` on every pantry-pal compose invocation

Never default to a generic project label such as `deploy` (the directory name). Never `--remove-orphans` on `up` or `down` — other stacks must not be swept. Routine deploy must not run `docker compose down -v` or volume prune.

## E2E gate (local Mac Mini)

GitHub Actions does not run Playwright. `./deploy/deploy-docker.sh` runs the full gated suite (`npm run test:e2e:gate`) locally on the Mac Mini before SSH, and aborts on failure (`SKIP_E2E_SMOKE=1` is the emergency bypass). The daily local run is `./deploy/daily-e2e.sh`, which writes `~/Library/Logs/pantry-pal/e2e-daily.json` and a readable failing-test summary to `~/Library/Logs/pantry-pal/e2e-daily-summary.txt`.
