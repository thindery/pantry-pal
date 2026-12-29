import { defineConfig, devices } from "@playwright/test";
import { e2eAuthSecret, e2eUserEmail } from "./e2e/support/auth";

const rawBaseUrl = process.env.E2E_BASE_URL;
const e2ePort = process.env.E2E_PORT || "3109";
const baseURL = rawBaseUrl || `http://127.0.0.1:${e2ePort}`;

// Guard: refuse to run if E2E_BASE_URL points at mypantryhub.com unless E2E_ALLOW_PROD_READONLY=1
if (rawBaseUrl) {
  try {
    const parsed = new URL(rawBaseUrl);
    const hostname = parsed.hostname.toLowerCase();
    const isProd =
      hostname === "mypantryhub.com" ||
      hostname.endsWith(".mypantryhub.com");

    if (isProd && process.env.E2E_ALLOW_PROD_READONLY !== "1") {
      throw new Error(
        `Refusing to run E2E against production (${hostname}) without E2E_ALLOW_PROD_READONLY=1`
      );
    }
  } catch (err: unknown) {
    if (err instanceof Error && err.message.startsWith("Refusing to run E2E")) {
      throw err;
    }
    // If invalid URL string, let Playwright handle invalid baseURL or re-throw
    throw err;
  }
}

const { defaultBrowserType: _ipadBrowser, ...ipadGen7 } =
  devices["iPad (gen 7)"];
const { defaultBrowserType: _iphoneBrowser, ...iphone14 } =
  devices["iPhone 14"];

export default defineConfig({
  // PP-253: all specs must import test from e2e/support/fixtures.ts
  // so googletagmanager.com / google-analytics.com are aborted.
  testDir: "e2e",
  testIgnore: process.env.E2E_GATE === "1" ? ["**/analytics-consent.spec.ts"] : [],
  snapshotPathTemplate:
    "{testDir}/{testFileDir}/{testFileName}-snapshots/{arg}-{projectName}-{platform}{ext}",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  workers: process.env.CI ? 1 : undefined,
  expect: {
    toHaveScreenshot: {
      maxDiffPixelRatio: 0.02,
      animations: "disabled",
    },
  },
  reporter: [
    ["list"],
    ["html", { outputFolder: "playwright-report", open: "never" }],
  ],
  use: {
    baseURL,
    trace: "on-first-retry",
    ...(process.env.E2E_ORIGIN_TUNNEL_PORT
      ? {
          ignoreHTTPSErrors: true,
          launchOptions: {
            args: [
              "--host-resolver-rules=MAP www.mypantryhub.com 127.0.0.1:" + process.env.E2E_ORIGIN_TUNNEL_PORT,
            ],
          },
        }
      : {}),
  },
  projects: [
    {
      name: "setup",
      testMatch: /auth\.setup\.ts/,
    },
    {
      name: "desktop",
      testIgnore: /auth\.setup\.ts/,
      dependencies: ["setup"],
      use: {
        ...devices["Desktop Chrome"],
        viewport: { width: 1440, height: 900 },
      },
    },
    {
      name: "tablet",
      testMatch: /(public-pages|signed-in-pages)\.spec\.ts/,
      dependencies: ["setup"],
      use: {
        ...ipadGen7,
        browserName: "chromium",
      },
    },
    {
      name: "iphone-14",
      testMatch: /(public-pages|all-recipes|prod-smoke|signed-in-pages)\.spec\.ts/,
      dependencies: ["setup"],
      use: {
        ...iphone14,
        browserName: "chromium",
      },
    },
    {
      name: "pixel-7",
      testMatch: /(public-pages|signed-in-pages)\.spec\.ts/,
      dependencies: ["setup"],
      use: {
        ...devices["Pixel 7"],
      },
    },
  ],
  ...(!rawBaseUrl && {
    webServer: {
      command:
        `npm run build:frontend && npm run start -w @pantry-pal/frontend -- -p ${e2ePort}`,
      url: `http://127.0.0.1:${e2ePort}`,
      timeout: 240000,
      // PP-150: throwaway Auth.js secret for minted test sessions (local only).
      env: {
        AUTH_SECRET: e2eAuthSecret(),
        AUTH_TRUST_HOST: "true",
        // PP-148: fake Google client so the sign-in button renders; tests intercept accounts.google.com.
        AUTH_GOOGLE_ID: "e2e-fake-google-client-id",
        AUTH_GOOGLE_SECRET: "e2e-fake-google-client-secret",
        // PP-186: makes the minted test user an admin so /admin can be exercised (local harness only).
        ADMIN_EMAILS: e2eUserEmail(),
      },
      // Never silently reuse a stale server (the deploy gate must test this checkout).
      reuseExistingServer: !process.env.CI && process.env.E2E_REUSE_SERVER === "1",
    },
  }),
});
