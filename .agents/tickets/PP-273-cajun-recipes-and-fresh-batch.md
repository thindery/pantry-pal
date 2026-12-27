# PP-273: Publish Louisiana Cajun Cream Gravy, Cheesy Cajun Chicken Po' Boy, and 3 new pantry recipes

**Status:** ✅ Done Dec 27 2026, live build df1a873. Typecheck, lint (0 errors), vitest 486/486, build, weekly recipe pytest 123 passed. Images: AI illustrations committed as WebP plus social variants and email JPGs.
**Priority:** P2
**Phase:** Recipes / content
**Created:** 2026-12-27
**Depends on:** PP-239 (library + image rule), PP-254 (social image variants)
**Blocks:** —

## Problem
Tylor asked (via Remy, Dec 27) to publish two Cajun recipes he supplied, plus a fresh batch of new recipes. The public library has 96 recipes. None of the five below exist yet.

## Recipes (5)
1. `louisiana-cajun-cream-gravy` — Louisiana Cajun Cream Gravy (Tylor's recipe, below)
2. `cheesy-cajun-chicken-po-boy` — Cheesy Cajun Chicken Po' Boy (Tylor's recipe, below)
3. `taco-soup` — Taco Soup (unpublished backlog batch 5)
4. `broccoli-cheddar-soup` — Broccoli Cheddar Soup (unpublished backlog batch 5)
5. `french-onion-soup` — French Onion Soup (unpublished backlog batch 9)

Checked against every existing slug and title: no duplicates. `baked-mac-and-cheese`, `sheet-pan-sausage-and-peppers`, `classic-hummus`, `garlic-mashed-potatoes`, and `french-toast-casserole` already cover the similar backlog names, so those were not picked.

## Tylor's recipe 1 — Louisiana Cajun Cream Gravy
Inspired by Boudreaux's in St. Joseph, MO. Makes about 2 cups. Silky, lighter-bodied blonde-roux Cajun cream gravy, not thick white diner pepper gravy.

