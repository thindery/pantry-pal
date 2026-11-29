import { describe, expect, it } from "vitest";
import {
  MIN_SPEED,
  enforceMinSpeed,
  motionPhase,
  spawnOnEdge,
} from "@/lib/receipt-scan-motion";

describe("motionPhase", () => {
  it("never enters a hold-still phase — wander stays above half", () => {
    for (let i = 0; i <= 100; i += 1) {
      const phase = motionPhase(i / 100);
      expect(phase.wander).toBeGreaterThan(0.5);
      expect(phase.cluster).toBeGreaterThanOrEqual(0);
      expect(phase.cluster).toBeLessThanOrEqual(1);
    }
  });

  it("clusters only in brief pulses, not most of the cycle", () => {
    let clustered = 0;
    const steps = 200;
    for (let i = 0; i < steps; i += 1) {
      if (motionPhase(i / steps).cluster > 0.5) clustered += 1;
    }
    expect(clustered / steps).toBeLessThan(0.35);
    expect(clustered).toBeGreaterThan(0);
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
  it("does not leave a nearly-stopped particle frozen", () => {
    const moved = enforceMinSpeed(0.2, -0.1);
    expect(Math.hypot(moved.vx, moved.vy)).toBeGreaterThanOrEqual(MIN_SPEED - 1e-6);
  });

  it("gives a parked particle a kick instead of leaving it at rest", () => {
    const moved = enforceMinSpeed(0, 0);
    expect(Math.hypot(moved.vx, moved.vy)).toBeGreaterThanOrEqual(MIN_SPEED - 1e-6);
  });
});
