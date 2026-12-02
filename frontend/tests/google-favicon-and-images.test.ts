import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { createPageMetadata } from "@/lib/site-metadata";
import {
  SITE_ICONS,
  SITE_LOGO,
  SITE_LOGO_SIZE,
  SITE_OG_IMAGE,
  SITE_OG_IMAGE_HEIGHT,
  SITE_OG_IMAGE_WIDTH,
} from "@/lib/site-icons";
import { getOrganizationSchema, getWebSiteSchema } from "@/components/SchemaMarkup";
import robots from "@/app/robots";

function iconList(): { url: string; type?: string; sizes?: string }[] {
  const icons = SITE_ICONS;
  if (!icons || typeof icons !== "object" || Array.isArray(icons) || !("icon" in icons)) {
    throw new Error("SITE_ICONS.icon missing");
  }
  const list = icons.icon;
  if (!Array.isArray(list)) throw new Error("SITE_ICONS.icon should be an array");
  return list as { url: string; type?: string; sizes?: string }[];
}

describe("PP-266 Google favicon and image eligibility", () => {
  it("lists square PNG icons at multiples of 48px plus /favicon.ico", () => {
    const icons = iconList();
    const byUrl = Object.fromEntries(icons.map((i) => [i.url, i]));
    expect(byUrl["/icon-48.png"]).toMatchObject({ type: "image/png", sizes: "48x48" });
    expect(byUrl["/icon-96.png"]).toMatchObject({ type: "image/png", sizes: "96x96" });
    expect(byUrl["/icon-192.png"]).toMatchObject({ type: "image/png", sizes: "192x192" });
    expect(byUrl["/icon-512.png"]).toMatchObject({ type: "image/png", sizes: "512x512" });
    expect(byUrl["/favicon.ico"]).toBeTruthy();
    for (const size of ["48x48", "96x96", "192x192"]) {
      const match = icons.find((i) => i.sizes === size && i.type === "image/png");
      expect(match, `missing PNG rel=icon at ${size}`).toBeTruthy();
      const [w, h] = size.split("x").map(Number);
      expect(w).toBe(h);
      expect(w % 48).toBe(0);
    }
  });

  it("defaults og:image and twitter:image to the static 1200px card", () => {
    const meta = createPageMetadata({ title: "Terms", path: "/terms/" });
    expect(SITE_OG_IMAGE_WIDTH).toBeGreaterThanOrEqual(1200);
    expect(SITE_OG_IMAGE).toBe("/og-image.png");
    expect(meta.openGraph?.images).toEqual([
      { url: SITE_OG_IMAGE, width: SITE_OG_IMAGE_WIDTH, height: SITE_OG_IMAGE_HEIGHT, alt: "Terms | Pantry Hub" },
    ]);
    expect(meta.twitter).toMatchObject({ card: "summary_large_image", images: [SITE_OG_IMAGE] });
  });

  it("exposes WebSite and Organization JSON-LD that parse, with a square logo >= 112px", () => {
    const org = getOrganizationSchema();
    const site = getWebSiteSchema();
    expect(() => JSON.parse(JSON.stringify(org))).not.toThrow();
    expect(() => JSON.parse(JSON.stringify(site))).not.toThrow();
    expect(org["@type"]).toBe("Organization");
    expect(site["@type"]).toBe("WebSite");
    expect(org.logo).toMatchObject({
      "@type": "ImageObject",
      url: `https://www.mypantryhub.com${SITE_LOGO}`,
      width: SITE_LOGO_SIZE,
      height: SITE_LOGO_SIZE,
    });
    expect(org.logo.width).toBeGreaterThanOrEqual(112);
    expect(org.logo.width).toBe(org.logo.height);
    expect(site.url).toBe("https://www.mypantryhub.com/");
  });

  it("does not block icons, images, or /_next/static in robots.txt", () => {
    const manifest = robots();
    const rules = Array.isArray(manifest.rules) ? manifest.rules[0] : manifest.rules;
    const disallow = rules.disallow;
    const blocked = Array.isArray(disallow) ? disallow : [disallow];
    const mustStayAllowed = [
      "/favicon.ico",
      "/icon-48.png",
      "/icon-96.png",
      "/icon-192.png",
      "/logo.png",
      "/og-image.png",
      "/og-image",
      "/_next/static/chunk.js",
      "/recipes/black-bean-tacos.webp",
    ];
    for (const path of mustStayAllowed) {
      const hit = blocked.filter((rule): rule is string => typeof rule === "string" && path.startsWith(rule));
      expect(hit, `${path} blocked by ${JSON.stringify(hit)}`).toEqual([]);
    }
  });

  it("ships the icon and OG files at the declared sizes", () => {
    const publicDir = resolve(__dirname, "../public");
    const pngSize = (file: string) => {
      const buf = readFileSync(resolve(publicDir, file));
      if (buf[0] !== 0x89 || buf[1] !== 0x50) throw new Error(`${file} is not a PNG`);
      return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
    };
    expect(pngSize("icon-48.png")).toEqual({ width: 48, height: 48 });
    expect(pngSize("icon-96.png")).toEqual({ width: 96, height: 96 });
    expect(pngSize("icon-192.png")).toEqual({ width: 192, height: 192 });
    expect(pngSize("icon-512.png")).toEqual({ width: 512, height: 512 });
    expect(pngSize("logo.png")).toEqual({ width: 512, height: 512 });
    const og = pngSize("og-image.png");
    expect(og.width).toBeGreaterThanOrEqual(1200);
    expect(og).toEqual({ width: SITE_OG_IMAGE_WIDTH, height: SITE_OG_IMAGE_HEIGHT });
    const ico = readFileSync(resolve(publicDir, "favicon.ico"));
    expect(ico.readUInt16LE(0)).toBe(0);
    expect(ico.readUInt16LE(2)).toBe(1);
    expect(ico.readUInt16LE(4)).toBeGreaterThanOrEqual(1);
  });
});
