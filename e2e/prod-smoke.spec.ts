import { test, expect } from "./support/fixtures";
import { assertPageControlsAndLayout } from "./support/form-checks";

const PROD_SMOKE_ROUTES = [
  "/",
  "/pricing",
  "/recipes",
  "/recipes/louisiana-cajun-cream-gravy",
  "/auth/signin",
] as const;

test.describe("Production read-only smoke @prod-smoke", () => {
  for (const route of PROD_SMOKE_ROUTES) {
    test(`${route} loads cleanly and passes control checks @prod-smoke`, async ({
      page,
    }) => {
      const pageErrors: string[] = [];
      page.on("pageerror", (err) => pageErrors.push(err.message));

      const response = await page.goto(route, { waitUntil: "domcontentloaded" });
      expect(response?.status(), `Unexpected status for ${route}`).toBe(200);
      await expect(page.locator("h1").first()).toBeVisible();

      await assertPageControlsAndLayout(page);
      expect(pageErrors, `pageerror(s) on ${route}: ${pageErrors.join("; ")}`).toEqual([]);
    });
  }

  test("client-side recipe search filter works without submitting forms @prod-smoke", async ({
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

    await page.getByRole("button", { name: "Clear filters" }).click();
    await expect(countText).toHaveText(initialCountLabel);
  });
});
