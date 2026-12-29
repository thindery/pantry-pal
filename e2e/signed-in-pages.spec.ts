import zlib from "node:zlib";
import AxeBuilder from "@axe-core/playwright";
import { test, expect, type Page } from "./support/fixtures";
import { E2E_STORAGE_STATE } from "./support/auth";
import { installMockApi } from "./support/mock-api";
import { assertPageControlsAndLayout } from "./support/form-checks";

/**
 * PP-275: signed-in page coverage at all four viewports.
 *
 * Uses the shared storageState written by the `setup` project (auth.setup.ts)
 * plus the in-memory API stand-in, so no real account or customer data is
 * touched. Every page must render signed-in, pass the control/layout checks,
 * pass axe (no serious/critical), and match its full-page screenshot baseline.
 */

test.use({ storageState: E2E_STORAGE_STATE });

const SEED_ITEMS = [
  {
    id: "e2e-item-rice",
    name: "E2E Rice",
    quantity: 0,
    unit: "bags",
    category: "pantry",
    lastUpdated: "2026-11-24T12:00:00.000Z",
  },
  {
    id: "e2e-item-milk",
    name: "E2E Milk",
    quantity: 2,
    unit: "cartons",
    category: "dairy",
    lastUpdated: "2026-11-24T12:00:00.000Z",
  },
];

function crc32(buf: Buffer): number {
  let crc = 0xffffffff;
  for (const byte of buf) {
    crc ^= byte;
    for (let i = 0; i < 8; i += 1) {
      crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function pngChunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, "ascii");
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crc]);
}

/** Small solid-colour PNG generated in memory for the receipt upload path. */
function generatedPng(width = 80, height = 120): Buffer {
  const signature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // RGB
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;
  const row = Buffer.alloc(1 + width * 3);
  for (let x = 0; x < width; x += 1) {
    row[1 + x * 3] = 240;
    row[2 + x * 3] = 240;
    row[3 + x * 3] = 240;
  }
  const raw = Buffer.concat(Array.from({ length: height }, () => row));
  const idat = zlib.deflateSync(raw);
  return Buffer.concat([
    signature,
    pngChunk("IHDR", ihdr),
    pngChunk("IDAT", idat),
    pngChunk("IEND", Buffer.alloc(0)),
  ]);
}

async function installBarcodeLookupMock(page: Page) {
  await page.route(/openfoodfacts\.org|upcitemdb\.com/, (route) => route.abort());
  await page.route("**/api/barcode/**", (route) => {
    const request = route.request();
    const code = new URL(request.url()).pathname.replace(/\/$/, "").split("/").pop() ?? "";
    const hit =
      code === "012345678905"
        ? { barcode: code, productName: "E2E Cached Oats", brand: "Cache Co", category: "pantry", source: "cache" }
        : null;
    const body = hit
      ? { success: true, cached: true, product: hit }
      : { success: false, cached: false, error: "Product not found" };
    return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(body) });
  });
}

async function assertPageHealthy(page: Page, name: string) {
  await assertPageControlsAndLayout(page);

  const results = await new AxeBuilder({ page }).analyze();
  const blocking = results.violations.filter(
    (v) => v.impact === "serious" || v.impact === "critical",
  );
  const summary = blocking
    .map(
      (v) =>
        `${v.id} (${v.impact}): ${v.help}\n` +
        v.nodes
          .map((n) => `  ${n.target.join(" ")} :: ${n.html.slice(0, 140)} :: ${n.failureSummary ?? ""}`)
          .join("\n"),
    )
    .join("\n");
  expect(blocking, summary).toEqual([]);

  await expect(page).toHaveScreenshot(`${name}.png`, {
    fullPage: true,
    animations: "disabled",
  });
}

interface PageCase {
  name: string;
  route: string;
  expectedPath: string;
  prepare?: (page: Page) => Promise<void>;
}

const PAGES: PageCase[] = [
  { name: "dashboard", route: "/dashboard/", expectedPath: "/dashboard/" },
  { name: "dashboard-inventory", route: "/dashboard/inventory/", expectedPath: "/dashboard/" },
  { name: "add-item", route: "/dashboard/add-item/", expectedPath: "/dashboard/add-item/" },
  {
    name: "scan-barcode",
    route: "/dashboard/scan-barcode/",
    expectedPath: "/dashboard/scan-barcode/",
    prepare: async (page) => {
      await page.getByRole("button", { name: /Type Barcode/ }).click();
      await page.getByPlaceholder("e.g., 012345678905").fill("012345678905");
      await page.getByRole("button", { name: "Look Up Product" }).click();
      await expect(page.getByRole("heading", { name: "E2E Cached Oats" })).toBeVisible();
    },
  },
  {
    name: "scan-receipt",
    route: "/dashboard/scan-receipt/",
    expectedPath: "/dashboard/scan-receipt/",
    prepare: async (page) => {
      const input = page.locator("#receipt-file-input");
      if ((await input.count()) > 0) {
        await input.setInputFiles({
          name: "receipt.png",
          mimeType: "image/png",
          buffer: generatedPng(),
        });
        await expect(page.getByAltText("Receipt preview")).toBeVisible();
      }
    },
  },
  {
    name: "shopping-list",
    route: "/dashboard/shopping-list/",
    expectedPath: "/dashboard/shopping-list/",
    prepare: async (page) => {
      await page.getByRole("button", { name: /Regenerate/ }).click();
      await expect(page.getByTestId("shopping-list")).toBeVisible();
      await page.getByRole("button", { name: /Add item/ }).click();
      await expect(page.locator('form input[name="name"]')).toBeVisible();
    },
  },
  { name: "account", route: "/dashboard/account/", expectedPath: "/dashboard/account/" },
  { name: "recipes", route: "/dashboard/recipes/", expectedPath: "/dashboard/recipes/" },
  { name: "ledger", route: "/dashboard/ledger/", expectedPath: "/dashboard/ledger/" },
  {
    name: "session-history",
    route: "/dashboard/session-history/",
    expectedPath: "/dashboard/session-history/",
  },
  { name: "dashboard-scan-usage", route: "/dashboard/scan-usage/", expectedPath: "/dashboard/" },
  { name: "weekly-ads", route: "/dashboard/weekly-ads/", expectedPath: "/dashboard/weekly-ads/" },
  {
    name: "shopping-session",
    route: "/dashboard/shopping-session/",
    expectedPath: "/dashboard/shopping-session/",
  },
];

test.describe("Signed-in pages", () => {
  for (const pageCase of PAGES) {
    test(`${pageCase.name} renders signed in and passes checks`, async ({ page }) => {
      const pageErrors: string[] = [];
      page.on("pageerror", (err) => pageErrors.push(err.message));

      if (pageCase.name === "scan-barcode") {
        await page.addInitScript(() => localStorage.setItem("pantry-quick-scan", "false"));
      }

      await installMockApi(page, SEED_ITEMS);
      if (pageCase.name === "scan-barcode") {
        await installBarcodeLookupMock(page);
      }

      await page.goto(pageCase.route);
      await expect(page).not.toHaveURL(/\/auth\/signin/);
      await expect.poll(() => new URL(page.url()).pathname).toBe(pageCase.expectedPath);

      if (pageCase.prepare) {
        await pageCase.prepare(page);
      } else {
        await expect(page.locator("h1, h2").first()).toBeVisible();
      }

      // Let initial data/tier requests settle before measuring and screenshotting.
      await page.waitForLoadState("networkidle");
      await assertPageHealthy(page, pageCase.name);
      expect(pageErrors).toEqual([]);
    });
  }
});
