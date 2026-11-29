import { describe, expect, it } from "vitest";
import { parseReceiptScanResponse } from "@/services/apiService";

describe("parseReceiptScanResponse", () => {
  it("unwraps items from a success_response data envelope", () => {
    const result = parseReceiptScanResponse({
      success: true,
      data: {
        items: [{ name: "Sprite", quantity: 1, price: 3.48 }],
        store: "City Market",
        total: 13.34,
      },
      meta: { ocrEngine: "ai" },
    });
    expect(result.items).toEqual([{ name: "Sprite", quantity: 1, price: 3.48 }]);
    expect(result.store).toBe("City Market");
    expect(result.total).toBe(13.34);
  });

  it("still accepts a flat items payload", () => {
    const result = parseReceiptScanResponse({
      items: [{ name: "Milk", quantity: 1 }],
    });
    expect(result.items[0].name).toBe("Milk");
  });

  it("returns an empty list when items are missing", () => {
    expect(parseReceiptScanResponse({ success: true, data: {} }).items).toEqual([]);
    expect(parseReceiptScanResponse(null).items).toEqual([]);
  });
});
