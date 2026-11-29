import { describe, expect, it } from "vitest";
import { scaleToLongEdge, RECEIPT_MAX_LONG_EDGE } from "@/lib/compress-receipt-image";

describe("scaleToLongEdge", () => {
  it("leaves already-small images unchanged", () => {
    expect(scaleToLongEdge(800, 1200, 2400)).toEqual({ width: 800, height: 1200 });
  });

  it("caps a tall receipt on the long edge and keeps aspect ratio", () => {
    const size = scaleToLongEdge(1200, 4800, 2400);
    expect(size.height).toBe(2400);
    expect(size.width).toBe(600);
  });

  it("caps a wide image on the long edge", () => {
    const size = scaleToLongEdge(4000, 1000, RECEIPT_MAX_LONG_EDGE);
    expect(size.width).toBe(2400);
    expect(size.height).toBe(600);
  });

  it("never returns a zero dimension", () => {
    expect(scaleToLongEdge(1, 10000, 2400)).toEqual({ width: 1, height: 2400 });
  });
});
