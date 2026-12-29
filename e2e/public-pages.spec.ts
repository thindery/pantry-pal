import fs from "node:fs";
import path from "node:path";
import type { Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { test, expect } from "./support/fixtures";
import { signInAsTestUser } from "./support/auth";
import { installMockApi } from "./support/mock-api";
import { assertPageControlsAndLayout } from "./support/form-checks";

function loadSampleTagSlug(): string {
  const tagsPath = path.resolve(process.cwd(), "frontend/content/recipes/tags.ts");
  const source = fs.readFileSync(tagsPath, "utf8");
  const match = source.match(/slug:\s*["']([a-z0-9-]+)["']/);
  if (!match) {
    throw new Error(`Could not find any tag slug in ${tagsPath}`);
  }
  return match[1];
}

const SAMPLE_TAG = loadSampleTagSlug();

async function waitForFiniteAnimations(page: Page) {
  await page.evaluate(() =>
    Promise.race([
      Promise.all(
        document
          .getAnimations()
          .filter((a) => a.effect?.getComputedTiming().iterations !== Infinity)
          .map((a) => a.finished.catch(() => {}))
      ),
      new Promise((resolve) => setTimeout(resolve, 1500)),
    ])
  );
}

const PUBLIC_PAGES = [
  "/",
  "/pricing",
  "/recipes",
  "/recipes/holiday",
  `/recipes/tag/${SAMPLE_TAG}`,
  "/recipes/louisiana-cajun-cream-gravy",
  "/guides/barcode-scanning",
  "/guides/barcode-vs-receipt-vs-manual",
  "/guides/pantry-hub-vs-grocy",
  "/guides/receipt-scanning",
  "/privacy",
  "/terms",
  "/auth/signin",
] as const;

const SCREENSHOT_PAGES: ReadonlyArray<{ route: string; name: string }> = [
  { route: "/", name: "home" },
  { route: "/pricing", name: "pricing" },
  { route: "/recipes", name: "recipes" },
  {
    route: "/recipes/louisiana-cajun-cream-gravy",
    name: "recipe-louisiana-cajun-cream-gravy",
  },
  { route: "/auth/signin", name: "auth-signin" },
  { route: "/guides/barcode-scanning", name: "guide-barcode-scanning" },
  { route: "/privacy", name: "privacy" },
  { route: "/terms", name: "terms" },
];

test.describe("Public pages layout, controls, and accessibility", () => {
  for (const route of PUBLIC_PAGES) {
    test(`${route} loads cleanly, passes layout/control checks, and has no serious/critical axe violations`, async ({
      page,
    }) => {
      const pageErrors: string[] = [];
      page.on("pageerror", (err) => pageErrors.push(err.message));

      await page.emulateMedia({ reducedMotion: "reduce" });
      const response = await page.goto(route, { waitUntil: "domcontentloaded" });
      expect(response?.status(), `Unexpected status for ${route}`).toBe(200);
      await expect(page.locator("h1").first()).toBeVisible();

      await assertPageControlsAndLayout(page);

      await waitForFiniteAnimations(page);
      const axeResults = await new AxeBuilder({ page }).analyze();
      const blocking = axeResults.violations.filter(
        (v) => v.impact === "critical" || v.impact === "serious"
      );
      expect(
        blocking,
        `Axe violations on ${route}:\n${blocking
          .map(
            (v) =>
              `- [${v.impact}] ${v.id}: ${v.help} (${v.nodes.length} node(s))`
          )
          .join("\n")}`
      ).toEqual([]);

      expect(pageErrors, `pageerror(s) on ${route}: ${pageErrors.join("; ")}`).toEqual([]);
    });
  }
});

test.describe("Public pages visual regression", () => {
  for (const { route, name } of SCREENSHOT_PAGES) {
    test(`${route} matches screenshot baseline`, async ({ page }) => {
      await page.emulateMedia({ reducedMotion: "reduce" });
      const response = await page.goto(route, { waitUntil: "networkidle" });
      expect(response?.status(), `Unexpected status for ${route}`).toBe(200);
      await expect(page.locator("h1").first()).toBeVisible();

      await waitForFiniteAnimations(page);
      await expect(page).toHaveScreenshot(`${name}.png`, {
        fullPage: true,
      });
    });
  }

  test("RecipeBrowser search bar matches screenshot baseline", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/recipes", { waitUntil: "networkidle" });
    const searchInput = page.getByPlaceholder("Search recipes or ingredients");
    await expect(searchInput).toBeVisible();
    await waitForFiniteAnimations(page);
    await expect(searchInput).toHaveScreenshot("form-recipe-search-bar.png");
  });

  test("RecipeNewsletterForm matches screenshot baseline", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/recipes", { waitUntil: "networkidle" });
    const form = page.getByTestId("recipe-newsletter-form");
    await expect(form).toBeVisible();
    await form.scrollIntoViewIfNeeded();
    await waitForFiniteAnimations(page);
    await expect(form).toHaveScreenshot("form-recipe-newsletter.png");
  });

  test("/auth/signin form matches screenshot baseline", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/auth/signin", { waitUntil: "networkidle" });
    const signinCard = page
      .getByRole("button", { name: "Continue with Google" })
      .locator("..");
    await expect(signinCard).toBeVisible();
    await waitForFiniteAnimations(page);
    await expect(signinCard).toHaveScreenshot("form-auth-signin.png");
  });
});

