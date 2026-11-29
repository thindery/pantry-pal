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
  tx: number;
  ty: number;
  size: number;
  hue: number;
  seed: number;
};

const CYCLE_MS = 4200;
const ANALYZE_MAX = 200;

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

export function ReceiptScanOverlay({ imageSrc, imageRef }: ReceiptScanOverlayProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const reduced = prefersReducedMotion();

  useEffect(() => {
    const canvas = canvasRef.current;
    const img = imageRef.current;
    if (canvas == null || img == null) return;

    let cancelled = false;
    let frame = 0;
    let anchors: AnchorPoint[] = fallbackReceiptAnchors();
    const particles: Particle[] = [];
    const mobile = typeof window !== "undefined" && window.innerWidth < 640;
    const count = reduced ? 36 : mobile ? 32 : 52;

    const seedParticles = (rect: { x: number; y: number; width: number; height: number }) => {
      particles.length = 0;
      for (let i = 0; i < count; i += 1) {
        const target = anchors[i % anchors.length];
        particles.push({
          x: rect.x + Math.random() * rect.width,
          y: rect.y + Math.random() * rect.height,
          tx: target.x,
          ty: target.y,
          size: 1.4 + Math.random() * 1.8,
          hue: 0.45 + Math.random() * 0.25,
          seed: Math.random() * Math.PI * 2,
        });
      }
    };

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
      const rect = containedImageRect(imgBox.width, imgBox.height, naturalW, naturalH);
      return {
        dpr,
        cssW: w,
        cssH: h,
        rect: {
          x: imgBox.left - box.left + rect.x,
          y: imgBox.top - box.top + rect.y,
          width: rect.width,
          height: rect.height,
        },
      };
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
        frame = window.requestAnimationFrame(drawFrame);
        return;
      }
      const ctx = canvas.getContext("2d");
      if (ctx == null) return;
      const { dpr, cssW, cssH, rect } = measure();
      if (particles.length === 0) seedParticles(rect);

      const cycle = (now % CYCLE_MS) / CYCLE_MS;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, cssW, cssH);

      ctx.fillStyle = "rgba(2, 18, 12, 0.18)";
      ctx.fillRect(rect.x, rect.y, rect.width, rect.height);

      // Soft sweep, very faint, so the particles stay the main cue.
      const sweepY = rect.y + (cycle * 1.15 % 1) * rect.height;
      const sweep = ctx.createLinearGradient(0, sweepY - 18, 0, sweepY + 18);
      sweep.addColorStop(0, "rgba(110, 231, 183, 0)");
      sweep.addColorStop(0.5, "rgba(167, 243, 208, 0.16)");
      sweep.addColorStop(1, "rgba(110, 231, 183, 0)");
      ctx.fillStyle = sweep;
      ctx.fillRect(rect.x, sweepY - 18, rect.width, 36);

      for (let i = 0; i < particles.length; i += 1) {
        const p = particles[i];
        const targetX = rect.x + p.tx * rect.width;
        const targetY = rect.y + p.ty * rect.height;
        const wanderX =
          rect.x +
          ((Math.sin(now / 700 + p.seed) + 1) / 2) * rect.width;
        const wanderY =
          rect.y +
          ((Math.cos(now / 830 + p.seed * 1.3) + 1) / 2) * rect.height;

        let destX: number;
        let destY: number;
        let snap = 0;
        if (cycle < 0.22) {
          destX = wanderX;
          destY = wanderY;
          snap = easeInOutCubic(cycle / 0.22);
        } else if (cycle < 0.78) {
          destX = targetX;
          destY = targetY;
          snap = easeInOutCubic((cycle - 0.22) / 0.56);
        } else {
          // Drift on the form, then ease back toward a wander so the loop feels alive.
          const drift = (cycle - 0.78) / 0.22;
          destX = targetX + Math.sin(now / 260 + p.seed) * 5;
          destY = targetY + Math.cos(now / 300 + p.seed) * 5;
          if (drift > 0.55) {
            const out = easeInOutCubic((drift - 0.55) / 0.45);
            destX = destX + (wanderX - destX) * out;
            destY = destY + (wanderY - destY) * out;
            snap = 1;
          } else {
            snap = 1;
          }
        }

        p.x += (destX - p.x) * (0.08 + snap * 0.18);
        p.y += (destY - p.y) * (0.08 + snap * 0.18);

        const pulse = 0.7 + Math.sin(now / 220 + p.seed) * 0.3;
        ctx.beginPath();
        ctx.shadowColor = `hsla(${160 + p.hue * 30}, 90%, 65%, 0.95)`;
        ctx.shadowBlur = 10 * pulse;
        ctx.fillStyle = `hsla(${155 + p.hue * 25}, 100%, 88%, ${0.75 + pulse * 0.2})`;
        ctx.arc(p.x, p.y, p.size * pulse, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.shadowBlur = 0;

      // Reassign a few targets each cycle so the swarm keeps tracing new edges.
      if (now % CYCLE_MS < 20) {
        for (let i = 0; i < particles.length; i += 3) {
          const target = anchors[Math.floor(Math.random() * anchors.length)];
          particles[i].tx = target.x;
          particles[i].ty = target.y;
        }
      }

      frame = window.requestAnimationFrame(drawFrame);
    };

    const start = () => {
      if (cancelled) return;
      anchors = analyzeAnchors(img);
      const { rect } = measure();
      seedParticles(rect);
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
      <div className="absolute inset-x-0 bottom-0 flex justify-center pb-3 pt-8 bg-gradient-to-t from-slate-950/55 to-transparent">
        <p className="rounded-full bg-emerald-950/70 px-4 py-1.5 text-sm font-semibold text-emerald-50 shadow-sm backdrop-blur-sm">
          Reading your receipt…
        </p>
      </div>
    </div>
  );
}
