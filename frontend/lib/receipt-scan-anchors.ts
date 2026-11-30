/** Sample swarm-target points from a receipt image (edges + text-like rows). */

export type AnchorPoint = { x: number; y: number };

export type SampleImage = {
  width: number;
  height: number;
  data: Uint8ClampedArray | Uint8Array;
};

export function fallbackReceiptAnchors(): AnchorPoint[] {
  const points: AnchorPoint[] = [];
  const edge = 16;
  for (let i = 0; i <= edge; i += 1) {
    const t = i / edge;
    points.push({ x: t, y: 0 }, { x: t, y: 1 }, { x: 0, y: t }, { x: 1, y: t });
  }
  const lines = 8;
  const cols = 10;
  for (let row = 1; row < lines; row += 1) {
    const y = row / lines;
    for (let col = 1; col < cols; col += 1) {
      points.push({ x: col / cols, y });
    }
  }
  return points;
}

/**
 * Pick spread-out high-contrast points from ImageData in 0–1 coordinates.
 * Falls back to a receipt-shaped outline + horizontal rows when edges are weak.
 */
/**
 * Pick spread-out high-contrast points from ImageData in 0–1 coordinates.
 * Prefers a dense band of mid-contrast text-like rows (receipt body) over
 * a few poster-sharp headings, then falls back to a receipt-shaped outline
 * when edges are weak.
 */
export function sampleReceiptAnchors(
  imageData: SampleImage,
  maxPoints = 120,
): AnchorPoint[] {
  const width = imageData.width;
  const height = imageData.height;
  const px = imageData.data;
  if (width < 4 || height < 4) {
    return fallbackReceiptAnchors();
  }

  const gray = new Float32Array(width * height);
  for (let i = 0, p = 0; i < px.length; i += 4, p += 1) {
    gray[p] = 0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2];
  }

  const mag = new Float32Array(width * height);
  let maxMag = 1;
  let magSum = 0;
  let magCount = 0;
  for (let y = 1; y < height - 1; y += 1) {
    for (let x = 1; x < width - 1; x += 1) {
      const i = y * width + x;
      const gx = gray[i + 1] - gray[i - 1];
      const gy = gray[i + width] - gray[i - width];
      const m = Math.hypot(gx, gy);
      mag[i] = m;
      if (m > maxMag) maxMag = m;
      magSum += m;
      magCount += 1;
    }
  }
  const meanMag = magCount > 0 ? magSum / magCount : 0;
  const inkLow = Math.max(meanMag * 2.2, maxMag * 0.06);
  const inkHigh = maxMag * 0.7;
  const thresh = inkLow;

  const rowRuns = new Float32Array(height);
  for (let y = 1; y < height - 1; y += 1) {
    let runs = 0;
    let prev = false;
    for (let x = 1; x < width - 1; x += 1) {
      const m = mag[y * width + x];
      const on = m >= inkLow && m <= inkHigh;
      if (on && !prev) runs += 1;
      prev = on;
    }
    rowRuns[y] = runs;
  }

  const yBand =
    densestScoreBand(rowRuns, Math.round(height * 0.12), Math.max(2, Math.round(height * 0.012))) ??
    densestWindowBand(rowRuns, 0.42, 1.25);
  let x0 = 0;
  let x1 = width - 1;
  if (yBand != null) {
    const colInk = new Float32Array(width);
    for (let y = yBand.start; y <= yBand.end; y += 1) {
      for (let x = 1; x < width - 1; x += 1) {
        const m = mag[y * width + x];
        if (m >= inkLow && m <= inkHigh) colInk[x] += 1;
      }
    }
    const xBand = densestScoreBand(colInk, Math.round(width * 0.18), Math.max(2, Math.round(width * 0.03)));
    if (xBand != null) {
      x0 = xBand.start;
      x1 = xBand.end;
    }
  }

  const cols = 18;
  const rows = Math.max(18, Math.round((18 * height) / width));
  type Cell = { x: number; y: number; m: number; mid: boolean };
  const best: Cell[] = new Array(cols * rows);
  const midTarget = (inkLow + inkHigh) * 0.5;
  for (let y = 1; y < height - 1; y += 1) {
    for (let x = 1; x < width - 1; x += 1) {
      const m = mag[y * width + x];
      if (m < thresh) continue;
      const bx = Math.min(cols - 1, Math.floor((x / width) * cols));
      const by = Math.min(rows - 1, Math.floor((y / height) * rows));
      const idx = by * cols + bx;
      const mid = m >= inkLow && m <= inkHigh;
      const prev = best[idx];
      const betterMid =
        mid && (prev == null || !prev.mid || Math.abs(m - midTarget) < Math.abs(prev.m - midTarget));
      const betterSharp = !mid && (prev == null || (!prev.mid && m > prev.m));
      if (betterMid || betterSharp) {
        best[idx] = { x, y, m, mid };
      }
    }
  }

  const points: AnchorPoint[] = [];
  for (const cell of best) {
    if (cell == null) continue;
    points.push({ x: cell.x / (width - 1), y: cell.y / (height - 1) });
  }

  const rowThresh = (() => {
    let sum = 0;
    let count = 0;
    for (let y = 1; y < height - 1; y += 1) {
      if (rowRuns[y] > 0) {
        sum += rowRuns[y];
        count += 1;
      }
    }
    const mean = count > 0 ? sum / count : 0;
    return Math.max(3, mean * 0.7);
  })();
  const scanY0 = yBand != null ? yBand.start : 2;
  const scanY1 = yBand != null ? yBand.end : height - 3;
  for (let y = scanY0; y <= scanY1; y += 1) {
    if (rowRuns[y] < rowThresh) continue;
    if (y > scanY0 && rowRuns[y] < rowRuns[y - 1]) continue;
    if (y < scanY1 && rowRuns[y] <= rowRuns[y + 1]) continue;
    const along: number[] = [];
    const xStart = yBand != null ? Math.max(1, x0) : 1;
    const xEnd = yBand != null ? Math.min(width - 2, x1) : width - 2;
    for (let x = xStart; x <= xEnd; x += 1) {
      const m = mag[y * width + x];
      if (m >= inkLow) along.push(x);
    }
    if (along.length === 0) continue;
    const take = Math.min(8, along.length);
    const step = Math.max(1, Math.floor(along.length / take));
    for (let i = 0; i < along.length && points.length < maxPoints * 2; i += step) {
      points.push({ x: along[i] / (width - 1), y: y / (height - 1) });
    }
  }

  if (points.length < 24) {
    return fallbackReceiptAnchors();
  }

  const body =
    yBand != null
      ? {
          x0: x0 / (width - 1),
          x1: x1 / (width - 1),
          y0: yBand.start / (height - 1),
          y1: yBand.end / (height - 1),
        }
      : null;
  const pad = 0.02;
  const inside = (p: AnchorPoint) =>
    body != null &&
    p.x >= body.x0 - pad &&
    p.x <= body.x1 + pad &&
    p.y >= body.y0 - pad &&
    p.y <= body.y1 + pad;

  const pick = (list: AnchorPoint[], count: number): AnchorPoint[] => {
    if (count <= 0 || list.length === 0) return [];
    if (list.length <= count) return list.slice();
    const out: AnchorPoint[] = [];
    const stride = list.length / count;
    for (let i = 0; i < count; i += 1) {
      out.push(list[Math.min(list.length - 1, Math.floor(i * stride))]!);
    }
    return out;
  };

  if (body == null || points.length <= maxPoints) {
    if (points.length <= maxPoints) return points;
    return pick(points, maxPoints);
  }

  const inBody = points.filter(inside);
  const outBody = points.filter((p) => !inside(p));
  if (inBody.length < 16) {
    return pick(points, maxPoints);
  }
  const bodyBudget = Math.round(maxPoints * 0.85);
  const picked = pick(inBody, Math.min(bodyBudget, inBody.length));
  const remain = maxPoints - picked.length;
  if (remain > 0) picked.push(...pick(outBody, remain));
  return picked;
}

