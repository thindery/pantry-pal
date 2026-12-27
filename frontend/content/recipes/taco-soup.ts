import type { Recipe } from "./types";

export const tacoSoup: Recipe = {
  slug: "taco-soup",
  title: "Taco Soup",
  seoTitle: "Easy Taco Soup Recipe (One-Pot, 35 Minutes)",
  metaSummary: "One-pot taco soup with beef, beans, and corn",
  intro:
    "This is a one-pot taco soup ready in about 35 minutes. Ground beef, canned beans, diced tomatoes, and corn simmer with taco seasoning and broth for a thick, scoopable soup. Top each bowl with cheese, sour cream, and crushed tortilla chips.",
  meal: "dinner",
  tags: ["one-pot", "freezer-friendly"],
  servings: 6,
  prepMin: 10,
  cookMin: 25,
  datePublished: "2026-12-27",
  updated: "2026-12-27",
  image: "/recipes/taco-soup.webp",
  imageAlt:
    "AI-generated illustration of a bowl of taco soup with beans, corn, and a sprinkle of cheese, not a photo of this dish",
  ingredients: [
    { qty: 1, unit: "tbsp", item: "olive oil" },
    { qty: 1, unit: "lb", item: "ground beef", note: "or ground turkey" },
    { qty: 1, item: "yellow onion", plural: "yellow onions", note: "diced" },
    { qty: 2, unit: "clove", item: "garlic", note: "minced" },
    { qty: 2, unit: "tbsp", item: "taco seasoning", note: "about one packet" },
    { qty: 1, unit: "can", size: "15 oz", item: "black beans", note: "drained and rinsed" },
    { qty: 1, unit: "can", size: "15 oz", item: "kidney beans", note: "drained and rinsed" },
    { qty: 1, unit: "can", size: "14.5 oz", item: "diced tomatoes" },
    { qty: 1, unit: "can", size: "15 oz", item: "corn", note: "drained" },
    { qty: 4, unit: "cup", item: "beef or chicken broth" },
    { qty: 0.5, unit: "tsp", item: "salt", note: "plus more to taste" },
    { qty: null, item: "shredded cheddar, sour cream, and tortilla chips", note: "for serving" },
  ],
  steps: [
    "Heat the olive oil in a large pot over medium-high heat. Add the ground beef and onion and cook, breaking the meat into small pieces, until browned, about 8 minutes.",
    "Stir in the garlic and taco seasoning and cook for 1 minute, until fragrant.",
    "Add the black beans, kidney beans, diced tomatoes, corn, broth, and salt. Bring to a boil.",
    "Lower the heat and simmer, partly covered, for 15 minutes, stirring now and then, until the soup thickens slightly.",
    "Taste and add salt. Ladle into bowls and top with cheddar, sour cream, and tortilla chips.",
  ],
  substitutions: [
    "Ground beef: use ground turkey, ground chicken, or a plant-based crumble and add an extra 1 tbsp of oil.",
    "Canned beans: two cans of pinto or ranch-style beans work in place of the black and kidney beans.",
    "Taco seasoning: use 1 tsp ground cumin, 1 tsp chili powder, and ½ tsp smoked paprika.",
    "Diced tomatoes: use a 14.5-ounce can of fire-roasted tomatoes for a smokier soup.",
  ],
  tips: [
    "Make it thicker by leaving the pot uncovered for the last 5 minutes, or thinner with an extra splash of broth.",
    "Cool the soup and freeze it in single portions for up to three months. Reheat until steaming hot.",
  ],
  pantryStaples: ["canned beans", "canned tomatoes", "corn", "taco seasoning"],
  related: ["weeknight-chili", "white-chicken-chili", "chicken-noodle-soup"],
};
