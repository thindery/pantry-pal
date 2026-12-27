import type { Recipe } from "./types";

export const broccoliCheddarSoup: Recipe = {
  slug: "broccoli-cheddar-soup",
  title: "Broccoli Cheddar Soup",
  seoTitle: "Easy Broccoli Cheddar Soup (40 Minutes)",
  metaSummary: "Creamy broccoli cheddar soup in 40 minutes",
  intro:
    "This is a creamy broccoli cheddar soup made on the stove in about 40 minutes. Chopped broccoli simmers in a simple butter-and-flour base with broth and milk, then cheddar melts in at the end. It uses pantry basics and tastes even better the next day.",
  meal: "dinner",
  tags: ["vegetarian", "one-pot"],
  servings: 6,
  prepMin: 15,
  cookMin: 25,
  datePublished: "2026-12-27",
  updated: "2026-12-27",
  image: "/recipes/broccoli-cheddar-soup.webp",
  imageAlt:
    "AI-generated illustration of a bowl of creamy broccoli cheddar soup not a photo of this dish",
  ingredients: [
    { qty: 3, unit: "tbsp", item: "butter" },
    { qty: 1, item: "yellow onion", plural: "yellow onions", note: "diced" },
    { qty: 2, unit: "clove", item: "garlic", note: "minced" },
    { qty: 0.25, unit: "cup", item: "all-purpose flour" },
    { qty: 3, unit: "cup", item: "vegetable broth" },
    { qty: 2, unit: "cup", item: "milk" },
    { qty: 1, unit: "lb", item: "broccoli florets", note: "chopped into small pieces" },
    { qty: 2, unit: "cup", item: "shredded cheddar cheese" },
    { qty: 0.5, unit: "tsp", item: "salt", note: "plus more to taste" },
    { qty: 0.25, unit: "tsp", item: "black pepper" },
    { qty: 1, unit: "pinch", item: "ground nutmeg", note: "optional" },
  ],
  steps: [
    "Melt the butter in a large pot over medium heat. Cook the onion for about 5 minutes, until soft, then add the garlic for 30 seconds.",
    "Stir in the flour and cook for 1 minute. Whisk in the broth a little at a time until smooth, then whisk in the milk.",
    "Add the broccoli, salt, and pepper. Bring to a boil, then lower the heat and simmer, partly covered, for 12 to 15 minutes, until the broccoli is very tender.",
    "Mash some of the broccoli against the side of the pot with a wooden spoon to thicken the soup, or leave it chunky if you prefer.",
    "Turn the heat to low and stir in the cheddar, a handful at a time, until it melts. Add the nutmeg if using and taste for salt. Do not let the soup boil after the cheese goes in.",
  ],
  substitutions: [
    "Vegetable broth: use water plus an extra ½ teaspoon of salt, or mushroom broth for a deeper flavor.",
    "Milk: use half-and-half for a richer soup, or unsweetened soy or oat milk.",
    "Cheddar: use a sharp cheddar for more flavor, or a Monterey Jack and cheddar blend for a milder melt.",
    "Fresh broccoli: use frozen broccoli florets straight from the freezer and simmer for about 5 minutes.",
  ],
  tips: [
    "Grate the cheese yourself if you can. Pre-shredded cheese can leave the soup grainy.",
    "If the soup gets thicker than you like, add a splash of milk or broth and stir until smooth.",
  ],
  pantryStaples: ["broccoli", "cheddar cheese", "milk", "broth"],
  related: ["baked-potato-soup", "easy-vegetable-soup", "chicken-noodle-soup"],
};
