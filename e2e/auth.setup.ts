import fs from "node:fs";
import path from "node:path";
import { test as setup, expect } from "./support/fixtures";
import {
  E2E_STORAGE_STATE,
  isProductionBaseUrl,
  signInAsTestUser,
} from "./support/auth";

/**
 * PP-275: sign in once for the signed-in specs and save storageState to
 * e2e/.auth/user.json (gitignored). Skipped when the run targets production
 * (prod-smoke must not depend on the local harness session).
 */
setup("sign in test user and save storage state", async ({ context, baseURL }) => {
  setup.skip(isProductionBaseUrl(baseURL), "Signed-in harness setup is local-only");

  await signInAsTestUser(context, baseURL!);
  fs.mkdirSync(path.dirname(E2E_STORAGE_STATE), { recursive: true });
  await context.storageState({ path: E2E_STORAGE_STATE });
  expect(fs.existsSync(E2E_STORAGE_STATE)).toBe(true);
});
