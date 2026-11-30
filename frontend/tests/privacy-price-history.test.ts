import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const root = path.resolve(__dirname, "..");
const PRIVACY = readFileSync(path.join(root, "app/privacy/page.tsx"), "utf8");
const SHELL = readFileSync(path.join(root, "components/marketing/LegalPageShell.tsx"), "utf8");
const FOOTER = readFileSync(path.join(root, "components/marketing/MarketingFooter.tsx"), "utf8");

const APPROVED = (
  "When you confirm a scanned grocery receipt, we may store the product code " +
  "(UPC or produce PLU), the unit price, quantity, store name, the store’s ZIP code, " +
  "and the receipt date (or the time you confirmed the scan if no date was printed). " +
  "We use this to show you your own price history and anonymous area and nationwide " +
  "price comparisons (medians and ranges). We do not show other people’s individual " +
  "prices, stores, or shopping trips. Area and national figures are shown only when " +
  "at least three different people have contributed prices for that product in that " +
  "area. We do not sell this price data. To ask us to delete your price observations, " +
  "email hello@mypantryhub.com."
);

function decodeJsEscapes(source: string): string {
  return source.replace(/\\u([0-9a-fA-F]{4})/g, (_, hex) =>
    String.fromCharCode(Number.parseInt(hex, 16)),
  );
}

describe("privacy policy price history wording", () => {
  it("uses hello@mypantryhub.com as the privacy contact", () => {
    expect(PRIVACY).toContain('const PRIVACY_EMAIL = "hello@mypantryhub.com"');
  });

  it("includes the approved grocery price history paragraph verbatim", () => {
    const decoded = decodeJsEscapes(PRIVACY);
    expect(decoded).toContain("Grocery price history.");
    const body = APPROVED.slice(0, APPROVED.indexOf("hello@mypantryhub.com"));
    expect(decoded).toContain(body);
    expect(decoded).toContain("hello@mypantryhub.com");
  });

  it("keeps last-updated as a static string with no Date or locale formatting", () => {
    expect(PRIVACY).toContain('const PRIVACY_LAST_UPDATED = "November 29, 2026"');
    expect(PRIVACY).toContain("lastUpdated={PRIVACY_LAST_UPDATED}");
    expect(PRIVACY).not.toMatch(/new Date\(|toLocaleDateString|toLocaleString/);
  });
});

describe("legal pages avoid hydration text mismatches", () => {
  it("does not wrap legal copy in a client RevealOnScroll island", () => {
    expect(SHELL).not.toContain("RevealOnScroll");
    expect(SHELL).not.toMatch(/["']use client["']/);
    expect(SHELL).toContain("StaticReveal");
  });

  it("uses a static copyright year instead of new Date().getFullYear()", () => {
    expect(FOOTER).not.toMatch(/new Date\(/);
    expect(FOOTER).toContain("COPYRIGHT_YEAR");
  });
});
