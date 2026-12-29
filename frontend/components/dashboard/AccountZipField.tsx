"use client";

import { useEffect, useState } from "react";
import { getProfile, isValidAccountZipInput, normalizeAccountZip, updateProfileZip } from "@/services/profile";
import { WEEKLY_ADS_ZIP_KEY } from "@/services/weekly-ads";

function weeklyAdsZip(): string | null {
  try {
    return normalizeAccountZip(localStorage.getItem(WEEKLY_ADS_ZIP_KEY));
  } catch {
    return null;
  }
}

export function AccountZipField() {
  const [value, setValue] = useState("");
  const [saved, setSaved] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [prefilled, setPrefilled] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    getProfile()
      .then((profile) => {
        if (cancelled) return;
        if (profile.zip) {
          setValue(profile.zip);
          setSaved(profile.zip);
          setPrefilled(false);
        } else {
          const fallback = weeklyAdsZip();
          setValue(fallback ?? "");
          setSaved(null);
          setPrefilled(Boolean(fallback));
        }
        setLoaded(true);
      })
      .catch(() => {
        if (cancelled) return;
        const fallback = weeklyAdsZip();
        setValue(fallback ?? "");
        setPrefilled(Boolean(fallback));
        setLoaded(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const valid = isValidAccountZipInput(value);
  const normalized = normalizeAccountZip(value);
  const unchanged = (normalized ?? "") === (saved ?? "") && !prefilled;

  const onSave = async () => {
    if (busy) return;
    if (!valid) {
      setError("Enter a 5-digit US ZIP code, or leave it blank.");
      return;
    }
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const next = await updateProfileZip(value.trim() === "" ? null : normalized);
      setSaved(next.zip);
      setValue(next.zip ?? "");
      setPrefilled(false);
      setMessage(next.zip ? "ZIP saved." : "ZIP cleared.");
    } catch {
      setError("Couldn't save. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  if (!loaded) {
    return (
      <div className="bg-[var(--surface)] border border-[var(--border)] rounded-2xl p-4 shadow-sm">
        <p className="font-semibold text-[var(--foreground)]">ZIP code</p>
        <p className="text-sm text-[var(--muted)] mt-1">Loading…</p>
      </div>
    );
  }

  return (
    <div className="bg-[var(--surface)] border border-[var(--border)] rounded-2xl p-4 shadow-sm" data-testid="account-zip-field">
      <label htmlFor="account-zip" className="font-semibold text-[var(--foreground)]">
        ZIP code
      </label>
      <p className="text-sm text-[var(--muted)] mt-1">
        Optional. Used for price history when a receipt has no ZIP. You can change or clear it anytime.
      </p>
      <div className="mt-3 flex flex-col sm:flex-row gap-2 sm:items-center">
        <input
          id="account-zip"
          name="zip"
          inputMode="numeric"
          autoComplete="postal-code"
          maxLength={5}
          placeholder="65802"
          value={value}
          onChange={(e) => {
            setValue(e.target.value.replace(/\D/g, "").slice(0, 5));
            setError(null);
            setMessage(null);
          }}
          className="w-full sm:w-40 min-h-11 text-sm px-3 py-2 border border-[var(--border)] rounded-xl bg-white focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 outline-none"
        />
        <button
          type="button"
          onClick={() => void onSave()}
          disabled={busy || !valid || unchanged}
          className="inline-flex min-h-11 items-center justify-center px-4 py-2 rounded-xl text-sm font-semibold bg-[var(--accent)] text-white hover:bg-[var(--accent-hover)] disabled:opacity-50"
        >
          {busy ? "Saving…" : "Save"}
        </button>
      </div>
      {prefilled && value && !saved ? (
        <p className="text-xs text-[var(--muted)] mt-2">
          We filled this from your weekly ads ZIP. Save it to use it for price history when a receipt has no ZIP.
        </p>
      ) : null}
      {error ? <p className="text-sm text-red-600 mt-2">{error}</p> : null}
      {message ? <p className="text-sm text-emerald-700 mt-2">{message}</p> : null}
    </div>
  );
}
