import { MEAL_LABELS, totalMinutes, type Recipe, type RecipeFaq } from "@/content/recipes";
import { recipeCuisine } from "@/content/recipes/cuisine";
import { socialImagePaths } from "@/content/recipes/social-images";
import { scaleIngredients } from "@/lib/recipe-scaling";
import { BRAND_NAME, SITE_URL } from "@/lib/site-content";

/** ISO 8601 duration, e.g. 75 -> "PT1H15M". */
export function isoDuration(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `PT${h > 0 ? `${h}H` : ""}${m > 0 || h === 0 ? `${m}M` : ""}`;
}

export function recipeUrl(slug: string): string {
  return `${SITE_URL}/recipes/${slug}/`;
}

const PUBLISHER = {
  "@type": "Organization",
  name: BRAND_NAME,
  url: SITE_URL,
  logo: { "@type": "ImageObject", url: `${SITE_URL}/logo.png` },
} as const;

/** Absolute URLs of the 1:1, 4:3 and 16:9 derivatives (1200px wide) for a recipe. */
export function recipeImageUrls(slug: string): string[] {
  return socialImagePaths(slug).map((p) => `${SITE_URL}${p}`);
}

/**
 * Recipe structured data built only from fields we really have.
 * No aggregateRating, review, or nutrition: we never invent those (the Recipe
 * type has no nutrition data, so there is nothing real to emit). `image` is
 * only emitted once the real image file exists, as 1:1, 4:3 and 16:9 URLs.
 */
export function buildRecipeJsonLd(recipe: Recipe, opts: { hasImage: boolean }): Record<string, unknown> {
  const ld: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "Recipe",
    name: recipe.title,
    description: recipe.intro,
    datePublished: recipe.datePublished,
    dateModified: recipe.updated,
    url: recipeUrl(recipe.slug),
    mainEntityOfPage: recipeUrl(recipe.slug),
    author: { "@type": "Organization", name: BRAND_NAME, url: SITE_URL },
    publisher: PUBLISHER,
    prepTime: isoDuration(recipe.prepMin),
    totalTime: isoDuration(totalMinutes(recipe)),
    recipeYield: [`${recipe.servings}`, `${recipe.servings} servings`],
    recipeCategory: MEAL_LABELS[recipe.meal],
    keywords: Array.from(new Set([...recipe.tags, ...recipe.pantryStaples, "pantry recipe"])).join(", "),
    recipeIngredient: scaleIngredients(recipe.ingredients, 1).map((i) => i.text),
    recipeInstructions: recipe.steps.map((text) => ({ "@type": "HowToStep", text })),
  };
  if (recipe.cookMin > 0) ld.cookTime = isoDuration(recipe.cookMin);
  const cuisine = recipeCuisine(recipe.slug);
  if (cuisine) ld.recipeCuisine = cuisine;
  if (opts.hasImage) ld.image = recipeImageUrls(recipe.slug);
  const diets: string[] = [];
  if (recipe.tags.includes("vegan")) diets.push("https://schema.org/VeganDiet");
  if (recipe.tags.includes("vegetarian")) diets.push("https://schema.org/VegetarianDiet");
  if (diets.length > 0) ld.suitableForDiet = diets;
  return ld;
}

/** ItemList for the /recipes/ hub: every recipe URL, in display order (PP-254). */
export function buildRecipeItemListJsonLd(recipes: ReadonlyArray<Pick<Recipe, "slug">>): Record<string, unknown> {
  return {
    "@context": "https://schema.org",
    "@type": "ItemList",
    itemListOrder: "https://schema.org/ItemListOrderAscending",
    numberOfItems: recipes.length,
    itemListElement: recipes.map((r, i) => ({
      "@type": "ListItem",
      position: i + 1,
      url: recipeUrl(r.slug),
    })),
  };
}

/** "2026-11-26" -> "Nov 26, 2026". Parsed by hand so the server timezone never shifts the day. */
export function formatRecipeDate(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  return `${months[m - 1]} ${d}, ${y}`;
}

/** FAQPage markup. The answers are the exact visible text on the page (PP-106). */
export function buildFaqJsonLd(faqs: readonly RecipeFaq[]): Record<string, unknown> {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: faqs.map((f) => ({
      "@type": "Question",
      name: f.question,
      acceptedAnswer: { "@type": "Answer", text: f.answer },
    })),
  };
}

export function buildBreadcrumbJsonLd(items: ReadonlyArray<{ name: string; url: string }>): Record<string, unknown> {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: item.name,
      item: item.url,
    })),
  };
}

/** Serialize for a <script type="application/ld+json"> tag without allowing "</script>". */
export function serializeJsonLd(data: Record<string, unknown>): string {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}
