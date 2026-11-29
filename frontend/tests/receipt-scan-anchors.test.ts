import { describe, expect, it } from "vitest";
import {
  containedImageRect,
  fallbackReceiptAnchors,
  sampleReceiptAnchors,
} from "@/lib/receipt-scan-anchors";

function makeImageData(width: number, height: number, paint: (data: Uint8ClampedArray, w: number, h: number) => void): { width: number; height: number; data: Uint8ClampedArray } {
  const data = new Uint8ClampedArray(width * height * 4);
  data.fill(255);
  paint(data, width, height);
  return { width, height, data };
}

function setPx(data: Uint8ClampedArray, w: number, x: number, y: number, v: number) {
  const i = (y * w + x) * 4;
  data[i] = v;
  data[i + 1] = v;
  data[i + 2] = v;
  data[i + 3] = 255;
}

describe("containedImageRect", () => {
  it("letterboxes a tall image in a wide box", () => {
    const rect = containedImageRect(200, 100, 50, 100);
    expect(rect.height).toBe(100);
    expect(rect.width).toBe(50);
    expect(rect.x).toBe(75);
    expect(rect.y).toBe(0);
  });
});

describe("sampleReceiptAnchors", () => {
  it("falls back when the image has almost no contrast", () => {
    const blank = makeImageData(32, 48, () => {});
    const points = sampleReceiptAnchors(blank);
    expect(points.length).toBe(fallbackReceiptAnchors().length);
    expect(points.some((p) => p.y === 0)).toBe(true);
    expect(points.some((p) => p.y === 1)).toBe(true);
  });

  it("finds a dark rectangle outline and a text-like row", () => {
    const width = 80;
    const height = 120;
    const image = makeImageData(width, height, (data, w, h) => {
      for (let x = 4; x < w - 4; x += 1) {
        setPx(data, w, x, 4, 0);
        setPx(data, w, x, h - 5, 0);
      }
      for (let y = 4; y < h - 4; y += 1) {
        setPx(data, w, 4, y, 0);
        setPx(data, w, w - 5, y, 0);
      }
      const row = Math.floor(h * 0.4);
      for (let x = 10; x < w - 10; x += 3) {
        setPx(data, w, x, row, 20);
        setPx(data, w, x, row + 1, 20);
      }
    });

    const points = sampleReceiptAnchors(image, 80);
    expect(points.length).toBeGreaterThan(20);
    expect(points.every((p) => p.x >= 0 && p.x <= 1 && p.y >= 0 && p.y <= 1)).toBe(true);
    const nearTop = points.filter((p) => p.y < 0.15).length;
    const nearText = points.filter((p) => p.y > 0.3 && p.y < 0.5).length;
    expect(nearTop).toBeGreaterThan(0);
    expect(nearText).toBeGreaterThan(0);
  });
});
