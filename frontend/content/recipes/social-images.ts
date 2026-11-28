/**
 * PP-254: pre-generated 1200px-wide derivatives of each recipe illustration,
 * used for og:image, twitter:image and the Recipe JSON-LD image array.
 * Files are made by `scripts/generate-recipe-image-variants.sh` into
 * public/recipes/social/. Pure helpers, safe to import anywhere.
 */
export const SOCIAL_IMAGE_VARIANTS = [
  { key: "16x9", width: 1200, height: 675 },
  { key: "4x3", width: 1200, height: 900 },
  { key: "1x1", width: 1200, height: 1200 },
] as const;

export type SocialImageKey = (typeof SOCIAL_IMAGE_VARIANTS)[number]["key"];

export function socialImagePath(slug: string, key: SocialImageKey): string {
  return `/recipes/social/${slug}-${key}.webp`;
}

/** Image paths in schema.org order: 1:1, 4:3, 16:9. */
export function socialImagePaths(slug: string): string[] {
  return ["1x1", "4x3", "16x9"].map((k) => socialImagePath(slug, k as SocialImageKey));
}
