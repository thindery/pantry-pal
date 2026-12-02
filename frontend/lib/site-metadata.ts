import type { Metadata } from "next";
import { BRAND_NAME, SITE_DESCRIPTION, SITE_URL } from "@/lib/site-content";
import { SITE_OG_IMAGE, SITE_OG_IMAGE_HEIGHT, SITE_OG_IMAGE_WIDTH } from "@/lib/site-icons";

type PageMetadataOptions = {
  /** Page title without the brand (the root template adds " | Pantry Hub"). A title that already contains the brand is used as-is. */
  title: string;
  description?: string;
  /** Path of the page, e.g. "/pricing/". Used for the canonical and og:url. */
  path?: string;
  /** OG/Twitter image path (defaults to the static 1200x630 /og-image.png card). */
  image?: string;
  /** Pixel size of `image`. Defaults to the 1200x630 site card. */
  imageWidth?: number;
  imageHeight?: number;
  /** Alt text for the OG image. Defaults to the social title. */
  imageAlt?: string;
  /** Open Graph type. Recipes use "article" with the two dates below (YYYY-MM-DD). */
  ogType?: "website" | "article";
  publishedTime?: string;
  modifiedTime?: string;
  /** Send `noindex, nofollow` (auth, checkout, and other non-landing surfaces). */
  noindex?: boolean;
};

/** Trailing-slash form of a path, matching `trailingSlash: true` in next.config. */
export function canonicalPath(path: string): string {
  if (path === "/" || path === "") return "/";
  const withLead = path.startsWith("/") ? path : `/${path}`;
  return withLead.endsWith("/") ? withLead : `${withLead}/`;
}

/** Full page title with the brand exactly once. */
export function fullTitle(title: string): string {
  return title.includes(BRAND_NAME) ? title : `${title} | ${BRAND_NAME}`;
}

export function createPageMetadata({
  title,
  description = SITE_DESCRIPTION,
  path = "/",
  image = SITE_OG_IMAGE,
  imageWidth = SITE_OG_IMAGE_WIDTH,
  imageHeight = SITE_OG_IMAGE_HEIGHT,
  imageAlt,
  ogType = "website",
  publishedTime,
  modifiedTime,
  noindex = false,
}: PageMetadataOptions): Metadata {
  const canonical = canonicalPath(path);
  const url = `${SITE_URL}${canonical}`;
  const socialTitle = fullTitle(title);
  return {
    // A title that already carries the brand must skip the "%s | Pantry Hub" template.
    title: title.includes(BRAND_NAME) ? { absolute: title } : title,
    description,
    alternates: { canonical },
    openGraph: {
      title: socialTitle,
      description,
      url,
      siteName: BRAND_NAME,
      ...(ogType === "article"
        ? { type: "article" as const, ...(publishedTime ? { publishedTime } : {}), ...(modifiedTime ? { modifiedTime } : {}) }
        : { type: "website" as const }),
      locale: "en_US",
      images: [{ url: image, width: imageWidth, height: imageHeight, alt: imageAlt ?? socialTitle }],
    },
    twitter: {
      card: "summary_large_image",
      title: socialTitle,
      description,
      images: [image],
    },
    ...(noindex
      ? {
          robots: {
            index: false,
            follow: false,
            googleBot: { index: false, follow: false },
          },
        }
      : {}),
  };
}
