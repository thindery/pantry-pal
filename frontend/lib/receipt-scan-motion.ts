/** Motion helpers for the receipt "fairy dust" overlay (PP-260). */

export const SCAN_CYCLE_MS = 5200;
export const TRAIL_LENGTH = 5;
export const MIN_SPEED = 18;

export type MotionPhase = {
  /** 0–1 how strongly particles should cluster on a text row. */
  cluster: number;
  /** 0–1 wander / orbit around moving attractors. */
  wander: number;
};

/**
 * Cluster only in short pulses. There is no hold-still phase:
 * wander stays high even at peak cluster so dots keep drifting.
 */
export function motionPhase(cycleT: number): MotionPhase {
  const t = ((cycleT % 1) + 1) % 1;
  // Brief cluster windows around 0.22–0.38 and 0.62–0.78 of the cycle.
  const pulse = (center: number, width: number) => {
    const d = Math.abs(t - center);
    if (d >= width) return 0;
    return 0.5 + 0.5 * Math.cos((d / width) * Math.PI);
  };
  const cluster = Math.max(pulse(0.3, 0.12), pulse(0.7, 0.12));
  return { cluster, wander: 0.55 + (1 - cluster) * 0.45 };
}

export type Rect = { x: number; y: number; width: number; height: number };

/** Pick a point on the receipt's edge or a corner, with an inward heading. */
export function spawnOnEdge(rect: Rect, rand: () => number): { x: number; y: number; vx: number; vy: number } {
  const pad = 2;
  const side = Math.floor(rand() * 4);
  let x = rect.x;
  let y = rect.y;
  let vx = 0;
  let vy = 0;
  const along = rand();
  const inward = 40 + rand() * 90;
  const drift = (rand() - 0.5) * 50;
  if (side === 0) {
    x = rect.x + along * rect.width;
    y = rect.y - pad;
    vx = drift;
    vy = inward;
  } else if (side === 1) {
    x = rect.x + rect.width + pad;
    y = rect.y + along * rect.height;
    vx = -inward;
    vy = drift;
  } else if (side === 2) {
    x = rect.x + along * rect.width;
    y = rect.y + rect.height + pad;
    vx = drift;
    vy = -inward;
  } else {
    x = rect.x - pad;
    y = rect.y + along * rect.height;
    vx = inward;
    vy = drift;
  }
  return { x, y, vx, vy };
}

export function enforceMinSpeed(vx: number, vy: number, min = MIN_SPEED): { vx: number; vy: number } {
  const speed = Math.hypot(vx, vy);
  if (speed >= min || speed === 0) {
    if (speed === 0) return { vx: min, vy: 0 };
    return { vx, vy };
  }
  const scale = min / speed;
  return { vx: vx * scale, vy: vy * scale };
}
