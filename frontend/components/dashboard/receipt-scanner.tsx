"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import type { ScanResult } from "@/types";
import { scanReceiptBackend, type ReceiptScanResult } from "@/services/apiService";
import { compressReceiptImage, ReceiptImageError } from "@/lib/compress-receipt-image";
import { ReceiptScanOverlay } from "@/components/dashboard/receipt-scan-overlay";
import { categoryIcon } from "@/lib/category-icons";
import { PriceBadge } from "@/components/dashboard/PriceBadge";
import { formatUsd, receiptDisplayPrice } from "@/lib/price-badge";
import { recordPriceObservations, savedFallbackZip } from "@/services/priceHistory";
import { useSubscription } from "@/services/subscription";
import { PRO_PLAN_NAME } from "@/lib/site-content";
import { useRouter } from "next/navigation";

interface ReceiptScannerProps {
  onAddItems: (items: ScanResult[]) => Promise<void>;
  onCancel: () => void;
}

export function ReceiptScanner({ onAddItems, onCancel }: ReceiptScannerProps) {
  const { isPaid, tierInfo } = useSubscription();
  const router = useRouter();
  const showPriceUpsell = tierInfo != null && !isPaid;
  const [selectedImage, setSelectedImage] = useState<string | null>(null);
  const [base64Image, setBase64Image] = useState<string | null>(null);
  const [loader, setLoader] = useState<"off" | "running" | "finishing">("off");
  const [scanResults, setScanResults] = useState<ScanResult[] | null>(null);
  const [scanMeta, setScanMeta] = useState<Pick<ReceiptScanResult, "store" | "storeZip" | "receiptDate"> | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isAdding, setIsAdding] = useState(false);
  const [isPreparing, setIsPreparing] = useState(false);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const previewImageRef = useRef<HTMLImageElement>(null);
  const selectGenerationRef = useRef(0);
  const pendingScanRef = useRef<{
    results?: ScanResult[];
    error?: string;
    meta?: Pick<ReceiptScanResult, "store" | "storeZip" | "receiptDate"> | null;
  } | null>(null);
  const isScanning = loader !== "off";

  const applyPendingScan = useCallback(() => {
    const pending = pendingScanRef.current;
    pendingScanRef.current = null;
    setLoader("off");
    if (pending == null) return;
    if (pending.error != null) setError(pending.error);
    if (pending.results != null) {
      setScanResults(pending.results);
      setScanMeta(pending.meta ?? null);
    }
  }, []);

  useEffect(() => {
    if (loader !== "finishing") return;
    const timer = window.setTimeout(() => applyPendingScan(), 800);
    return () => window.clearTimeout(timer);
  }, [loader, applyPendingScan]);

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file == null) return;

    const generation = selectGenerationRef.current + 1;
    selectGenerationRef.current = generation;
    setError(null);
    setScanResults(null);
    setScanMeta(null);
    setIsPreparing(true);

    void compressReceiptImage(file)
      .then(({ dataUrl, base64 }) => {
        if (generation !== selectGenerationRef.current) return;
        setSelectedImage(dataUrl);
        setBase64Image(base64);
      })
      .catch((err: unknown) => {
        if (generation !== selectGenerationRef.current) return;
        const message =
          err instanceof ReceiptImageError
            ? err.message
            : "Couldn't process that image. Try another photo.";
        setError(message);
        setSelectedImage(null);
        setBase64Image(null);
      })
      .finally(() => {
        if (generation === selectGenerationRef.current) {
          setIsPreparing(false);
        }
      });
  };

  const handleScan = async () => {
    if (!base64Image) {
      setError('Please select an image first');
      return;
    }

    setLoader("running");
    setError(null);

    try {
      // Use the backend receipt scan, not an in-browser AI call
      const response = await scanReceiptBackend(base64Image);
      const results = response.items ?? [];
      if (results.length === 0) {
        pendingScanRef.current = { error: 'No items detected in receipt. Try a clearer image.' };
      } else {
        pendingScanRef.current = {
          results,
          meta: { store: response.store, storeZip: response.storeZip, receiptDate: response.receiptDate },
        };
      }
    } catch (err) {
      console.error('Scan failed:', err);
      const errorMsg = err instanceof Error ? err.message : 'Failed to scan receipt';
      pendingScanRef.current = { error: `Scan failed: ${errorMsg}` };
    } finally {
      setLoader("finishing");
    }
  };

      const handleConfirm = async () => {
    if (scanResults == null || scanResults.length === 0) return;

    setIsAdding(true);
    try {
      try {
        await recordPriceObservations({
          items: scanResults,
          store: scanMeta?.store,
          storeZip: scanMeta?.storeZip,
          fallbackZip: savedFallbackZip(),
          receiptDate: scanMeta?.receiptDate,
        });
      } catch (err) {
        console.error("Failed to record price history", err);
      }
      await onAddItems(scanResults);
    } catch (_err) {
      setError('Failed to add items to inventory');
    } finally {
      setIsAdding(false);
    }
  };

  const handleReset = () => {
    selectGenerationRef.current += 1;
    setIsPreparing(false);
    pendingScanRef.current = null;
    setLoader("off");
    setSelectedImage(null);
    setBase64Image(null);
    setScanResults(null);
    setScanMeta(null);
    setError(null);
    if (cameraInputRef.current != null) {
      cameraInputRef.current.value = '';
    }
    if (fileInputRef.current != null) {
      fileInputRef.current.value = '';
    }
  };

  return (
    <div className="max-w-2xl mx-auto space-y-6 animate-in slide-in-from-bottom-4 duration-300">
      <div className="flex items-center gap-2">
        <button
          onClick={onCancel}
          className="text-slate-400 hover:text-slate-600 text-sm flex items-center gap-1"
        >
          ← Back to Dashboard
        </button>
      </div>

      <div className="text-center">
        <h2 className="text-2xl font-bold text-slate-800 mb-2">Scan Receipt</h2>
        <p className="text-slate-500">Upload a receipt photo and we'll extract your grocery items</p>
      </div>

      {error && (
        <div className="p-4 bg-rose-50 border border-rose-200 rounded-xl text-rose-600 text-sm flex justify-between items-center">
          <span>{error}</span>
          <button
            onClick={() => setError(null)}
            className="px-3 py-1 bg-rose-100 rounded-lg hover:bg-rose-200 transition-colors"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Image Selection Area */}
      {!selectedImage && (
        <div className="border-2 border-dashed border-slate-300 rounded-3xl p-12 bg-white hover:border-emerald-400 transition-colors">
          <div className="text-center space-y-4">
            <div className="text-6xl">📷</div>
            <p className="text-slate-500">
              {isPreparing ? "Preparing photo…" : "Take a photo or upload a receipt image"}
            </p>
            <input
              ref={cameraInputRef}
              type="file"
              accept="image/*"
              capture="environment"
              onChange={handleFileSelect}
              className="hidden"
              id="receipt-camera-input"
            />
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handleFileSelect}
              className="hidden"
              id="receipt-file-input"
            />
            <div className="flex flex-col sm:flex-row gap-3 justify-center">
              <label
                htmlFor="receipt-camera-input"
                className="bg-emerald-600 text-white px-6 py-3 rounded-xl font-bold hover:bg-emerald-700 active:bg-emerald-800 transition-colors cursor-pointer inline-flex items-center justify-center gap-2"
              >
                <span>📷</span> Take Photo
              </label>
              <label
                htmlFor="receipt-file-input"
                className="bg-slate-100 text-slate-700 px-6 py-3 rounded-xl font-bold hover:bg-slate-200 active:bg-slate-300 transition-colors cursor-pointer inline-flex items-center justify-center gap-2"
              >
                <span>📁</span> Choose File
              </label>
            </div>
          </div>
        </div>
      )}

      {/* Image Preview */}
      {Boolean(selectedImage) && scanResults == null && (
        <div className="space-y-4 animate-in fade-in duration-300">
          <div className="relative bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm">
            <img
              ref={previewImageRef}
              src={selectedImage ?? undefined}
              alt="Receipt preview"
              className="block w-full h-auto max-h-96 object-contain"
            />
            {isScanning && selectedImage != null && (
              <ReceiptScanOverlay
                imageSrc={selectedImage}
                imageRef={previewImageRef}
                finishing={loader === "finishing"}
                onFinished={applyPendingScan}
              />
            )}
          </div>

          <div className="flex gap-3">
            <button
              onClick={handleScan}
              disabled={isScanning}
              className="flex-1 bg-emerald-600 text-white py-3 rounded-xl font-bold hover:bg-emerald-700 active:bg-emerald-800 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
            >
              {isScanning ? (
                "Reading…"
              ) : (
                <>
                  <span>🧾</span> Scan Receipt
                </>
              )}
            </button>
            <button
              onClick={handleReset}
              disabled={isScanning}
              className="px-6 py-3 border border-slate-300 text-slate-600 rounded-xl font-bold hover:bg-slate-50 transition-colors disabled:opacity-50"
            >
              Change Image
            </button>
          </div>
        </div>
      )}

      {/* Scan Results */}
      {scanResults != null && (
        <div className="space-y-4 animate-in slide-in-from-bottom-4 duration-300">
          <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4 text-center">
            <p className="text-emerald-800 font-semibold">
              🎉 Found {scanResults.length} item{scanResults.length !== 1 ? 's' : ''}
            </p>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm">
            <div className="px-6 py-4 border-b border-slate-100 bg-slate-50">
              <h3 className="font-bold text-slate-700">Extracted Items</h3>
              {showPriceUpsell ? (
                <p className="text-xs text-slate-500 mt-1">
                  {PRO_PLAN_NAME} can tell you if these prices are a good deal.{" "}
                  <button
                    type="button"
                    onClick={() => router.push("/pricing/")}
                    className="font-semibold text-emerald-700 hover:text-emerald-800 underline underline-offset-2"
                  >
                    Upgrade to Pro
                  </button>
                </p>
              ) : null}
            </div>
            <div className="divide-y divide-slate-100 max-h-96 overflow-y-auto">
              {scanResults.map((item, _index) => (
                <div key={_index} className="px-6 py-4 flex justify-between items-center gap-3">
                  {item.imageUrl ? (
                    // Product CDN thumbnails (Open Food Facts / UPCitemdb); not in next/image allowlist.
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={item.imageUrl}
                      alt=""
                      width={48}
                      height={48}
                      className="h-12 w-12 shrink-0 rounded-lg bg-slate-100 object-cover"
                    />
                  ) : (
                    <div
                      className="h-12 w-12 shrink-0 rounded-lg bg-slate-100 flex items-center justify-center text-2xl"
                      aria-hidden="true"
                    >
                      {categoryIcon(item.category || "other", item.name)}
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="font-medium text-slate-800 truncate">{item.name}</p>
                    <p className="text-xs text-slate-400 capitalize truncate">
                      {item.brand ? `${item.brand} · ` : ""}
                      {item.category || "other"}
                    </p>
                  </div>
                  <div className="text-right shrink-0 space-y-1">
                    {(() => {
                      const display = receiptDisplayPrice(item);
                      return display ? (
                        <p className="font-bold text-slate-800">
                          {formatUsd(display.amount)}{display.suffix}
                        </p>
                      ) : null;
                    })()}
                    {isPaid && item.priceBadge ? <PriceBadge badge={item.priceBadge} /> : null}
                    <p className="font-semibold text-emerald-600 text-xs">
                      +{item.quantity} {item.unit || 'units'}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="flex gap-3">
            <button
              onClick={handleConfirm}
              disabled={isAdding}
              className="flex-1 bg-emerald-600 text-white py-3 rounded-xl font-bold hover:bg-emerald-700 active:bg-emerald-800 transition-colors disabled:opacity-50 flex items-center justify-center gap-2"
            >
              {isAdding ? (
                <>
                  <span className="animate-spin">⏳</span>
                  Adding to Inventory...
                </>
              ) : (
                <>
                  <span>✅</span> Confirm & Add All
                </>
              )}
            </button>
            <button
              onClick={handleReset}
              disabled={isAdding}
              className="px-6 py-3 border border-slate-300 text-slate-600 rounded-xl font-bold hover:bg-slate-50 transition-colors"
            >
              Cancel
            </button>
          </div>
        </div>
      )}
    </div>
  );
};