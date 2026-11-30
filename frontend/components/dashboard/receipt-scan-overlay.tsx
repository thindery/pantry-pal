"use client";

import React, { useEffect, useRef } from "react";
import {
  fallbackReceiptAnchors,
  sampleReceiptAnchors,
  type AnchorPoint,
} from "@/lib/receipt-scan-anchors";
import { imageContentFrame, type Box } from "@/lib/receipt-scan-motion";

interface ReceiptScanOverlayProps {
  imageSrc: string;
  imageRef: React.RefObject<HTMLImageElement | null>;
}

const ANALYZE_MAX = 800;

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

function clientBox(el: Element): Box {
  const r = el.getBoundingClientRect();
  return { x: r.left, y: r.top, width: r.width, height: r.height };
}

function applyFrameStyle(frame: HTMLElement, box: Box): void {
  frame.style.left = `${box.x}px`;
  frame.style.top = `${box.y}px`;
  frame.style.width = `${box.width}px`;
  frame.style.height = `${box.height}px`;
}

/**
 * PP-257-style static dots on sampled text rows and edges, clipped to the
 * receipt image's object-fit:contain content rect (PP-263 positioning).
 * No wander, orbit, hunt, or loop — dots sit still for the whole pending scan.
 */
export function ReceiptScanOverlay({ imageSrc, imageRef }: ReceiptScanOverlayProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const root = rootRef.current;
    const frame = frameRef.current;
    const canvas = canvasRef.current;
    const img = imageRef.current;
    if (root == null || frame == null || canvas == null || img == null) return;

    let cancelled = false;
    let anchors: AnchorPoint[] = fallbackReceiptAnchors();

    const drawStatic = () => {
      if (cancelled) return;
      const naturalW = img.naturalWidth;
      const naturalH = img.naturalHeight;
      const content = imageContentFrame(clientBox(root), clientBox(img), naturalW, naturalH);
      const width = Math.max(0, content.width);
      const height = Math.max(0, content.height);
      applyFrameStyle(frame, { x: content.x, y: content.y, width, height });
      if (width < 4 || height < 4) return;

      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const pixelW = Math.max(1, Math.round(width * dpr));
      const pixelH = Math.max(1, Math.round(height * dpr));
      if (canvas.width !== pixelW || canvas.height !== pixelH) {
        canvas.width = pixelW;
        canvas.height = pixelH;
      }
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;

      const ctx = canvas.getContext("2d");
      if (ctx == null) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, width, height);
      ctx.clip();
      ctx.fillStyle = "rgba(2, 18, 12, 0.22)";
      ctx.fillRect(0, 0, width, height);
      for (const point of anchors) {
        const x = point.x * width;
        const y = point.y * height;
        ctx.beginPath();
        ctx.fillStyle = "rgba(167, 243, 208, 0.85)";
        ctx.shadowColor = "rgba(52, 211, 153, 0.9)";
        ctx.shadowBlur = 8;
        ctx.arc(x, y, 1.8, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.shadowBlur = 0;
      ctx.restore();
    };

    const start = () => {
      if (cancelled) return;
      if (img.naturalWidth > 0) {
        anchors = analyzeAnchors(img);
      }
      drawStatic();
    };

    if (img.complete && img.naturalWidth > 0) {
      start();
    } else {
      img.addEventListener("load", start);
    }

    const ro = new ResizeObserver(() => {
      if (!cancelled) drawStatic();
    });
    ro.observe(img);
    ro.observe(root);

    return () => {
      cancelled = true;
      img.removeEventListener("load", start);
      ro.disconnect();
    };
  }, [imageSrc, imageRef]);

  return (
    <div ref={rootRef} className="pointer-events-none absolute inset-0">
      <div
        ref={frameRef}
        data-testid="receipt-scan-frame"
        className="absolute overflow-hidden"
      >
        <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" />
      </div>
      <div className="absolute inset-x-0 bottom-0 flex justify-center pb-3 pt-8 bg-gradient-to-t from-slate-950/55 to-transparent">
        <p className="rounded-full bg-emerald-950/70 px-4 py-1.5 text-sm font-semibold text-emerald-50 shadow-sm backdrop-blur-sm">
          Reading your receipt…
        </p>
      </div>
    </div>
  );
}
