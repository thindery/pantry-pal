import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const PRIVACY = readFileSync(path.resolve(__dirname, "../app/privacy/page.tsx"), "utf8");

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

describe("privacy policy price history wording", () => {
  it("uses hello@mypantryhub.com as the privacy contact", () => {
    expect(PRIVACY).toContain('const PRIVACY_EMAIL = "hello@mypantryhub.com"');
  });

  it("includes the approved grocery price history paragraph verbatim", () => {
    expect(PRIVACY).toContain("Grocery price history.");
    expect(PRIVACY).toContain(APPROVED);
  });

  it("updates the last-updated date", () => {
    expect(PRIVACY).toContain('lastUpdated="November 29, 2026"');
  });
});
