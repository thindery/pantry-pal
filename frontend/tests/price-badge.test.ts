import { describe, expect, it } from "vitest";
import { formatUsd, pantryPriceProductKey, receiptDisplayPrice } from "@/lib/price-badge";

describe("receiptDisplayPrice", () => {
  it("prefers a per-lb price", () => {
    expect(receiptDisplayPrice({ price: 7.48, quantity: 1.5, pricePerLb: 4.99 })).toEqual({
      amount: 4.99,
      suffix: "/lb",
    });
  });

  it("uses unitPrice for 2 @ 0.48", () => {
    expect(receiptDisplayPrice({ price: 0.96, quantity: 2, unitPrice: 0.48 })).toEqual({
      amount: 0.48,
      suffix: "",
    });
  });

  it("divides a line total when only price and qty are present", () => {
    expect(receiptDisplayPrice({ price: 0.96, quantity: 2 })).toEqual({
      amount: 0.48,
      suffix: "",
    });
  });

  it("returns null when no price was extracted", () => {
    expect(receiptDisplayPrice({ quantity: 1 })).toBeNull();
  });
});

describe("formatUsd and product keys", () => {
  it("formats USD", () => {
    expect(formatUsd(3.48)).toBe("$3.48");
    expect(formatUsd(null)).toBe("");
  });

  it("builds pantry history keys from UPC or PLU barcodes", () => {
    expect(pantryPriceProductKey("049000075960")).toBe("049000075960");
    expect(pantryPriceProductKey("plu:4053")).toBe("plu:4053");
    expect(pantryPriceProductKey("4053")).toBe("plu:4053");
    expect(pantryPriceProductKey("")).toBeNull();
    expect(pantryPriceProductKey(null)).toBeNull();
  });
});
