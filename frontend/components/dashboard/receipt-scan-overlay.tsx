"use client";

import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  fallbackReceiptAnchors,
  sampleReceiptAnchors,
  type AnchorPoint,
} from "@/lib/receipt-scan-anchors";
import {
  BURST_MS,
  MIN_SPEED,
  SCAN_CYCLE_MS,
  TRAIL_LENGTH,
  burstFade,
  clampToFrame,
  enforceMinSpeed,
  imageContentFrame,
  spawnOnEdge,
  motionPhase,
  type Rect,
} from "@/lib/receipt-scan-motion";

interface ReceiptScanOverlayProps {
  imageSrc: string;
  imageRef: React.RefObject<HTMLImageElement | null>;
  /** Flip true when the scan result arrives so the overlay can burst / fade out. */
  finishing?: boolean;
  onFinished?: () => void;
}

type Particle = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  flock: number;
  anchor: number;
  size: number;
  hue: number;
  seed: number;
  age: number;
  life: number;
  trail: { x: number; y: number }[];
};

type Attractor = {
  angle: number;
  speed: number;
  orbitR: number;
  phase: number;
  flock: number;
  x: number;
  y: number;
};

const ANALYZE_MAX = 800;
const FLOCKS = 3;

function usePrefersReducedMotion(): boolean {
  // Default false so we never start in a frozen "dots on text" path
  // unless the browser actually confirms reduced motion after mount.
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    if (typeof window.matchMedia !== "function") return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReduced(mq.matches === true);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);
  return reduced;
}

function analyzeAnchors(image: HTMLImageElement): AnchorPoint[] {
  const canvas = document.createElement("canvas");
  const scale = Math.min(1, ANALYZE_MAX / Math.max(image.naturalWidth, image.naturalHeight));
  canvas.width = Math.max(4, Math.round(image.naturalWidth * scale));
  canvas.height = Math.max(4, Math.round(image.naturalHeight * scale));
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (ctx == null) return fallbackReceiptAnchors();
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
  try {
    return sampleReceiptAnchors(
      ctx.getImageData(0, 0, canvas.width, canvas.height),
      120,
    );
  } catch {
    return fallbackReceiptAnchors();
  }
}

function clamp(t: number, a: number, b: number): number {
  return Math.max(a, Math.min(b, t));
}

function clientBox(el: Element): { x: number; y: number; width: number; height: number } {
  const r = el.getBoundingClientRect();
  return { x: r.left, y: r.top, width: r.width, height: r.height };
}

function applyFrameStyle(frame: HTMLElement, box: Rect): void {
  frame.style.left = `${box.x}px`;
  frame.style.top = `${box.y}px`;
  frame.style.width = `${box.width}px`;
  frame.style.height = `${box.height}px`;
}

function anchorXY(anchors: AnchorPoint[], index: number, width: number, height: number): { x: number; y: number } {
  const n = Math.max(anchors.length, 1);
  const a = anchors[((index % n) + n) % n] ?? { x: 0.5, y: 0.5 };
  return { x: a.x * width, y: a.y * height };
}

