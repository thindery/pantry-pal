"use client";

import React, { useEffect, useRef } from "react";
import {
  containedImageRect,
  fallbackReceiptAnchors,
  sampleReceiptAnchors,
  type AnchorPoint,
} from "@/lib/receipt-scan-anchors";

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

const CYCLE_MS = 6400;
const ANALYZE_MAX = 200;
const FLOCKS = 3;

function prefersReducedMotion(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return false;
  }
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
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

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function clamp(t: number, a: number, b: number): number {
  return Math.max(a, Math.min(b, t));
}

export function ReceiptScanOverlay({ imageSrc, imageRef }: ReceiptScanOverlayProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const reduced = prefersReducedMotion();

  useEffect(() => {
    const canvas = canvasRef.current;
    const img = imageRef.current;
    if (canvas == null || img == null) return;

    let cancelled = false;
    let frame = 0;
    let lastTs = 0;
    let anchors: AnchorPoint[] = fallbackReceiptAnchors();
    const particles: Particle[] = [];
    const attractors: Attractor[] = [];
    const mobile = typeof window !== "undefined" && window.innerWidth < 640;
    const count = reduced ? 36 : mobile ? 36 : 60;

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
        },
      };
    };

    const seed = (rect: { x: number; y: number; width: number; height: number }) => {
      particles.length = 0;
      attractors.length = 0;
      const cx = rect.x + rect.width / 2;
      const cy = rect.y + rect.height / 2;
      const baseR = Math.min(rect.width, rect.height) * 0.42;
      for (let f = 0; f < FLOCKS; f += 1) {
        attractors.push({
          angle: (Math.PI * 2 * f) / FLOCKS,
          speed: (f % 2 === 0 ? 1 : -1) * (0.55 + f * 0.12),
          orbitR: baseR * (0.85 + f * 0.12),
          phase: f * 1.7,
          flock: f,
          x: cx,
          y: cy,
        });
      }
      for (let i = 0; i < count; i += 1) {
        const flock = i % FLOCKS;
        const a = attractors[flock];
        const spread = 18 + Math.random() * 26;
        const ang = Math.random() * Math.PI * 2;
        particles.push({
          x: a.x + Math.cos(ang) * spread,
          y: a.y + Math.sin(ang) * spread,
          vx: (Math.random() - 0.5) * 20,
          vy: (Math.random() - 0.5) * 20,
          flock,
          size: 1.4 + Math.random() * 1.8,
          hue: 0.35 + flock * 0.12 + Math.random() * 0.1,
          seed: Math.random() * Math.PI * 2,
        });
      }
    };

    const updateAttractors = (
      rect: { x: number; y: number; width: number; height: number },
      now: number,
      dt: number,
    ) => {
      const cycle = (now % CYCLE_MS) / CYCLE_MS;
      const cx = rect.x + rect.width / 2;
      const cy = rect.y + rect.height / 2;
      // 0–0.38 orbit around the receipt, 0.38–0.72 converge and hold the shape, then disperse.
      let converge = 0;
      if (cycle < 0.38) {
        converge = 0;
      } else if (cycle < 0.52) {
        converge = easeInOutCubic((cycle - 0.38) / 0.14);
      } else if (cycle < 0.72) {
        converge = 1;
      } else {
        converge = 1 - easeInOutCubic((cycle - 0.72) / 0.28);
      }
      for (const a of attractors) {
        a.angle += a.speed * dt;
        const wobble = 1 + 0.12 * Math.sin(now / 900 + a.phase);
        const ox = cx + Math.cos(a.angle) * a.orbitR * wobble * (rect.width / Math.max(rect.height, 1) * 0.35 + 0.85);
        const oy = cy + Math.sin(a.angle * 1.15 + a.phase) * a.orbitR * wobble * (rect.height / Math.max(rect.width, 1) * 0.25 + 0.9);
        // While converged, each flock slowly tours different edge points.
        const n = Math.max(anchors.length, 1);
        const tour = anchors[(a.flock * 17 + Math.floor((now / 700) % n)) % n];
        const shapeX = rect.x + (tour?.x ?? 0.5) * rect.width;
        const shapeY = rect.y + (tour?.y ?? 0.5) * rect.height;
        const holdX = shapeX + Math.cos(now / 320 + a.phase) * 10;
        const holdY = shapeY + Math.sin(now / 280 + a.phase) * 10;
        a.x = ox + (holdX - ox) * converge;
        a.y = oy + (holdY - oy) * converge;
      }
      return converge;
    };

    const drawStatic = () => {
      const ctx = canvas.getContext("2d");
      if (ctx == null) return;
      const { dpr, cssW, cssH, rect } = measure();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, cssW, cssH);
      ctx.fillStyle = "rgba(2, 18, 12, 0.22)";
      ctx.fillRect(rect.x, rect.y, rect.width, rect.height);
      for (const p of anchors) {
        const x = rect.x + p.x * rect.width;
        const y = rect.y + p.y * rect.height;
        ctx.beginPath();
        ctx.fillStyle = "rgba(167, 243, 208, 0.85)";
        ctx.shadowColor = "rgba(52, 211, 153, 0.9)";
        ctx.shadowBlur = 8;
        ctx.arc(x, y, 1.8, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.shadowBlur = 0;
    };

    const drawFrame = (now: number) => {
      if (cancelled) return;
      if (typeof document !== "undefined" && document.hidden) {
        lastTs = now;
        frame = window.requestAnimationFrame(drawFrame);
        return;
      }
      const ctx = canvas.getContext("2d");
      if (ctx == null) return;
      const { dpr, cssW, cssH, rect } = measure();
      if (particles.length === 0) seed(rect);
      const dt = lastTs ? clamp((now - lastTs) / 1000, 0.008, 0.04) : 0.016;
      lastTs = now;
      const converge = updateAttractors(rect, now, dt);

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, cssW, cssH);
      ctx.fillStyle = "rgba(2, 18, 12, 0.16)";
      ctx.fillRect(rect.x, rect.y, rect.width, rect.height);

      const midX = rect.x + rect.width / 2;
      const midY = rect.y + rect.height / 2;

      for (const p of particles) {
        const a = attractors[p.flock];
        const dx = a.x - p.x;
        const dy = a.y - p.y;
        const dist = Math.hypot(dx, dy) || 1;
        const pull = (0.9 + converge * 0.8) * dist;
        // Spring toward the flock attractor, plus a perpendicular swirl.
        p.vx += (dx / dist) * pull * dt * 3.2;
        p.vy += (dy / dist) * pull * dt * 3.2;
        const swirl = (0.7 + (1 - converge) * 1.1) * a.speed;
        p.vx += (-dy / dist) * swirl * 18 * dt;
        p.vy += (dx / dist) * swirl * 18 * dt;
        // Mild cohesion to the receipt center so flocks stay on the photo.
        p.vx += (midX - p.x) * 0.15 * dt;
        p.vy += (midY - p.y) * 0.15 * dt;
        p.vx *= 0.92;
        p.vy *= 0.92;
        p.x += p.vx * dt * 60;
        p.y += p.vy * dt * 60;

        const pulse = 0.7 + Math.sin(now / 200 + p.seed) * 0.3;
        ctx.beginPath();
        ctx.shadowColor = `hsla(${160 + p.hue * 30}, 90%, 65%, 0.95)`;
        ctx.shadowBlur = 10 * pulse;
        ctx.fillStyle = `hsla(${155 + p.hue * 25}, 100%, 88%, ${0.72 + pulse * 0.22})`;
        ctx.arc(p.x, p.y, p.size * pulse, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.shadowBlur = 0;
      frame = window.requestAnimationFrame(drawFrame);
    };

    const start = () => {
      if (cancelled) return;
      anchors = analyzeAnchors(img);
      const { rect } = measure();
      seed(rect);
      if (reduced) {
        drawStatic();
        return;
      }
      frame = window.requestAnimationFrame(drawFrame);
    };

    if (img.complete && img.naturalWidth > 0) {
      start();
    } else {
      img.addEventListener("load", start);
    }

    const onResize = () => {
      if (reduced) drawStatic();
    };
    window.addEventListener("resize", onResize);

    return () => {
      cancelled = true;
      img.removeEventListener("load", start);
      window.removeEventListener("resize", onResize);
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, [imageSrc, imageRef, reduced]);

  return (
    <div className="pointer-events-none absolute inset-0">
      <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" />
      <div className="absolute inset-x-0 bottom-0 flex justify-center bg-gradient-to-t from-slate-950/55 to-transparent pb-3 pt-8">
        <p className="rounded-full bg-emerald-950/70 px-4 py-1.5 text-sm font-semibold text-emerald-50 shadow-sm backdrop-blur-sm">
          Reading your receipt…
        </p>
      </div>
    </div>
  );
}
