/** Client-side receipt photo compression. No extra dependencies. */

export const RECEIPT_MAX_LONG_EDGE = 4000;
export const RECEIPT_JPEG_QUALITY = 0.85;
export const RECEIPT_MAX_INPUT_BYTES = 25 * 1024 * 1024;
export const RECEIPT_MAX_INPUT_MB = 25;

export function scaleToLongEdge(
  width: number,
  height: number,
  maxLongEdge: number = RECEIPT_MAX_LONG_EDGE,
): { width: number; height: number } {
  const longEdge = Math.max(width, height);
  if (longEdge <= maxLongEdge) {
    return { width, height };
  }
  const scale = maxLongEdge / longEdge;
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

export class ReceiptImageError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ReceiptImageError";
  }
}

async function loadBitmap(file: File): Promise<ImageBitmap> {
  try {
    return await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    return await createImageBitmap(file);
  }
}

function bitmapFromObjectUrl(file: File): Promise<{ width: number; height: number; draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void; revoke: () => void }> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      resolve({
        width: image.naturalWidth,
        height: image.naturalHeight,
        draw: (ctx, w, h) => {
          ctx.drawImage(image, 0, 0, w, h);
        },
        revoke: () => URL.revokeObjectURL(url),
      });
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new ReceiptImageError("Failed to read image file"));
    };
    image.src = url;
  });
}

/**
 * Downscale a receipt photo to a max long edge and JPEG-encode it.
 * Returns a preview data URL and the raw base64 payload for the API.
 */
export async function compressReceiptImage(
  file: File,
): Promise<{ dataUrl: string; base64: string }> {
  if (!file.type.startsWith("image/")) {
    throw new ReceiptImageError("Please select a valid image file");
  }
  if (file.size > RECEIPT_MAX_INPUT_BYTES) {
    throw new ReceiptImageError(
      `Image is too large. Max size is ${RECEIPT_MAX_INPUT_MB}MB`,
    );
  }

  let width: number;
  let height: number;
  let draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void;
  let cleanup: () => void = () => {};

  if (typeof createImageBitmap === "function") {
    const bitmap = await loadBitmap(file);
    width = bitmap.width;
    height = bitmap.height;
    draw = (ctx, w, h) => {
      ctx.drawImage(bitmap, 0, 0, w, h);
    };
    cleanup = () => bitmap.close();
  } else {
    const loaded = await bitmapFromObjectUrl(file);
    width = loaded.width;
    height = loaded.height;
    draw = loaded.draw;
    cleanup = loaded.revoke;
  }

  try {
    if (width < 1 || height < 1) {
      throw new ReceiptImageError("Failed to read image file");
    }
    const size = scaleToLongEdge(width, height);
    const canvas = document.createElement("canvas");
    canvas.width = size.width;
    canvas.height = size.height;
    const ctx = canvas.getContext("2d");
    if (ctx == null) {
      throw new ReceiptImageError("Couldn't process that image. Try another photo.");
    }
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    draw(ctx, size.width, size.height);
    const dataUrl = canvas.toDataURL("image/jpeg", RECEIPT_JPEG_QUALITY);
    const comma = dataUrl.indexOf(",");
    const base64 = comma >= 0 ? dataUrl.slice(comma + 1) : "";
    if (!base64) {
      throw new ReceiptImageError("Couldn't process that image. Try another photo.");
    }
    return { dataUrl, base64 };
  } finally {
    cleanup();
  }
}
