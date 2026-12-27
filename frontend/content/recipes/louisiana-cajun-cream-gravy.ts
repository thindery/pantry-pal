import type { Recipe } from "./types";

export const louisianaCajunCreamGravy: Recipe = {
  slug: "louisiana-cajun-cream-gravy",
  title: "Louisiana Cajun Cream Gravy",
  seoTitle: "Louisiana Cajun Cream Gravy (Blonde Roux, 15 Min)",
  metaSummary: "Silky Cajun cream gravy with a blonde roux in 15 minutes",
  intro:
    "This is a silky Louisiana Cajun cream gravy built on a blonde roux, ready in about 15 minutes. It is inspired by Boudreaux's in St. Joseph, Missouri, and it is lighter-bodied than a thick white diner pepper gravy. It makes about 2 cups, enough for mashed potatoes, biscuits, or a pile of fries.",
  meal: "dinner",
  tags: ["one-pot"],
  servings: 8,
  prepMin: 5,
  cookMin: 10,
  datePublished: "2026-12-27",
  updated: "2026-12-27",
  image: "/recipes/louisiana-cajun-cream-gravy.webp",
  imageAlt:
    "AI-generated illustration of a gravy boat of silky Cajun cream gravy with a spoon resting in it, not a photo of this dish",
  ingredients: [
    { qty: 3, unit: "tbsp", item: "unsalted butter" },
    { qty: 2.5, unit: "tbsp", item: "all-purpose flour" },
    { qty: 2, unit: "clove", item: "garlic", plural: "garlic cloves", note: "finely minced, or ½ tsp garlic powder" },
    {
      qty: 1,
      unit: "cup",
      item: "chicken broth",
      note: "or 1 cup water plus 1 tsp Better Than Bouillon Roasted Chicken",
    },
    { qty: 1, unit: "cup", item: "heavy cream" },
    {
      qty: 1.5,
      unit: "tsp",
      item: "Cajun or Creole seasoning",
      note: "1½ to 2 tsp, such as Tony Chachere's or Slap Ya Mama",
    },
    { qty: 0.5, unit: "tsp", item: "cracked black pepper" },
    { qty: 0.25, unit: "tsp", item: "white pepper", note: "optional" },
    { qty: 0.5, unit: "tsp", item: "onion powder" },
    { qty: 0.5, unit: "tsp", item: "Worcestershire sauce", note: "optional" },
    { qty: 1, unit: "pinch", item: "cayenne", note: "optional" },
  ],
  steps: [
    "Melt the butter in a skillet over medium heat. Whisk in the flour and cook for 2 to 3 minutes, until the roux is a pale golden blonde.",
    "Add the garlic and cook for 30 seconds, until fragrant.",
    "Slowly whisk in the chicken broth until the mixture is smooth, then whisk in the heavy cream.",
    "Add the Cajun seasoning, cracked black pepper, white pepper, onion powder, and the optional Worcestershire sauce and cayenne.",
    "Simmer gently for 5 to 7 minutes, until the gravy is glossy and coats the back of a spoon. Loosen with a splash of broth or cream if it gets too thick.",
  ],
  substitutions: [
    "Chicken broth: use 1 cup water plus 1 tsp Better Than Bouillon Roasted Chicken.",
    "Garlic: use ½ tsp garlic powder in place of the 2 cloves.",
    "Cajun seasoning: Tony Chachere's or Slap Ya Mama is what the recipe was written with. A Creole blend works too and is usually a little milder.",
  ],
  tips: [
    "Keep the heat at medium and whisk while the roux cooks. It stays pale for a while and then colors quickly.",
    "The gravy thickens as it sits. Reheat it gently with a splash of broth or cream and whisk until smooth.",
  ],
  pantryStaples: ["butter", "flour", "chicken broth", "heavy cream"],
  related: ["cheesy-cajun-chicken-po-boy", "garlic-mashed-potatoes", "skillet-cornbread"],
};
