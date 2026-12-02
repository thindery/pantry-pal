import type { Metadata } from "next";

/**
 * Google favicon rules (PP-266): a square icon at a multiple of 48px,
 * linked with rel="icon" on the homepage, at a stable crawlable URL.
 * 48 / 96 / 192 PNGs are the ones Google looks for; 512 is for Apple/manifest;
 * favicon.ico remains at /favicon.ico (16/32/48/96).
 */
export const SITE_ICONS: NonNullable<Metadata["icons"]> = {
  icon: [
    { url: "/icon-48.png", type: "image/png", sizes: "48x48" },
    { url: "/icon-96.png", type: "image/png", sizes: "96x96" },
    { url: "/icon-192.png", type: "image/png", sizes: "192x192" },
    { url: "/icon-512.png", type: "image/png", sizes: "512x512" },
    { url: "/favicon.ico", sizes: "48x48" },
  ],
  apple: [{ url: "/apple-touch-icon.png", sizes: "180x180" }],
};

/** Static 1200x630 site card. Prefer this over the dynamic /og-image route. */
export const SITE_OG_IMAGE = "/og-image.png";
export const SITE_OG_IMAGE_WIDTH = 1200;
export const SITE_OG_IMAGE_HEIGHT = 630;
export const SITE_LOGO = "/logo.png";
export const SITE_LOGO_SIZE = 512;