test.describe("Public interactive flows", () => {
  test("recipe search and filter updates count and clears cleanly on /recipes", async ({
    page,
  }) => {
    await page.goto("/recipes", { waitUntil: "networkidle" });
    const countText = page.locator('p[aria-live="polite"]').first();
    await expect(countText).toBeVisible();
    const initialCountLabel = (await countText.innerText()).trim();

    const searchInput = page.getByPlaceholder("Search recipes or ingredients");
    await searchInput.fill("cajun cream gravy");
    await expect(searchInput).toHaveValue("cajun cream gravy");
    await expect
      .poll(async () => (await countText.innerText()).trim())
      .not.toBe(initialCountLabel);

    const clearBtn = page.getByRole("button", { name: "Clear filters" });
    await expect(clearBtn).toBeVisible();
    await clearBtn.click();

    await expect(countText).toHaveText(initialCountLabel);
  });

  test("newsletter form submits to mocked API and shows confirmation on /recipes", async ({
    page,
  }) => {
    let postedBody: Record<string, unknown> | null = null;
    await page.route("**/api/public/recipe-newsletter", async (route) => {
      if (route.request().method() === "POST") {
        postedBody = route.request().postDataJSON() as Record<string, unknown>;
        return route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            success: true,
            data: { confirmation_required: false },
          }),
        });
      }
      return route.fallback();
    });

    await page.goto("/recipes", { waitUntil: "networkidle" });
    const form = page.getByTestId("recipe-newsletter-form");
    await form.scrollIntoViewIfNeeded();
    const emailInput = form.locator('input[type="email"]');
    await emailInput.fill("e2e-newsletter@example.test");
    await expect(emailInput).toHaveValue("e2e-newsletter@example.test");
    await form.getByRole("button", { name: "Subscribe" }).click();

    await expect(form.getByRole("status")).toContainText("You're signed up.");
    expect(postedBody).toMatchObject({
      email: "e2e-newsletter@example.test",
    });
  });

  test("Pro checkout on /pricing redirects to stubbed Stripe URL without leaving browser", async ({
    context,
    baseURL,
  }) => {
    const stubCheckoutUrl = "https://checkout.stripe.com/c/pay/cs_test_e2e";
    await signInAsTestUser(context, baseURL!);
    const page = await context.newPage();

    await installMockApi(page, []);

    let checkoutRequested = false;
    await page.route("**/api/subscription/checkout", async (route) => {
      if (route.request().method() === "POST") {
        checkoutRequested = true;
        return route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            success: true,
            data: {
              sessionId: "cs_test_e2e",
              url: stubCheckoutUrl,
            },
          }),
        });
      }
      return route.fallback();
    });

    const stripeRequests: string[] = [];
    await page.route("https://checkout.stripe.com/**", async (route) => {
      stripeRequests.push(route.request().url());
      return route.fulfill({
        status: 200,
        contentType: "text/html",
        body: "<!doctype html><html><title>Stripe Checkout (stub)</title><body>Stub</body></html>",
      });
    });

    await page.goto("/pricing", { waitUntil: "networkidle" });
    const upgradeButton = page.getByRole("button", { name: "Upgrade to Pro" });
    await expect(upgradeButton).toBeEnabled();
    await upgradeButton.click();

    await expect.poll(() => checkoutRequested).toBe(true);
    await expect.poll(() => stripeRequests).toContain(stubCheckoutUrl);
  });
});
