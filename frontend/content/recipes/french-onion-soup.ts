import type { Recipe } from "./types";

export const frenchOnionSoup: Recipe = {
  slug: "french-onion-soup",
  title: "French Onion Soup",
  seoTitle: "Classic French Onion Soup (About 75 Minutes)",
  metaSummary: "French onion soup with caramelized onions",
  intro:
    "This is French onion soup that takes about 1 hour 15 minutes. Sliced yellow onions cook down slowly in butter until deep golden brown, then simmer in beef broth with thyme. Each bowl is topped with a toasted baguette slice and broiled Gruyère until melted.",
  meal: "dinner",
  tags: ["one-pot"],
  servings: 4,
  prepMin: 15,
  cookMin: 60,
  datePublished: "2026-12-27",
  updated: "2026-12-27",
  image: "/recipes/french-onion-soup.webp",
  imageAlt:
    "AI-generated illustration of a crock of French onion soup topped with melted cheese and a baguette slice, not a photo of this dish",
  ingredients: [
    { qty: 4, unit: "tbsp", item: "unsalted butter" },
    { qty: 3, unit: "lb", item: "yellow onions", note: "about 4 large, halved and thinly sliced" },
    { qty: 1, unit: "tsp", item: "salt" },
    { qty: 2, unit: "clove", item: "garlic", note: "minced" },
    { qty: 1, unit: "tbsp", item: "all-purpose flour" },
    { qty: 6, unit: "cup", item: "beef broth" },
    { qty: 2, unit: "tsp", item: "Worcestershire sauce" },
    { qty: 1, unit: "tsp", item: "dried thyme" },
    { qty: 0.5, unit: "tsp", item: "black pepper" },
    { qty: 1, item: "small baguette", plural: "small baguettes", note: "cut into 8 slices" },
    { qty: 8, unit: "oz", item: "Gruyère cheese", note: "shredded, or Swiss" },
  ],
  steps: [
    "Melt the butter in a large pot or Dutch oven over medium heat. Add the onions and salt, cover, and cook for 10 minutes.",
    "Uncover and cook, stirring every few minutes, for 35 to 40 minutes more, until the onions are deep golden brown and very soft. Add a splash of water if the bottom of the pot starts to stick.",
    "Stir in the garlic and flour and cook for 1 minute. Pour in the beef broth, Worcestershire sauce, thyme, and pepper, and scrape up the browned bits.",
    "Bring to a boil, then lower the heat and simmer for 15 minutes. Taste and add salt.",
    "While the soup simmers, toast the baguette slices until crisp. Heat the broiler. Ladle the soup into oven-safe bowls, float two baguette slices on each, and pile the Gruyère on top.",
    "Broil for 2 to 3 minutes, until the cheese is melted and bubbly. Let the bowls sit for a minute before serving.",
  ],
  substitutions: [
    "Beef broth: use mushroom or vegetable broth for a vegetarian version, and add an extra 1 tsp of soy sauce or Worcestershire.",
    "Gruyère: use Swiss, Emmental, or a mix of mozzarella and Parmesan.",
    "Yellow onions: sweet onions work and brown a little faster. Watch them more closely near the end.",
    "Baguette: slices of country bread or sourdough toast work just as well.",
  ],
  tips: [
    "The onions take the whole time to caramelize. Stir them often and keep the heat at medium; rushing with high heat scorches the edges.",
    "The soup freezes well before the bread and cheese go on. Thaw it, reheat, then broil the topped bowls.",
  ],
  pantryStaples: ["yellow onions", "beef broth", "butter", "baguette"],
  related: ["baked-potato-soup", "lasagna-soup", "garlic-mashed-potatoes"],
};
