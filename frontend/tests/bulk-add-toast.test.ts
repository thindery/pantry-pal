import { describe, expect, it } from "vitest";
import {
  bulkAddInventoryToast,
  displayScannedItemName,
} from "@/lib/bulk-add-toast";

describe("displayScannedItemName", () => {
  it("capitalizes the first letter", () => {
    expect(displayScannedItemName("frozen cut okra")).toBe("Frozen cut okra");
  });
});

describe("bulkAddInventoryToast", () => {
  it("uses the single-item copy", () => {
    expect(bulkAddInventoryToast(["Frozen Cut Okra"])).toEqual({
      type: "success",
      message: "Added Frozen Cut Okra to inventory",
    });
  });

  it("uses 'and 1 more' for two items", () => {
    expect(bulkAddInventoryToast(["Frozen Cut Okra", "Double Dunker"])).toEqual({
      type: "success",
      message: "Added Frozen Cut Okra and 1 more to inventory",
    });
  });

  it("uses 'and 14 more' for 15 items", () => {
    const names = [
      "Frozen Cut Okra",
      "Double Dunker",
      "C",
      "D",
      "E",
      "F",
      "G",
      "H",
      "I",
      "J",
      "K",
      "L",
      "M",
      "N",
      "O",
    ];
    expect(bulkAddInventoryToast(names)).toEqual({
      type: "success",
      message: "Added Frozen Cut Okra and 14 more to inventory",
    });
  });

  it("folds partial failures into one error toast", () => {
    expect(
      bulkAddInventoryToast(["Frozen Cut Okra", "Double Dunker"], ["Veggie Tray"]),
    ).toEqual({
      type: "error",
      message:
        "Added Frozen Cut Okra and 1 more to inventory. Couldn't add: Veggie Tray",
    });
  });

  it("reports an all-failed add as one error toast", () => {
    expect(bulkAddInventoryToast([], ["Veggie Tray", "Italian Cheese"])).toEqual({
      type: "error",
      message: "Couldn't add: Veggie Tray, Italian Cheese",
    });
  });

  it("returns null when nothing was attempted", () => {
    expect(bulkAddInventoryToast([])).toBeNull();
  });
});
