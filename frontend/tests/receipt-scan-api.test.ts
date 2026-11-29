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

  it("passes through product lookup fields for the review list", () => {
    const result = parseReceiptScanResponse({
      success: true,
      data: {
        items: [
          {
            name: "Cherry flavored 6 pack",
            quantity: 1,
            brand: "Coca-Cola",
            barcode: "049000075960",
            imageUrl: "https://images.openfoodfacts.org/cherry.jpg",
            category: "beverages",
          },
        ],
      },
    });
    expect(result.items[0].barcode).toBe("049000075960");
    expect(result.items[0].brand).toBe("Coca-Cola");
    expect(result.items[0].imageUrl).toContain("cherry.jpg");
  });
});

  it("passes through store ZIP, receipt date, unit price, and price badge", () => {
    const result = parseReceiptScanResponse({
      success: true,
      data: {
        store: "Cash Saver",
        storeZip: "65802",
        receiptDate: "2026-11-29",
        items: [
          {
            name: "Cherry Coke 6pk",
            quantity: 1,
            price: 3.48,
            unitPrice: 3.48,
            productKey: "049000075960",
            priceBadge: { level: "good", label: "Good", median: 3.79, deltaPct: -8.2, sampleCount: 12, sampleUsers: 4 },
          },
        ],
      },
    });
    expect(result.storeZip).toBe("65802");
    expect(result.receiptDate).toBe("2026-11-29");
    expect(result.items[0].unitPrice).toBe(3.48);
    expect(result.items[0].priceBadge?.label).toBe("Good");
  });
