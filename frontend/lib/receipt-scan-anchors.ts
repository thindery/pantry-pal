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
  for (let y = 1; y < height - 1; y += 1) {
    for (let x = 1; x < width - 1; x += 1) {
      const i = y * width + x;
      const gx = gray[i + 1] - gray[i - 1];
      const gy = gray[i + width] - gray[i - width];
      const m = Math.hypot(gx, gy);
      mag[i] = m;
      if (m > maxMag) maxMag = m;
    }
  }

  const thresh = maxMag * 0.28;
  const cols = 18;
  const rows = Math.max(18, Math.round((18 * height) / width));
  const best: { x: number; y: number; m: number }[] = new Array(cols * rows);
  for (let y = 1; y < height - 1; y += 1) {
    for (let x = 1; x < width - 1; x += 1) {
      const m = mag[y * width + x];
      if (m < thresh) continue;
      const bx = Math.min(cols - 1, Math.floor((x / width) * cols));
      const by = Math.min(rows - 1, Math.floor((y / height) * rows));
      const idx = by * cols + bx;
      const prev = best[idx];
      if (prev == null || m > prev.m) {
        best[idx] = { x, y, m };
      }
    }
  }

  const points: AnchorPoint[] = [];
  for (const cell of best) {
    if (cell == null) continue;
    points.push({ x: cell.x / (width - 1), y: cell.y / (height - 1) });
  }

  // Horizontal text-like rows: high average edge energy, then spaced x samples.
  const rowEnergy = new Float32Array(height);
  let energySum = 0;
  for (let y = 1; y < height - 1; y += 1) {
    let e = 0;
    for (let x = 1; x < width - 1; x += 1) {
      e += mag[y * width + x];
    }
    rowEnergy[y] = e / width;
    energySum += rowEnergy[y];
  }
  const energyMean = energySum / Math.max(1, height - 2);
  const rowThresh = energyMean * 1.35;
  for (let y = 2; y < height - 2; y += 1) {
    const e = rowEnergy[y];
    if (e < rowThresh || e < rowEnergy[y - 1] || e <= rowEnergy[y + 1]) {
      continue;
    }
    const along: { x: number; m: number }[] = [];
    for (let x = 1; x < width - 1; x += 1) {
      const m = mag[y * width + x];
      if (m >= thresh) along.push({ x, m });
    }
    if (along.length === 0) continue;
    const take = Math.min(8, along.length);
    const step = Math.max(1, Math.floor(along.length / take));
    for (let i = 0; i < along.length && points.length < maxPoints * 2; i += step) {
      points.push({ x: along[i].x / (width - 1), y: y / (height - 1) });
    }
  }

  if (points.length < 24) {
    return fallbackReceiptAnchors();
  }

  if (points.length <= maxPoints) {
    return points;
  }
  const picked: AnchorPoint[] = [];
  const stride = points.length / maxPoints;
  for (let i = 0; i < maxPoints; i += 1) {
    picked.push(points[Math.min(points.length - 1, Math.floor(i * stride))]);
  }
  return picked;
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
