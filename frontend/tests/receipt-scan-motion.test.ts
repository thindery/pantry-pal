import { describe, expect, it } from "vitest";
import {
  BURST_MS,
  MIN_SPEED,
  PHASE_ENDS,
  burstFade,
  clampToFrame,
  enforceMinSpeed,
  imageContentFrame,
  isInsideFrame,
  motionPhase,
  spawnOnEdge,
} from "@/lib/receipt-scan-motion";

describe("motionPhase", () => {
  it("follows hunt → focus → glow → release in one cycle", () => {
    expect(motionPhase(0).name).toBe("hunt");
    expect(motionPhase((PHASE_ENDS.hunt + PHASE_ENDS.focus) / 2).name).toBe("focus");
    expect(motionPhase((PHASE_ENDS.focus + PHASE_ENDS.glow) / 2).name).toBe("glow");
    expect(motionPhase((PHASE_ENDS.glow + 1) / 2).name).toBe("release");
  });

  it("hunts with full wander and no settle", () => {
    const phase = motionPhase(0.1);
    expect(phase.name).toBe("hunt");
    expect(phase.wander).toBe(1);
    expect(phase.settle).toBe(0);
    expect(phase.glow).toBe(0);
  });

  it("focus ramps settle up so dots converge onto text rows", () => {
    const early = motionPhase(PHASE_ENDS.hunt + 0.01);
    const late = motionPhase(PHASE_ENDS.focus - 0.01);
    expect(early.name).toBe("focus");
    expect(late.settle).toBeGreaterThan(early.settle);
    expect(late.wander).toBeLessThan(early.wander);
  });

  it("glow is fully settled with a pulsing glow, not a frozen park", () => {
    const phase = motionPhase((PHASE_ENDS.focus + PHASE_ENDS.glow) / 2);
    expect(phase.name).toBe("glow");
    expect(phase.settle).toBe(1);
    expect(phase.wander).toBe(0);
    expect(phase.glow).toBe(1);
  });

  it("release lifts off so the loop can hunt again", () => {
    const early = motionPhase(PHASE_ENDS.glow + 0.01);
    const late = motionPhase(0.99);
    expect(early.name).toBe("release");
    expect(late.wander).toBeGreaterThan(early.wander);
    expect(late.settle).toBeLessThan(early.settle);
  });
});

describe("spawnOnEdge", () => {
  const rect = { x: 10, y: 20, width: 100, height: 200 };

  it("spawns on an edge with an inward heading", () => {
    const values = [0.0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7];
    let i = 0;
    const rand = () => values[i++] ?? 0.5;
    const spawn = spawnOnEdge(rect, rand);
    const inwardX =
      (spawn.x <= rect.x && spawn.vx > 0) || (spawn.x >= rect.x + rect.width && spawn.vx < 0);
    const inwardY =
      (spawn.y <= rect.y && spawn.vy > 0) || (spawn.y >= rect.y + rect.height && spawn.vy < 0);
    expect(inwardX || inwardY).toBe(true);
    expect(Math.hypot(spawn.vx, spawn.vy)).toBeGreaterThan(0);
  });
});

describe("enforceMinSpeed", () => {
  it("does not leave a nearly-stopped particle frozen during hunt", () => {
    const moved = enforceMinSpeed(0.2, -0.1);
    expect(Math.hypot(moved.vx, moved.vy)).toBeGreaterThanOrEqual(MIN_SPEED - 1e-6);
  });

  it("gives a parked particle a kick instead of leaving it at rest", () => {
    const moved = enforceMinSpeed(0, 0);
    expect(Math.hypot(moved.vx, moved.vy)).toBeGreaterThanOrEqual(MIN_SPEED - 1e-6);
  });
});

describe("burstFade", () => {
  it("starts opaque and reaches zero at the burst duration", () => {
    expect(burstFade(0)).toBe(1);
    expect(burstFade(BURST_MS / 2)).toBeCloseTo(0.5, 5);
    expect(burstFade(BURST_MS)).toBe(0);
    expect(burstFade(BURST_MS + 50)).toBe(0);
  });
});

describe("imageContentFrame", () => {
  it("maps a letterboxed object-contain photo into the wrapper's local CSS pixels", () => {
    // Wrapper and img both 400x200; tall 100x200 photo is centered with side gutters.
    const wrapper = { x: 10, y: 50, width: 400, height: 200 };
    const img = { x: 10, y: 50, width: 400, height: 200 };
    const frame = imageContentFrame(wrapper, img, 100, 200);
    expect(frame.height).toBe(200);
    expect(frame.width).toBe(100);
    expect(frame.x).toBe(150);
    expect(frame.y).toBe(0);
  });

  it("subtracts the wrapper offset so page-space img rects don't leak into canvas space", () => {
    const wrapper = { x: 0, y: 300, width: 200, height: 100 };
    const img = { x: 0, y: 300, width: 200, height: 100 };
    const frame = imageContentFrame(wrapper, img, 200, 100);
    expect(frame).toEqual({ x: 0, y: 0, width: 200, height: 100 });
  });
});

describe("clampToFrame", () => {
  it("keeps points inside the photo, including a tiny inset", () => {
    expect(clampToFrame(-8, 50, 100, 80, 2)).toEqual({ x: 2, y: 50 });
    expect(clampToFrame(150, 200, 100, 80, 2)).toEqual({ x: 98, y: 78 });
    expect(isInsideFrame(0, 0, 100, 80)).toBe(true);
    expect(isInsideFrame(101, 0, 100, 80)).toBe(false);
    expect(isInsideFrame(50, 40, 100, 80)).toBe(true);
  });
});
