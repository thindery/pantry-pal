/** Motion helpers for the receipt "fairy dust" loader (PP-260). */

export const SCAN_CYCLE_MS = 5600;
export const TRAIL_LENGTH = 5;
export const MIN_SPEED = 18;
export const BURST_MS = 480;

export const PHASE_ENDS = {
  hunt: 0.36,
  focus: 0.52,
  glow: 0.80,
} as const;

export type LoaderPhaseName = "hunt" | "focus" | "glow" | "release";

export type MotionPhase = {
  name: LoaderPhaseName;
  /** 0–1 how strongly particles should sit on text rows / edges. */
  settle: number;
  /** 0–1 wander / orbit around moving attractors (hunt). */
  wander: number;
  /** 0–1 settled shimmer / pulse (peaks during glow). */
  glow: number;
};

function clamp01(t: number): number {
  return Math.max(0, Math.min(1, t));
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

/**
 * Custom loader sequence, looping while the request is pending:
 * hunt (fairy-dust wander) → focus (converge onto text/edges) →
 * glow (settled dots pulse) → release back into hunt.
 */
export function motionPhase(cycleT: number): MotionPhase {
  const t = ((cycleT % 1) + 1) % 1;
  if (t < PHASE_ENDS.hunt) {
    return { name: "hunt", settle: 0, wander: 1, glow: 0 };
  }
  if (t < PHASE_ENDS.focus) {
    const settle = smoothstep(PHASE_ENDS.hunt, PHASE_ENDS.focus, t);
    return { name: "focus", settle, wander: 1 - settle, glow: settle * 0.35 };
  }
  if (t < PHASE_ENDS.glow) {
    return { name: "glow", settle: 1, wander: 0, glow: 1 };
  }
  const released = smoothstep(PHASE_ENDS.glow, 1, t);
  return { name: "release", settle: 1 - released, wander: released, glow: 1 - released };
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

export function burstFade(elapsedMs: number, durationMs = BURST_MS): number {
  return clamp01(1 - elapsedMs / durationMs);
}
