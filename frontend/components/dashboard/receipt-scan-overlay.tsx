"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  containedImageRect,
  fallbackReceiptAnchors,
  sampleReceiptAnchors,
  type AnchorPoint,
} from "@/lib/receipt-scan-anchors";
import {
  MIN_SPEED,
  SCAN_CYCLE_MS,
  TRAIL_LENGTH,
  enforceMinSpeed,
  motionPhase,
  spawnOnEdge,
  type Rect,
} from "@/lib/receipt-scan-motion";

interface ReceiptScanOverlayProps {
  imageSrc: string;
  imageRef: React.RefObject<HTMLImageElement | null>;
}

type Particle = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  flock: number;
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
  row: number;
};

const ANALYZE_MAX = 200;
const FLOCKS = 3;

function usePrefersReducedMotion(): boolean {
  // Default false so we never start in the static "dots on text" path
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

export function ReceiptScanOverlay({ imageSrc, imageRef }: ReceiptScanOverlayProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const reduced = usePrefersReducedMotion();

  useEffect(() => {
    const canvas = canvasRef.current;
    const img = imageRef.current;
    if (canvas == null || img == null) return;

    // Reduced motion: a pulsing label only. Frozen dots on the receipt look broken,
    // so we do not draw a static particle field.
    if (reduced) return;

    let cancelled = false;
    let frame = 0;
    let lastTs = 0;
    let anchors: AnchorPoint[] = fallbackReceiptAnchors();
    const particles: Particle[] = [];
    const attractors: Attractor[] = [];
    const mobile = window.innerWidth < 640;
    const count = mobile ? 34 : 56;

    const measure = () => {
      const box = canvas.getBoundingClientRect();
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const w = Math.max(1, Math.round(box.width));
      const h = Math.max(1, Math.round(box.height));
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
        canvas.style.width = `${w}px`;
        canvas.style.height = `${h}px`;
      }
      const naturalW = img.naturalWidth || w;
      const naturalH = img.naturalHeight || h;
      const imgBox = img.getBoundingClientRect();
      const contained = containedImageRect(imgBox.width, imgBox.height, naturalW, naturalH);
      return {
        dpr,
        cssW: w,
        cssH: h,
        rect: {
          x: imgBox.left - box.left + contained.x,
          y: imgBox.top - box.top + contained.y,
          width: contained.width,
          height: contained.height,
        } satisfies Rect,
      };
    };

    const makeParticle = (rect: Rect, flock: number): Particle => {
      const spawn = spawnOnEdge(rect, Math.random);
      return {
        ...spawn,
        flock,
        size: 1.5 + Math.random() * 2,
        hue: 0.35 + flock * 0.12 + Math.random() * 0.1,
        seed: Math.random() * Math.PI * 2,
        age: 0,
        life: 2.2 + Math.random() * 2.8,
        trail: [],
      };
    };

    const seed = (rect: Rect) => {
      particles.length = 0;
      attractors.length = 0;
      const cx = rect.x + rect.width / 2;
      const cy = rect.y + rect.height / 2;
      const baseR = Math.min(rect.width, rect.height) * 0.4;
      for (let f = 0; f < FLOCKS; f += 1) {
        attractors.push({
          angle: (Math.PI * 2 * f) / FLOCKS,
          speed: (f % 2 === 0 ? 1 : -1) * (0.9 + f * 0.18),
          orbitR: baseR * (0.8 + f * 0.14),
          phase: f * 1.7,
          flock: f,
          x: cx,
          y: cy,
          row: f,
        });
      }
      for (let i = 0; i < count; i += 1) {
        particles.push(makeParticle(rect, i % FLOCKS));
      }
    };

    const updateAttractors = (rect: Rect, now: number, dt: number) => {
      const phase = motionPhase((now % SCAN_CYCLE_MS) / SCAN_CYCLE_MS);
      const cx = rect.x + rect.width / 2;
      const cy = rect.y + rect.height / 2;
      const n = Math.max(anchors.length, 1);
      for (const a of attractors) {
        a.angle += a.speed * dt * (1.15 + phase.wander * 0.6);
        const wobble = 1 + 0.18 * Math.sin(now / 700 + a.phase);
        const ox =
          cx +
          Math.cos(a.angle) *
            a.orbitR *
            wobble *
            (rect.width / Math.max(rect.height, 1) * 0.35 + 0.85);
        const oy =
          cy +
          Math.sin(a.angle * 1.2 + a.phase) *
            a.orbitR *
            wobble *
            (rect.height / Math.max(rect.width, 1) * 0.25 + 0.9);
        // Brief cluster: tour a text-row anchor, then drift to the next region.
        a.row = a.flock * 17 + Math.floor(now / 900);
        const tour = anchors[a.row % n];
        const next = anchors[(a.row + 8) % n];
        const blend = (now / 900) % 1;
        const tx = rect.x + ((tour?.x ?? 0.5) * (1 - blend) + (next?.x ?? 0.5) * blend) * rect.width;
        const ty = rect.y + ((tour?.y ?? 0.5) * (1 - blend) + (next?.y ?? 0.5) * blend) * rect.height;
        const holdX = tx + Math.cos(now / 220 + a.phase) * 16;
        const holdY = ty + Math.sin(now / 190 + a.phase) * 16;
        a.x = ox + (holdX - ox) * phase.cluster;
        a.y = oy + (holdY - oy) * phase.cluster;
      }
      return phase;
    };

    const drawFrame = (now: number) => {
      if (cancelled) return;
      frame = window.requestAnimationFrame(drawFrame);
      if (document.hidden) {
        lastTs = now;
        return;
      }
      const ctx = canvas.getContext("2d");
      if (ctx == null) return;
      const { dpr, cssW, cssH, rect } = measure();
      if (rect.width < 4 || rect.height < 4) return;
      if (particles.length === 0) seed(rect);
      const dt = lastTs ? clamp((now - lastTs) / 1000, 0.008, 0.04) : 0.016;
      lastTs = now;
      const phase = updateAttractors(rect, now, dt);

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, cssW, cssH);
      ctx.fillStyle = "rgba(2, 18, 12, 0.12)";
      ctx.fillRect(rect.x, rect.y, rect.width, rect.height);

      const midX = rect.x + rect.width / 2;
      const midY = rect.y + rect.height / 2;

      for (let i = 0; i < particles.length; i += 1) {
        const p = particles[i];
        p.age += dt;
        if (p.age > p.life) {
          particles[i] = makeParticle(rect, p.flock);
          continue;
        }

        const a = attractors[p.flock];
        const dx = a.x - p.x;
        const dy = a.y - p.y;
        const dist = Math.hypot(dx, dy) || 1;
        const pull = (0.55 + phase.cluster * 0.9) * Math.min(dist, 140);
        p.vx += (dx / dist) * pull * dt * 2.4;
        p.vy += (dy / dist) * pull * dt * 2.4;
        const swirl = (1.1 + phase.wander * 1.4) * a.speed;
        p.vx += (-dy / dist) * swirl * 28 * dt;
        p.vy += (dx / dist) * swirl * 28 * dt;
        // Wander noise — always searching, never parked.
        p.vx += Math.sin(now / 180 + p.seed) * 70 * dt * phase.wander;
        p.vy += Math.cos(now / 160 + p.seed * 1.3) * 70 * dt * phase.wander;
        p.vx += (midX - p.x) * 0.12 * dt;
        p.vy += (midY - p.y) * 0.12 * dt;
        p.vx *= 0.965;
        p.vy *= 0.965;
        const limited = enforceMinSpeed(p.vx, p.vy, MIN_SPEED * (0.7 + phase.wander * 0.5));
        p.vx = limited.vx;
        p.vy = limited.vy;
        p.x += p.vx * dt;
        p.y += p.vy * dt;

        p.trail.push({ x: p.x, y: p.y });
        if (p.trail.length > TRAIL_LENGTH) p.trail.shift();

        // Recycle if it drifts too far from the receipt.
        const margin = 28;
        if (
          p.x < rect.x - margin ||
          p.x > rect.x + rect.width + margin ||
          p.y < rect.y - margin ||
          p.y > rect.y + rect.height + margin
        ) {
          particles[i] = makeParticle(rect, p.flock);
          continue;
        }

        const birth = Math.min(1, p.age / 0.25);
        const fade = Math.min(1, (p.life - p.age) / 0.35);
        const twinkle = 0.55 + Math.sin(now / 120 + p.seed) * 0.35 + Math.sin(now / 70 + p.seed * 2) * 0.15;
        const alpha = 0.55 + twinkle * 0.4;
        const lifeAlpha = birth * fade;

        // Soft glow trails: fading discs, no shadowBlur (expensive on mobile Chrome).
        for (let t = 0; t < p.trail.length; t += 1) {
          const point = p.trail[t];
          const trailA = ((t + 1) / p.trail.length) * 0.35 * lifeAlpha;
          const trailR = p.size * (0.5 + t / p.trail.length) * (0.8 + twinkle * 0.3);
          ctx.beginPath();
          ctx.fillStyle = `hsla(${155 + p.hue * 25}, 100%, 70%, ${trailA})`;
          ctx.arc(point.x, point.y, trailR * 2.2, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.beginPath();
        ctx.fillStyle = `hsla(${155 + p.hue * 25}, 100%, 82%, ${0.22 * lifeAlpha})`;
        ctx.arc(p.x, p.y, p.size * 3.2 * twinkle, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.fillStyle = `hsla(${155 + p.hue * 25}, 100%, 92%, ${alpha * lifeAlpha})`;
        ctx.arc(p.x, p.y, p.size * (0.85 + twinkle * 0.4), 0, Math.PI * 2);
        ctx.fill();
      }
    };

    const start = () => {
      if (cancelled) return;
      if (img.naturalWidth > 0) {
        anchors = analyzeAnchors(img);
      }
      const { rect } = measure();
      seed(rect);
      lastTs = 0;
      frame = window.requestAnimationFrame(drawFrame);
    };

    if (img.complete && img.naturalWidth > 0) {
      start();
    } else {
      img.addEventListener("load", start);
    }

    return () => {
      cancelled = true;
      img.removeEventListener("load", start);
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, [imageSrc, imageRef, reduced]);

  return (
    <div className="pointer-events-none absolute inset-0">
      {!reduced && <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" />}
      <div className="absolute inset-x-0 bottom-0 flex justify-center bg-gradient-to-t from-slate-950/55 to-transparent pb-3 pt-8">
        <p className="rounded-full bg-emerald-950/70 px-4 py-1.5 text-sm font-semibold text-emerald-50 shadow-sm backdrop-blur-sm">
          Reading your receipt…
        </p>
      </div>
    </div>
  );
}
