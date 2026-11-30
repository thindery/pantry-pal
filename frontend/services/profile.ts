import { fetchApi } from "@/services/apiService";

export type UserProfile = {
  zip: string | null;
};

function unwrap<T>(payload: unknown): T {
  if (payload != null && typeof payload === "object" && "data" in payload) {
    return (payload as { data: T }).data;
  }
  return payload as T;
}

export function normalizeAccountZip(raw: string | null | undefined): string | null {
  const digits = (raw || "").replace(/\D/g, "").slice(0, 5);
  return digits.length === 5 ? digits : null;
}

export function isValidAccountZipInput(raw: string): boolean {
  const value = raw.trim();
  if (value === "") return true;
  return /^\d{5}$/.test(value);
}

export async function getProfile(): Promise<UserProfile> {
  const body = await fetchApi<unknown>("/api/profile");
  const data = unwrap<UserProfile>(body);
  return { zip: data?.zip ?? null };
}

export async function updateProfileZip(zip: string | null): Promise<UserProfile> {
  const body = await fetchApi<unknown>("/api/profile", {
    method: "PUT",
    body: JSON.stringify({ zip }),
  });
  const data = unwrap<UserProfile>(body);
  return { zip: data?.zip ?? null };
}