function densestScoreBand(
  scores: Float32Array,
  minSpan: number,
  maxGap: number,
): { start: number; end: number; mass: number } | null {
  const n = scores.length;
  let positiveSum = 0;
  let positiveCount = 0;
  let maxS = 0;
  for (let i = 0; i < n; i += 1) {
    const s = scores[i] ?? 0;
    if (s > 0) {
      positiveSum += s;
      positiveCount += 1;
    }
    if (s > maxS) maxS = s;
  }
  if (positiveCount === 0) return null;
  const thresh = Math.max((positiveSum / positiveCount) * 0.55, maxS * 0.2);

  let best: { start: number; end: number; mass: number } | null = null;
  let i = 0;
  while (i < n) {
    while (i < n && (scores[i] ?? 0) < thresh) i += 1;
    if (i >= n) break;
    const start = i;
    let end = i;
    let mass = 0;
    let gap = 0;
    while (i < n) {
      const s = scores[i] ?? 0;
      if (s >= thresh) {
        end = i;
        mass += s;
        gap = 0;
      } else {
        gap += 1;
        if (gap > maxGap) break;
      }
      i += 1;
    }
    if (end - start + 1 >= minSpan && (best == null || mass > best.mass)) {
      best = { start, end, mass };
    }
  }
  return best;
}

export function containedImageRect(
  containerWidth: number,
  containerHeight: number,
  naturalWidth: number,
  naturalHeight: number,
): { x: number; y: number; width: number; height: number } {
  if (
    containerWidth <= 0 ||
    containerHeight <= 0 ||
    naturalWidth <= 0 ||
    naturalHeight <= 0
  ) {
    return { x: 0, y: 0, width: containerWidth, height: containerHeight };
  }
  const scale = Math.min(
    containerWidth / naturalWidth,
    containerHeight / naturalHeight,
  );
  const width = naturalWidth * scale;
  const height = naturalHeight * scale;
  return {
    x: (containerWidth - width) / 2,
    y: (containerHeight - height) / 2,
    width,
    height,
  };
}

function densestWindowBand(
  scores: Float32Array,
  windowFrac: number,
  densityRatio: number,
): { start: number; end: number; mass: number } | null {
  const n = scores.length;
  if (n < 8) return null;
  const window = Math.max(8, Math.round(n * windowFrac));
  if (window >= n) return null;
  let mass = 0;
  let total = 0;
  for (let i = 0; i < n; i += 1) {
    total += scores[i] ?? 0;
    if (i < window) mass += scores[i] ?? 0;
  }
  let bestStart = 0;
  let bestMass = mass;
  for (let i = window; i < n; i += 1) {
    mass += (scores[i] ?? 0) - (scores[i - window] ?? 0);
    if (mass > bestMass) {
      bestMass = mass;
      bestStart = i - window + 1;
    }
  }
  const mean = total / n;
  if (mean <= 0 || bestMass / window < mean * densityRatio) {
    return null;
  }
  return { start: bestStart, end: bestStart + window - 1, mass: bestMass };
}