export function ReceiptScanOverlay({
  imageSrc,
  imageRef,
  finishing = false,
  onFinished,
}: ReceiptScanOverlayProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const reduced = usePrefersReducedMotion();
  const finishingRef = useRef(finishing);
  const onFinishedRef = useRef(onFinished);
  useLayoutEffect(() => {
    finishingRef.current = finishing;
    onFinishedRef.current = onFinished;
  }, [finishing, onFinished]);

  useEffect(() => {
    if (reduced && finishing) {
      onFinishedRef.current?.();
    }
  }, [reduced, finishing]);

  useEffect(() => {
    const root = rootRef.current;
    const frame = frameRef.current;
    const canvas = canvasRef.current;
    const img = imageRef.current;
    if (root == null || frame == null || canvas == null || img == null) return;
    if (reduced) return;

    let cancelled = false;
    let raf = 0;
    let lastTs = 0;
    let cycleStartedAt = 0;
    let burstStartedAt = 0;
    let finishedNotified = false;
    let anchors: AnchorPoint[] = fallbackReceiptAnchors();
    const particles: Particle[] = [];
    const attractors: Attractor[] = [];
    const mobile = window.innerWidth < 640;
    const count = mobile ? 34 : 56;

    const notifyFinished = () => {
      if (finishedNotified) return;
      finishedNotified = true;
      onFinishedRef.current?.();
    };

    const measure = () => {
      const naturalW = img.naturalWidth;
      const naturalH = img.naturalHeight;
      const content = imageContentFrame(clientBox(root), clientBox(img), naturalW, naturalH);
      const width = Math.max(0, content.width);
      const height = Math.max(0, content.height);
      applyFrameStyle(frame, { x: content.x, y: content.y, width, height });
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const pixelW = Math.max(1, Math.round(width * dpr));
      const pixelH = Math.max(1, Math.round(height * dpr));
      if (canvas.width !== pixelW || canvas.height !== pixelH) {
        canvas.width = pixelW;
        canvas.height = pixelH;
      }
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      return { dpr, width, height };
    };

    const makeParticle = (width: number, height: number, flock: number, index: number): Particle => {
      const spawn = spawnOnEdge({ x: 0, y: 0, width, height }, Math.random);
      const clamped = clampToFrame(spawn.x, spawn.y, width, height);
      return {
        ...spawn,
        x: clamped.x,
        y: clamped.y,
        flock,
        anchor: index,
        size: 1.5 + Math.random() * 2,
        hue: 0.35 + flock * 0.12 + Math.random() * 0.1,
        seed: Math.random() * Math.PI * 2,
        age: 0,
        life: 2.2 + Math.random() * 2.8,
        trail: [],
      };
    };

    const seed = (width: number, height: number) => {
      particles.length = 0;
      attractors.length = 0;
      const cx = width / 2;
      const cy = height / 2;
      const baseR = Math.min(width, height) * 0.28;
      for (let f = 0; f < FLOCKS; f += 1) {
        attractors.push({
          angle: (Math.PI * 2 * f) / FLOCKS,
          speed: (f % 2 === 0 ? 1 : -1) * (0.9 + f * 0.18),
          orbitR: baseR * (0.85 + f * 0.12),
          phase: f * 1.7,
          flock: f,
          x: cx,
          y: cy,
        });
      }
      const nAnchors = Math.max(anchors.length, 1);
      for (let i = 0; i < count; i += 1) {
        particles.push(makeParticle(width, height, i % FLOCKS, Math.floor((i * nAnchors) / count)));
      }
    };

    const updateAttractors = (width: number, height: number, now: number, dt: number) => {
      const cx = width / 2;
      const cy = height / 2;
      for (const a of attractors) {
        a.angle += a.speed * dt * 1.35;
        const wobble = 1 + 0.12 * Math.sin(now / 700 + a.phase);
        const rawX = cx + Math.cos(a.angle) * a.orbitR * wobble;
        const rawY = cy + Math.sin(a.angle * 1.2 + a.phase) * a.orbitR * wobble;
        const held = clampToFrame(rawX, rawY, width, height, 8);
        a.x = held.x;
        a.y = held.y;
      }
    };

    const drawFrame = (now: number) => {
      if (cancelled) return;
      raf = window.requestAnimationFrame(drawFrame);
      if (document.hidden) {
        lastTs = now;
        return;
      }
      const ctx = canvas.getContext("2d");
      if (ctx == null) return;
      const { dpr, width, height } = measure();
      if (width < 4 || height < 4) return;
      if (particles.length === 0) seed(width, height);
      const dt = lastTs ? clamp((now - lastTs) / 1000, 0.008, 0.04) : 0.016;
      lastTs = now;

      if (finishingRef.current && burstStartedAt === 0) {
        burstStartedAt = now;
        const midX = width / 2;
        const midY = height / 2;
        for (const p of particles) {
          const bx = p.x - midX;
          const by = p.y - midY;
          const len = Math.hypot(bx, by) || 1;
          p.vx = (bx / len) * (140 + (p.seed % 1) * 80) + p.vx * 0.3;
          p.vy = (by / len) * (140 + (p.seed % 1) * 80) + p.vy * 0.3;
          p.life = p.age + 1;
        }
      }
      if (burstStartedAt > 0 && now - burstStartedAt >= BURST_MS) {
        notifyFinished();
      }

      const fade = burstStartedAt > 0 ? burstFade(now - burstStartedAt) : 1;
      if (cycleStartedAt === 0) cycleStartedAt = now;
      const phase =
        burstStartedAt > 0
          ? { name: "release" as const, settle: 0, wander: 1, glow: fade }
          : motionPhase(((now - cycleStartedAt) % SCAN_CYCLE_MS) / SCAN_CYCLE_MS);
      updateAttractors(width, height, now, dt);

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, width, height);
      ctx.clip();
      ctx.fillStyle = `rgba(2, 18, 12, ${0.08 * fade})`;
      ctx.fillRect(0, 0, width, height);

      const midX = width / 2;
      const midY = height / 2;

      for (let i = 0; i < particles.length; i += 1) {
        const p = particles[i];
        p.age += dt;
        if (burstStartedAt === 0 && p.age > p.life && phase.settle < 0.4) {
          particles[i] = makeParticle(width, height, p.flock, p.anchor);
          continue;
        }

        const flockAttractor = attractors[p.flock];
        const target = anchorXY(anchors, p.anchor, width, height);
        const huntX = flockAttractor.x;
        const huntY = flockAttractor.y;
        const aimX = huntX + (target.x - huntX) * phase.settle;
        const aimY = huntY + (target.y - huntY) * phase.settle;
        const dx = aimX - p.x;
        const dy = aimY - p.y;
        const dist = Math.hypot(dx, dy) || 1;

        if (burstStartedAt === 0) {
          const pull = (0.5 + phase.settle * 2.4) * Math.min(dist, 160);
          p.vx += (dx / dist) * pull * dt * 2.6;
          p.vy += (dy / dist) * pull * dt * 2.6;
          const swirl = (1.1 + phase.wander * 1.4) * flockAttractor.speed * phase.wander;
          p.vx += (-dy / dist) * swirl * 28 * dt;
          p.vy += (dx / dist) * swirl * 28 * dt;
          p.vx += Math.sin(now / 180 + p.seed) * 70 * dt * phase.wander;
          p.vy += Math.cos(now / 160 + p.seed * 1.3) * 70 * dt * phase.wander;
          p.vx += (midX - p.x) * 0.12 * dt * phase.wander;
          p.vy += (midY - p.y) * 0.12 * dt * phase.wander;
          p.vx *= 0.965 - phase.settle * 0.05;
          p.vy *= 0.965 - phase.settle * 0.05;
          if (phase.settle > 0.85) {
            const wobble = 1.6 * (0.6 + 0.4 * Math.sin(now / 180 + p.seed));
            const parked = clampToFrame(
              target.x + Math.cos(now / 240 + p.seed) * wobble * 0.6,
              target.y + Math.sin(now / 210 + p.seed * 1.1) * wobble * 0.6,
              width,
              height,
              2,
            );
            p.x = parked.x;
            p.y = parked.y;
            p.vx = 0;
            p.vy = 0;
          } else {
            if (phase.wander > 0.25) {
              const limited = enforceMinSpeed(p.vx, p.vy, MIN_SPEED * (0.7 + phase.wander * 0.5));
              p.vx = limited.vx;
              p.vy = limited.vy;
            }
            p.x += p.vx * dt;
            p.y += p.vy * dt;
            const inside = clampToFrame(p.x, p.y, width, height);
            if (inside.x !== p.x || inside.y !== p.y) {
              p.x = inside.x;
              p.y = inside.y;
              // Bounce back into the photo instead of escaping onto the page.
              if (p.x <= 0 || p.x >= width) p.vx *= -0.6;
              if (p.y <= 0 || p.y >= height) p.vy *= -0.6;
            }
          }
        } else {
          p.x += p.vx * dt;
          p.y += p.vy * dt;
        }

        p.trail.push({ x: p.x, y: p.y });
        if (p.trail.length > (burstStartedAt > 0 ? TRAIL_LENGTH + 3 : TRAIL_LENGTH)) p.trail.shift();

        if (burstStartedAt === 0 && (p.x < -1 || p.x > width + 1 || p.y < -1 || p.y > height + 1)) {
          particles[i] = makeParticle(width, height, p.flock, p.anchor);
          continue;
        }

        const birth = Math.min(1, p.age / 0.25);
        const fadeLife = burstStartedAt > 0 ? 1 : Math.min(1, (p.life - p.age) / 0.35);
        const twinkle =
          0.55 + Math.sin(now / 120 + p.seed) * 0.35 + Math.sin(now / 70 + p.seed * 2) * 0.15;
        const glowPulse = phase.glow * (0.55 + 0.45 * Math.sin(now / 200 + p.seed));
        const alpha = (0.55 + twinkle * 0.4 + glowPulse * 0.45) * fade;
        const lifeAlpha = birth * fadeLife * fade;

        for (let t = 0; t < p.trail.length; t += 1) {
          const point = p.trail[t];
          const trailA = ((t + 1) / p.trail.length) * (0.35 + glowPulse * 0.25) * lifeAlpha;
          const trailR = p.size * (0.5 + t / p.trail.length) * (0.8 + twinkle * 0.3);
          ctx.beginPath();
          ctx.fillStyle = `hsla(${155 + p.hue * 25}, 100%, 70%, ${trailA})`;
          ctx.arc(point.x, point.y, trailR * 2.2, 0, Math.PI * 2);
          ctx.fill();
        }
        const glowR = p.size * (3.2 + glowPulse * 3.6) * twinkle;
        ctx.beginPath();
        ctx.fillStyle = `hsla(${155 + p.hue * 25}, 100%, 82%, ${0.22 * lifeAlpha + glowPulse * 0.28 * fade})`;
        ctx.arc(p.x, p.y, glowR, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.fillStyle = `hsla(${155 + p.hue * 25}, 100%, 92%, ${alpha * lifeAlpha})`;
        ctx.arc(p.x, p.y, p.size * (0.85 + twinkle * 0.4 + glowPulse * 0.35), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    };

    const start = () => {
      if (cancelled) return;
      if (img.naturalWidth > 0) {
        anchors = analyzeAnchors(img);
      }
      const { width, height } = measure();
      seed(width, height);
      lastTs = 0;
      cycleStartedAt = 0;
      raf = window.requestAnimationFrame(drawFrame);
    };

    if (img.complete && img.naturalWidth > 0) {
      start();
    } else {
      img.addEventListener("load", start);
    }
    const ro = new ResizeObserver(() => {
      if (!cancelled) measure();
    });
    ro.observe(img);
    ro.observe(root);

    return () => {
      cancelled = true;
      img.removeEventListener("load", start);
      ro.disconnect();
      if (raf) window.cancelAnimationFrame(raf);
    };
  }, [imageSrc, imageRef, reduced]);

  return (
    <div ref={rootRef} className="pointer-events-none absolute inset-0">
      {!reduced && (
        <div
          ref={frameRef}
          data-testid="receipt-scan-frame"
          className="absolute overflow-hidden"
        >
          <canvas ref={canvasRef} className="block h-full w-full" />
        </div>
      )}
      <div className="absolute inset-x-0 bottom-0 flex justify-center bg-gradient-to-t from-slate-950/55 to-transparent pb-3 pt-8">
        <p className="rounded-full bg-emerald-950/70 px-4 py-1.5 text-sm font-semibold text-emerald-50 shadow-sm backdrop-blur-sm">
          Reading your receipt…
        </p>
      </div>
    </div>
  );
}
