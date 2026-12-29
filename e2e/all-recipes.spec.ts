import fs from "node:fs";
import path from "node:path";
import { test, expect } from "./support/fixtures";
import { assertPageControlsAndLayout } from "./support/form-checks";

function loadAllRecipeSlugs(): string[] {
  const recipesDir = path.resolve(process.cwd(), "frontend/content/recipes");
  const indexPath = path.join(recipesDir, "index.ts");
  const indexSource = fs.readFileSync(indexPath, "utf8");

  const importPaths = Array.from(
    indexSource.matchAll(/from\s+["']\.\/([^"']+)["']/g),
    (match) => match[1]
  ).filter((name) => name !== "types");

  const slugs = new Set<string>();
  for (const name of importPaths) {
    const filePath = path.join(recipesDir, `${name}.ts`);
    if (!fs.existsSync(filePath)) continue;
    const content = fs.readFileSync(filePath, "utf8");
    const slugMatch = content.match(/\bslug:\s*["']([a-z0-9-]+)["']/);
    if (slugMatch) {
      slugs.add(slugMatch[1]);
    }
  }

  return Array.from(slugs);
}

const ALL_RECIPE_SLUGS = loadAllRecipeSlugs();

test.describe("All recipe pages layout and control checks", () => {
  test("recipe slug discovery found recipes", () => {
    expect(ALL_RECIPE_SLUGS.length).toBeGreaterThan(0);
  });

  for (const slug of ALL_RECIPE_SLUGS) {
    test(`/recipes/${slug}/ renders with valid controls and layout`, async ({
      page,
    }) => {
      const response = await page.goto(`/recipes/${slug}/`, {
        waitUntil: "domcontentloaded",
      });
      expect(response?.status(), `Unexpected status for /recipes/${slug}/`).toBe(
        200
      );
      await expect(page.locator("h1").first()).toBeVisible();
      await assertPageControlsAndLayout(page);
    });
  }
});