Ingredients:
- 3 tbsp unsalted butter
- 2½ tbsp all-purpose flour
- 2 cloves garlic, finely minced (or ½ tsp garlic powder)
- 1 cup chicken broth (or 1 cup water + 1 tsp Better Than Bouillon Roasted Chicken)
- 1 cup heavy cream
- 1½–2 tsp Cajun/Creole seasoning (Tony Chachere's or Slap Ya Mama)
- ½ tsp cracked black pepper
- ¼ tsp white pepper (optional)
- ½ tsp onion powder
- optional ½ tsp Worcestershire sauce + pinch of cayenne

Method: Melt butter over medium heat, whisk in flour, cook 2–3 min to pale golden blonde. Add garlic 30 sec. Slowly whisk in chicken broth until smooth, then heavy cream. Add seasonings and simmer gently 5–7 min until glossy and spoon-coating (loosen with broth/cream if needed).

Keep these amounts and this method. Split the method into at least 4 steps without adding steps that change the recipe. Use qty 2.5 for 2½ tbsp and qty 1.5 with a note for the 1½–2 tsp range. Mark optional items with note "optional".

## Tylor's recipe 2 — Cheesy Cajun Chicken Po' Boy
No veggies, all-cheesy style. Makes 2 loaded sandwiches.

Chicken: 1 lb boneless skinless chicken breasts or thighs (diced or sliced thin), 1½ tbsp Cajun/Creole seasoning, ½ tsp garlic powder, ½ tsp smoked paprika, ¼ tsp black pepper, 1 tbsp butter + 1 tbsp oil.

Creamy Cajun Cheese Sauce: 1 tbsp butter, 2 oz softened cream cheese, ½ cup heavy cream (or 2–3 tbsp of the Louisiana Cajun Cream Gravy), 1½ cups shredded Monterey Jack (or half Monterey Jack, half cheddar/pepper jack), ½ tsp Cajun seasoning, ¼ tsp garlic powder.

Bread: 2 soft-crusted 8–9" French po'boy rolls, 2 tbsp melted butter + pinch garlic powder, 4 slices Monterey Jack or provolone for broiling.

Method: Sear seasoned chicken in butter/oil 5–6 min until browned and cooked through. Lower heat, melt in butter, cream cheese, and heavy cream scraping up browned bits, then stir in shredded Monterey Jack until thick and glossy. Brush split French rolls with garlic butter, broil 1–2 min, pile cheesy chicken high, top with Monterey Jack slices, and broil 1–2 min until bubbly and golden.

Cross-link: `related` on the po' boy must include `louisiana-cajun-cream-gravy`, and the gravy's `related` must include `cheesy-cajun-chicken-po-boy`. Mention the gravy by name in the po' boy substitutions or tips (the cream alternative).

## Recipes 3–5
Write original pantry-staple recipes in the same voice and length as `frontend/content/recipes/shakshuka.ts` and `frontend/content/recipes/baked-potato-soup.ts`. Realistic times. No ratings, reviews, testimonials, nutrition, or affiliate links. No FAQs.

## Content rules (from the existing library tests)
- Follow `frontend/content/recipes/types.ts`. slug equals the file name.
- seoTitle 38–52 characters, no "Pantry Hub" (the layout adds " | Pantry Hub"). Lead with the dish name.
- Built meta description (`recipeMetaDescription`) must be 140–160 characters. Tune `metaSummary` and the first three `pantryStaples`.
- intro: 2–3 sentences (max 4).
- At least 5 ingredients, 4 steps, 2 substitutions, 2 tips.
- Exactly 3 distinct related slugs, each an existing recipe or one of these five, never itself.
- image `/recipes/<slug>.webp`; imageAlt starts "AI-generated illustration" and says it is not a photo of the dish.
- datePublished and updated: "2026-12-27".
- No expiry or food-waste wording. No AI model names.
- meal: gravy is "dinner" (a side; the type has no side value), po' boy is "lunch", the three soups are "dinner" unless a soup in the library uses "lunch" for the same kind of dish — match `baked-potato-soup` / `lasagna-soup`.
- servings at least 2. Gravy: servings 8 (about 2 cups). Po' boy: servings 2.

## Wiring
- Import and append the five recipes at the end of `RECIPES` in `frontend/content/recipes/index.ts`. Do not reorder existing recipes.
- `frontend/content/recipes/cuisine.ts`: map the two Cajun recipes to "Cajun". Map `french-onion-soup` to "French". Leave taco soup and broccoli cheddar soup as the default.
- Images are supplied separately by Pantry Hub Lead: `frontend/public/recipes/<slug>.webp`, `frontend/public/recipes/social/<slug>-{16x9,4x3,1x1}.webp`, `frontend/public/email/<slug>.jpg`, and a row per file in `frontend/public/email/CREDITS.md`. Do not create, replace, or delete images.
- Update `frontend/tests/public-recipes.test.tsx`: library count 96 -> 101 (all assertions, including "96 recipes" text and the length checks), append the five new slugs to the expected order list, and change the hub "Updated Nov 26, 2026" assertion to "Updated Dec 27, 2026" (the hub shows the latest recipe `updated`; "Published Nov 26, 2026" stays).

## Allowed paths
- `frontend/content/recipes/louisiana-cajun-cream-gravy.ts` (new)
- `frontend/content/recipes/cheesy-cajun-chicken-po-boy.ts` (new)
- `frontend/content/recipes/taco-soup.ts` (new)
- `frontend/content/recipes/broccoli-cheddar-soup.ts` (new)
- `frontend/content/recipes/french-onion-soup.ts` (new)
- `frontend/content/recipes/index.ts`
- `frontend/content/recipes/cuisine.ts`
- `frontend/tests/public-recipes.test.tsx`

Do not edit any other file. No dependency changes (no package.json or lockfile edits). Do not commit, push, or deploy. Do not read or write secrets. Never touch `2026-07-30`, `.agents/email-previews/`, or `.agents/routines/`.

## Acceptance criteria
- [x] Five new recipe files match the schema and the rules above.
- [x] Cajun ingredients and method match Tylor's text.
- [x] Po' boy and gravy link to each other through `related`.
- [x] `cd frontend && npm run typecheck && npm run lint && npm run test:run && npm run build` pass, except failures caused only by a missing image file if the images are not in place yet. Report any such failure.
- [x] Backend weekly catalog tests still pass (`.venv/bin/python -m pytest tests/test_weekly_recipes.py -q` from the repo root), except missing email JPG/credit rows if images are not in place yet.
