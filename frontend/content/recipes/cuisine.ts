/**
 * PP-254: recipeCuisine for Recipe JSON-LD. The Recipe type has no cuisine
 * field, so this maps the dishes whose origin is clear. Everything else in the
 * library is a common American home-cooking dish and defaults to "American".
 * Dishes whose origin is ambiguous are listed in NO_CUISINE and get no
 * recipeCuisine at all, rather than a guess.
 */
const CUISINES: Record<string, string> = {
  "black-bean-tacos": "Mexican",
  "slow-cooker-chicken-tacos": "Mexican",
  "chicken-enchiladas": "Mexican",
  "chicken-fajitas": "Tex-Mex",
  "freezer-breakfast-burritos": "Tex-Mex",
  "pasta-e-fagioli": "Italian",
  "minestrone-soup": "Italian",
  "easy-lasagna": "Italian-American",
  "lasagna-soup": "Italian-American",
  "baked-ziti": "Italian-American",
  "spaghetti-and-meatballs": "Italian-American",
  "canned-chickpea-curry": "Indian",
  "butter-chicken": "Indian",
  shakshuka: "Middle Eastern",
  "classic-hummus": "Middle Eastern",
  "greek-lemon-chicken": "Greek",
  "vegetable-stir-fry": "Asian",
  "peanut-butter-noodles": "Asian",
  "leftover-rice-fried-rice": "Chinese",
  "beef-and-broccoli": "Chinese-American",
  "beef-stroganoff": "Russian",
  "shepherds-pie": "British",
  "louisiana-cajun-cream-gravy": "Cajun",
  "cheesy-cajun-chicken-po-boy": "Cajun",
  "french-onion-soup": "French",
};

const NO_CUISINE = new Set(["easy-red-lentil-soup", "rice-and-beans-with-canned-beans", "honey-garlic-shrimp"]);

export function recipeCuisine(slug: string): string | undefined {
  if (NO_CUISINE.has(slug)) return undefined;
  return CUISINES[slug] ?? "American";
}
